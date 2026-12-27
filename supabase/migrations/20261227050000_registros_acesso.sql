-- Registros de acesso e proteção de dados (Etapa 1, tarefa 6).
--
-- O que muda:
--   1. Chave documentos.acesso_restrito (nasce desligada). Desligada, quem abre documento de
--      verificação continua sendo quem a equipe já deixa abrir (tem_papel('suporte')).
--      Ligada, só o administrador principal e quem ele marcar em perfis.ver_documentos abrem.
--   2. Tabela acessos_documentos: quem da equipe abriu, quando, o quê e qual pedido. Sem IP e sem
--      dado da pessoa cliente. Só inserção: update e delete são barrados por gatilho.
--   3. Abrir documento, comprovante ou fachada grava o registro ANTES de devolver os bytes, na
--      mesma transação. Se o registro falhar, nada sai.
--   4. Na fila de lojas, nome completo e data de nascimento só aparecem para quem pode ver documentos.
--   5. admin_contagem_verificacoes(): contagem real das filas, sem o limite de 50.
--
-- O que não muda: as regras de quem entra nas telas, os textos das filas e os dados que já existem.
-- Nenhuma linha existente é apagada ou reescrita.
-- Ordem de subida: depois de 20261227010000 (gatilho da chave) e 20261227020000 (conta da equipe).

-- 1. Chave de configuração (desligada) ----------------------------------------
insert into public.configuracoes (chave, valor, grupo, publico, descricao)
values ('documentos.acesso_restrito', 'false'::jsonb, 'privacidade', false,
        'Quando ligada, só o administrador principal e quem ele marcar abrem documentos e comprovantes de verificação.')
on conflict do nothing;

-- 2. Permissão por pessoa --------------------------------------------------------
-- Quem pode mudar ver_documentos é controlado pelo gatilho abaixo (update de tabela em perfis não tem revoke de coluna que proteja).
alter table public.perfis add column if not exists ver_documentos boolean not null default false;

create or replace function public.perfis_protege_ver_documentos()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Só a função equipe_definir_documentos abre esta passagem, dentro da própria transação.
  if new.ver_documentos is distinct from old.ver_documentos
     and coalesce(current_setting('olaki.ver_documentos', true), '') <> 'permitida' then
    raise exception 'A permissão para ver documentos só muda pela tela do administrador principal.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke all on function public.perfis_protege_ver_documentos() from public, anon, authenticated;

drop trigger if exists perfis_protege_ver_documentos on public.perfis;
create trigger perfis_protege_ver_documentos
  before update on public.perfis
  for each row execute function public.perfis_protege_ver_documentos();

create or replace function public.equipe_definir_documentos(p_usuario text, p_ver boolean)
returns void
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.e_super_admin() then
    raise exception 'Só o administrador principal marca quem pode ver documentos.' using errcode = '42501';
  end if;
  if p_ver is null then
    raise exception 'Escolha Sim ou Não.' using errcode = '22023';
  end if;
  if not exists (select 1 from public.perfis where id = p_usuario) then
    raise exception 'Conta não encontrada.' using errcode = 'P0002';
  end if;
  perform set_config('olaki.ver_documentos', 'permitida', true);
  update public.perfis set ver_documentos = p_ver where id = p_usuario;
  perform set_config('olaki.ver_documentos', '', true);
end $$;
revoke all on function public.equipe_definir_documentos(text, boolean) from public, anon;
grant execute on function public.equipe_definir_documentos(text, boolean) to authenticated, service_role;

-- Gate único de documentos. Falha fechada: a chave só vale como 'false' exato. Linha apagada, valor estranho
-- ou 'true' deixam a restrição ligada. Com a chave desligada (como nasce), é o que já valia (tem_papel('suporte')).
create or replace function public.pode_ver_documentos()
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select case
    when public.config('documentos.acesso_restrito', null, 'true'::jsonb) is distinct from 'false'::jsonb
      then public.e_super_admin() or (
        public.tem_papel('suporte') and exists (
          select 1 from public.perfis p where p.id = public.usuario_id() and p.ver_documentos))
    else public.tem_papel('suporte')
  end
$$;
revoke all on function public.pode_ver_documentos() from public, anon;
-- Só responde se a própria pessoa pode ver documentos: a tela usa para esconder nome e nascimento.
grant execute on function public.pode_ver_documentos() to authenticated, service_role;

-- 3. Registro de acesso (só inserção) ---------------------------------------------
create table if not exists public.acessos_documentos (
  id uuid primary key default gen_random_uuid(),
  quem text not null,
  acao text not null check (acao in ('documento', 'comprovante', 'fachada', 'pagamentos_csv', 'relatorio_csv', 'link_arquivo')),
  pedido_id uuid,
  criado_em timestamptz not null default now()
);
alter table public.acessos_documentos enable row level security;
revoke all on public.acessos_documentos from public, anon, authenticated, service_role;

create or replace function public.acessos_documentos_imutavel()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'O registro de acessos a documentos não pode ser mudado nem apagado.' using errcode = '42501';
end $$;
revoke all on function public.acessos_documentos_imutavel() from public, anon, authenticated;

drop trigger if exists acessos_documentos_imutavel on public.acessos_documentos;
create trigger acessos_documentos_imutavel
  before update or delete on public.acessos_documentos
  for each row execute function public.acessos_documentos_imutavel();

create or replace function public.registrar_acesso_documento(p_acao text, p_pedido uuid default null)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not public.pode_ver_documentos() then
    raise exception 'Só a equipe autorizada pode consultar os documentos.' using errcode = '42501';
  end if;
  insert into public.acessos_documentos (quem, acao, pedido_id)
  values (public.usuario_id(), p_acao, p_pedido)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.registrar_acesso_documento(text, uuid) from public, anon;
grant execute on function public.registrar_acesso_documento(text, uuid) to authenticated, service_role;

-- Exportação CSV do painel (pagamentos e relatórios): quem já passou na tela grava a exportação.
-- O gate é de equipe, não de documento: o financeiro exporta pagamentos sem abrir documentos.
create or replace function public.registrar_exportacao(p_acao text)
returns uuid
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  v_id uuid;
begin
  if not (public.e_admin() or exists (
    select 1 from public.equipe e where e.usuario_id = public.usuario_id() and e.ativo)) then
    raise exception 'Só a equipe pode exportar.' using errcode = '42501';
  end if;
  insert into public.acessos_documentos (quem, acao, pedido_id)
  values (public.usuario_id(), p_acao, null)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.registrar_exportacao(text) from public, anon;
grant execute on function public.registrar_exportacao(text) to authenticated, service_role;

-- 4. Arquivos: gate novo, registro antes da entrega ---------------------------------
-- VOLATILE porque grava. As duas recriações mantêm assinatura e colunas; create or replace mantém os grants.
create or replace function public.admin_arquivo_verificacao_pf(p_id uuid, p_tipo text)
returns table(arquivo_base64 text, mime text)
language plpgsql
volatile
security definer
set search_path = public
as $$
begin
  if not public.pode_ver_documentos() then
    raise exception 'Só a equipe autorizada pode consultar os arquivos.' using errcode = '42501';
  end if;
  if p_tipo in ('documento', 'comprovante') then
    perform public.registrar_acesso_documento(p_tipo, p_id);
  end if;
  return query
  select encode(case when p_tipo = 'documento' then v.documento else v.comprovante end, 'base64'),
         case when p_tipo = 'documento' then v.tipo_documento else v.tipo_comprovante end
    from public.verificacoes_vendedor_pf v
   where v.id = p_id and v.status = 'pendente' and p_tipo in ('documento', 'comprovante')
     and not exists (select 1 from public.contas_revogadas r where r.usuario_id = v.perfil_id);
end $$;

create or replace function public.admin_arquivo_verificacao_loja(p_id uuid, p_tipo text)
returns table(arquivo_base64 text, mime text)
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
begin
  if not public.pode_ver_documentos() then
    raise exception 'Só a equipe autorizada pode consultar os arquivos.' using errcode = '42501';
  end if;
  if p_tipo in ('comprovante', 'fachada') then
    perform public.registrar_acesso_documento(p_tipo, p_id);
  end if;
  return query
  select encode(case when p_tipo = 'fachada' then v.fachada else v.comprovante end, 'base64'),
         case when p_tipo = 'fachada' then v.tipo_fachada else v.tipo_comprovante end
    from public.verificacoes_loja v
   where v.id = p_id and v.status in ('equipe', 'revisao_amostra') and p_tipo in ('comprovante', 'fachada')
     and (case when p_tipo = 'fachada' then v.fachada else v.comprovante end) is not null;
end $$;

-- A fila de lojas continua para a equipe (tem_papel('suporte')), mas nome completo e nascimento
-- só saem para quem pode ver documentos.
create or replace function public.admin_fila_verificacao_loja()
returns table(id uuid, vitrine_id uuid, loja_nome text, cidade text, cnpj text, status text, motivos_equipe text[], parecer jsonb, criado_em timestamp with time zone, prazo_em timestamp with time zone, atrasada boolean, amostra boolean, tem_fachada boolean, titular text, nome_completo text, nascimento date, whatsapp_da_loja_confirmado boolean)
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
#variable_conflict use_column
begin
  if not public.tem_papel('suporte') then
    raise exception 'Só a equipe autorizada pode consultar a fila.' using errcode = '42501';
  end if;
  return query
  select v.id, v.vitrine_id, l.nome, l.cidade, v.cnpj, v.status, v.motivos_equipe, v.parecer,
         v.criado_em, v.prazo_em,
         (v.status = 'equipe' and v.prazo_em is not null and v.prazo_em < now()),
         v.amostra, (v.fachada is not null),
         v.titular,
         case when public.pode_ver_documentos() then v.nome_completo end,
         case when public.pode_ver_documentos() then v.nascimento end,
         coalesce(p.whatsapp_verificado_em is not null and coalesce(l.whatsapp, p.whatsapp) = p.whatsapp, false)
    from public.verificacoes_loja v
    join public.vitrines_lojas l on l.id = v.vitrine_id
    left join public.perfis p on p.id = l.dono_id
   where v.status in ('equipe', 'revisao_amostra')
   order by v.criado_em, v.id
   limit 50;
end $$;

-- 4b. Colunas sensíveis das verificações ---------------------------------------
-- A sessão de quem está logado não lê criado_ip nem valor_hash (nenhuma tela usa) nem arquivo_path.
-- A fila de lojas e de pessoas vê arquivo_presente (se há arquivo) e só pega o caminho pela chave de serviço,
-- depois que registrar_acesso_documento passou pelo gate. Sem grant de tabela, o revoke de coluna vale.
alter table public.perfis_verificacoes
  add column if not exists arquivo_presente boolean generated always as (arquivo_path is not null) stored;
revoke select on public.perfis_verificacoes from authenticated;
grant select (id, perfil_id, tipo, status, analisado_por, analisado_em, motivo_recusa, criado_em, arquivo_presente)
  on public.perfis_verificacoes to authenticated;

-- 5. Contagem real das filas (mesmo gate e mesmo filtro das filas, sem limite) --------
create or replace function public.admin_contagem_verificacoes()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
begin
  if not public.tem_papel('suporte') then
    raise exception 'Só a equipe autorizada pode consultar a fila.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'pessoa_fisica', (
      select count(*) from public.verificacoes_vendedor_pf v
        join public.perfis p on p.id = v.perfil_id
       where v.status = 'pendente'
         and not exists (select 1 from public.contas_revogadas r where r.usuario_id = p.id)),
    'loja', (
      select count(*) from public.verificacoes_loja v
        join public.vitrines_lojas l on l.id = v.vitrine_id
       where v.status in ('equipe', 'revisao_amostra')));
end $$;
revoke all on function public.admin_contagem_verificacoes() from public, anon;
grant execute on function public.admin_contagem_verificacoes() to authenticated, service_role;

-- 6. Trilha de gestão imutável (S32) -------------------------------------------------
-- Só a troca de ID do Clerk pode reescrever linhas, e só pela bandeira de transação abaixo.
-- Linha da troca anterior (acao = 'troca_id_clerk') nunca muda. Não há exceção para delete.
create or replace function public.admin_gestao_eventos_imutavel()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and coalesce(current_setting('olaki.troca_clerk', true), '') = 'permitida'
     and old.acao <> 'troca_id_clerk'
     and new.acao = old.acao then
    return new;
  end if;
  raise exception 'O histórico de gestão não pode ser mudado nem apagado.' using errcode = '42501';
end $$;
revoke all on function public.admin_gestao_eventos_imutavel() from public, anon, authenticated;

drop trigger if exists admin_gestao_eventos_imutavel on public.admin_gestao_eventos;
create trigger admin_gestao_eventos_imutavel
  before update or delete on public.admin_gestao_eventos
  for each row execute function public.admin_gestao_eventos_imutavel();

-- Troca de ID: a mesma função de 20261123010000, com duas mudanças. (a) admin_gestao_eventos
-- sai da lista de gatilhos desligados (senão a trilha ficaria sem proteção em silêncio).
-- (b) a bandeira olaki.troca_clerk abre a reescrita de autor, alvo e detalhes, e é fechada logo depois.
create or replace function public.admin_trocar_id_usuario(p_antigo text, p_novo text, p_mover_arquivos boolean default false)
returns jsonb
language plpgsql
volatile
security definer
set search_path to ''
as $function$
declare
  formato   constant text := '^user_[A-Za-z0-9]+$';
  padrao    text := '(?<![A-Za-z0-9_])' || p_antigo || '(?![A-Za-z0-9])';  -- só o ID inteiro
  url_de    text := '/anuncios/' || p_antigo || '/';
  url_para  text := '/anuncios/' || p_novo || '/';
  tocadas   oid[];
  religar   text[] := '{}';
  f         record;
  cmd       text;
  n         bigint;
  contagem  jsonb := '{}'::jsonb;
begin
  -- Validações
  if p_antigo is null or p_novo is null or p_antigo !~ formato or p_novo !~ formato then
    raise exception 'ID inválido: use user_ seguido só de letras e números.' using errcode = '22023';
  end if;
  if p_antigo = p_novo then
    raise exception 'O ID antigo e o novo são iguais.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('admin_trocar_id_usuario', 0));

  perform 1 from public.perfis where id = p_antigo for update;
  if not found then
    raise exception 'O usuário % não existe em perfis.', p_antigo using errcode = 'P0002';
  end if;
  if exists (select 1 from public.perfis where id = p_novo) then
    raise exception 'O ID novo % já existe em perfis.', p_novo using errcode = '23505';
  end if;
  if exists (select 1 from public.contas_revogadas where usuario_id = p_novo)
     or exists (select 1 from public.whatsapp_vinculos where dono_id = p_novo) then
    raise exception 'O ID novo % já aparece em contas revogadas ou vínculos de WhatsApp.', p_novo using errcode = '23505';
  end if;

  -- Antes de mexer: quantas linhas cada chave estrangeira vai levar (relatório).
  contagem := jsonb_build_object('perfis.id', 1);
  for f in
    select k.conrelid::regclass::text as tabela, quote_ident(a.attname) as coluna
      from pg_constraint k
      join pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
     where k.contype = 'f' and k.confrelid = 'public.perfis'::regclass
       and k.conparentid = 0 and array_length(k.conkey, 1) = 1
  loop
    execute format('select count(*) from %s where %s = $1', f.tabela, f.coluna) into n using p_antigo;
    if n > 0 then
      contagem := contagem || jsonb_build_object(replace(f.tabela, 'public.', '') || '.' || f.coluna, n);
    end if;
  end loop;

  -- Desliga os gatilhos de usuário das tabelas que serão tocadas.
  select array_agg(distinct x) into tocadas from (
    select k.conrelid as x from pg_constraint k
     where k.contype = 'f' and k.confrelid = 'public.perfis'::regclass
    union
    select 'public.perfis'::regclass::oid
    union
    select to_regclass('public.' || nome)::oid
      from unnest(array['anuncios', 'compliance_acessos', 'atendimento_mensagens', 'whatsapp_vinculos',
                        'logs_atividade', 'robo_mensagens', 'lixeira_lojas',
                        'lixeira_contas', 'radar_cortesias', 'hoje_feitas', 'contas_revogadas',
                        'vitrines_acoes_admin', 'verificacao_loja_avisos', 'limpeza_arquivos',
                        'perfis_verificacoes']) as nome
     where to_regclass('public.' || nome) is not null
  ) s;
  for f in
    select distinct t.tgrelid::regclass::text as tabela, t.tgname
      from pg_trigger t
     where t.tgrelid = any(tocadas) and not t.tgisinternal and t.tgenabled = 'O'
  loop
    execute format('alter table %s disable trigger %I', f.tabela, f.tgname);
    religar := religar || format('alter table %s enable trigger %I', f.tabela, f.tgname);
  end loop;

  -- A bandeira abre a trilha de gestão só até o fim dos ajustes de autor, alvo e detalhes.
  perform set_config('olaki.troca_clerk', 'permitida', true);

  -- O ID em si: as chaves estrangeiras (ON UPDATE CASCADE) levam o resto.
  update public.perfis set id = p_novo where id = p_antigo;

  -- O destinatário já mudou pela FK. Atualiza o sufixo das chaves dos avisos da
  -- equipe, inclusive os enviados, para preservar a deduplicação após a troca.
  update public.whatsapp_fila
     set chave = left(chave, -length(p_antigo)) || p_novo
   where usuario_id = p_novo
     and right(chave, length(p_antigo) + 1) = ':' || p_antigo
     and chave ~ '^(verificacao_equipe_chamada:[^:]+|(atraso|verificacao_selo_removido_equipe):[^:]+:[^:]+):[^:]+$';
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('whatsapp_fila.chave', n); end if;

  -- Colunas com ID de usuário e sem chave estrangeira.
  for f in
    select * from (values
      ('logs_atividade', 'usuario_id'), ('robo_mensagens', 'usuario_id'),
      ('equipe', 'adicionado_por'), ('equipe', 'desativado_por'),
      ('compliance_acessos', 'admin_id'), ('compliance_acessos', 'alvo_usuario'),
      ('atendimento_mensagens', 'autor_id'), ('whatsapp_vinculos', 'dono_id'),
      ('lixeira_lojas', 'autor'), ('lixeira_contas', 'autor'), ('radar_cortesias', 'criado_por'),
      ('contas_revogadas', 'usuario_id'), ('hoje_feitas', 'alvo_id')
    ) as v(tabela, coluna)
  loop
    execute format('update public.%I set %I = $1 where %I = $2', f.tabela, f.coluna, f.coluna) using p_novo, p_antigo;
    get diagnostics n = row_count;
    if n > 0 then contagem := contagem || jsonb_build_object(f.tabela || '.' || f.coluna, n); end if;
  end loop;

  update public.logs_atividade set registro_id = p_novo where tabela = 'perfis' and registro_id = p_antigo;
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('logs_atividade.registro_id', n); end if;

  -- O registro de trocas anteriores (acao = 'troca_id_clerk') guarda os dois IDs e não é reescrito,
  -- para que desfazer não apague a prova do que foi feito.
  update public.admin_gestao_eventos set autor = p_novo where autor = p_antigo and acao <> 'troca_id_clerk';
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('admin_gestao_eventos.autor', n); end if;
  update public.admin_gestao_eventos set alvo = p_novo where tipo = 'usuario' and alvo = p_antigo and acao <> 'troca_id_clerk';
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('admin_gestao_eventos.alvo', n); end if;

  -- ID dentro de jsonb de histórico.
  for f in
    select * from (values
      ('logs_atividade', 'dados_antes', ''), ('logs_atividade', 'dados_depois', ''),
      ('admin_gestao_eventos', 'detalhes', ' and acao <> ''troca_id_clerk'''),
      ('vitrines_acoes_admin', 'detalhes', ''), ('verificacao_loja_avisos', 'detalhe', '')
    ) as v(tabela, coluna, extra)
  loop
    execute format('update public.%I set %I = regexp_replace(%I::text, $1::text, $2::text, ''g'')::jsonb where %I::text ~ $1::text%s',
                   f.tabela, f.coluna, f.coluna, f.coluna, f.extra) using padrao, p_novo;
    get diagnostics n = row_count;
    if n > 0 then contagem := contagem || jsonb_build_object(f.tabela || '.' || f.coluna, n); end if;
  end loop;

  -- Fecha a bandeira: a partir daqui a trilha volta a barrar qualquer mudança.
  perform set_config('olaki.troca_clerk', '', true);

  -- Arquivos: só com p_mover_arquivos = true (ver nota acima).
  if p_mover_arquivos then
  update public.limpeza_arquivos set pasta = p_novo where pasta = p_antigo;
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('limpeza_arquivos.pasta', n); end if;

  -- Endereços de foto (.../anuncios/<ID>/...).
  update public.anuncios a
     set fotos = array(select replace(x, url_de, url_para) from unnest(a.fotos) with ordinality as t(x, i) order by i)
   where exists (select 1 from unnest(a.fotos) as x where position(url_de in x) > 0);
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('anuncios.fotos', n); end if;

  for f in
    select * from (values
      ('vitrines_lojas', 'logo_url'), ('vitrines_lojas', 'capa_url'), ('vitrines_lojas', 'banner_url'),
      ('vitrines_lojas', 'banner_moderado_url'), ('perfis', 'avatar_url'), ('radar_propostas', 'foto_url'),
      ('aki_imagens', 'url'), ('aki_imagens', 'foto_original'), ('limpeza_arquivos', 'url')
    ) as v(tabela, coluna)
  loop
    execute format('update public.%I set %I = replace(%I, $1::text, $2::text) where position($1::text in %I) > 0',
                   f.tabela, f.coluna, f.coluna, f.coluna) using url_de, url_para;
    get diagnostics n = row_count;
    if n > 0 then contagem := contagem || jsonb_build_object(f.tabela || '.' || f.coluna, n); end if;
  end loop;

  -- Caminhos que começam com <ID>/ (bucket privado de verificações e objetos do Storage).
  update public.perfis_verificacoes
     set arquivo_path = p_novo || substr(arquivo_path, length(p_antigo) + 1)
   where starts_with(arquivo_path, p_antigo || '/');
  get diagnostics n = row_count;
  if n > 0 then contagem := contagem || jsonb_build_object('perfis_verificacoes.arquivo_path', n); end if;

  if to_regclass('storage.objects') is not null then
    execute 'update storage.objects set name = $2 || substr(name, length($1) + 1)
              where bucket_id in (''anuncios'', ''verificacoes'') and starts_with(name, $1 || ''/'')'
      using p_antigo, p_novo;
    get diagnostics n = row_count;
    if n > 0 then contagem := contagem || jsonb_build_object('storage.objects.name', n); end if;
    if exists (select 1 from information_schema.columns
                where table_schema = 'storage' and table_name = 'objects' and column_name = 'owner_id') then
      execute 'update storage.objects set owner_id = $2 where owner_id = $1' using p_antigo, p_novo;
      get diagnostics n = row_count;
      if n > 0 then contagem := contagem || jsonb_build_object('storage.objects.owner_id', n); end if;
    end if;
  end if;
  end if;  -- p_mover_arquivos

  -- Prova da troca (os dois IDs ficam juntos aqui; ver nota acima).
  insert into public.admin_gestao_eventos (tipo, alvo, autor, acao, motivo, detalhes)
  values ('usuario', p_novo, 'sistema', 'troca_id_clerk', 'Troca de ID do Clerk',
          jsonb_build_object('id_antigo', p_antigo, 'id_novo', p_novo, 'mover_arquivos', p_mover_arquivos, 'linhas', contagem));

  -- Religa tudo.
  foreach cmd in array religar loop
    execute cmd;
  end loop;

  return contagem;
end $function$;

-- 7. Baixar dados de conta na lixeira ou suspensa (chave de serviço, sem bytes) -----
-- A rota lê estes dois itens pela chave de serviço, porque a sessão de quem está na lixeira não lê nada.
-- A tabela verificacoes_loja não tem leitura para essa chave: a função devolve só os dados do pedido e
-- quantos documentos existem (nunca os bytes). Em verificacoes_vendedor_pf, a chave lê só colunas de metadado.
grant select (id, status, motivo, criado_em, analisado_em, tipo_documento, tipo_comprovante)
  on public.verificacoes_vendedor_pf to service_role;

create or replace function public.conta_pedidos_selo(p_perfil text)
returns table(id uuid, titular text, status text, motivo text, criado_em timestamptz, decidido_em timestamptz,
              cnpj text, nome_completo text, nascimento date, documentos_guardados integer)
language sql
stable
security definer
set search_path = public
as $$
  select v.id, v.titular, v.status, v.motivo, v.criado_em, v.decidido_em, v.cnpj, v.nome_completo, v.nascimento,
         (v.comprovante is not null)::integer + (v.fachada is not null)::integer
    from public.verificacoes_loja v
   where v.perfil_id = p_perfil
   order by v.criado_em, v.id
$$;
revoke all on function public.conta_pedidos_selo(text) from public, anon, authenticated;
grant execute on function public.conta_pedidos_selo(text) to service_role;
