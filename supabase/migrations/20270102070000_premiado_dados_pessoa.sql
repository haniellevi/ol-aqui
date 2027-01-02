-- Mercado Premiado, dados da pessoa: o que sai em "Baixar meus dados", a conta apagada, a troca de ID do Clerk e a faxina
-- das falhas. Regras em docs/gestao/MERCADO-PREMIADO.md.
--
-- Ordem na publicação: sobe ANTES do código, por último, depois de 010000, 020000, 030000, 050000 e 060000. A 20270102040000
-- sobe depois dele. Sem esta, o código novo não consegue excluir conta (premiado_apagar_conta) nem montar o arquivo de
-- "Baixar meus dados" (conta_premiado). O site que está no ar não usa nada daqui.
-- VOLTA DO SITE: pode ficar, mas o site antigo exclui conta sem chamar premiado_apagar_conta. Se o programa já tiver sido
-- ligado, quando a versão nova voltar rode a limpeza das contas excluídas nesse meio-tempo. O comando está em
-- docs/auditoria/mercado-premiado-2027-01.md, "Se o site precisar voltar".
-- Só funções: não muda tabela nenhuma e não espera trava.
-- Funções recriadas (partiram da definição no ar; o create or replace mantém os grants):
--   public.admin_trocar_id_usuario(text, text, boolean)   -- de 20261227050000
--   public.falhas_limpar_diario_cron()                    -- de 20261227030000

-- ---------------------------------------------------------------------
-- 1. Baixar meus dados
-- ---------------------------------------------------------------------
-- Tudo que é da pessoa, com o programa ligado ou desligado. Só a chave de serviço chama, sempre com o ID de quem entrou:
-- a conta na lixeira ou suspensa não lê nada pela própria sessão.
-- Nunca sai quem é o amigo, nem quem indicou (nome, ID, código, telefone), nem o endereço do aparelho, que é segredo.
-- Também ficam de fora os registros internos: o aparelho e a internet guardados para comparar, os motivos de suspeita, o
-- motivo da recusa de uma indicação (pode falar da conta do amigo), quem da equipe decidiu e as falhas.
-- periodo: o sábado que dá nome ao período. numeros_ganhos: quantos números daquele amigo valem.
create function public.conta_premiado(p_perfil text)
returns jsonb language sql stable security definer
set search_path = public, extensions
as $$
  select jsonb_build_object(
    'codigo_de_indicacao', (
      select jsonb_build_object('codigo', c.codigo, 'toques_no_link', c.cliques, 'criado_em', c.criado_em)
        from public.premiado_codigos c where c.usuario_id = p_perfil),
    'numeros', coalesce((
      select jsonb_agg(jsonb_build_object('periodo', e.sabado, 'numero', n.numero, 'acao', n.acao, 'estado', n.estado,
               'motivo_do_cancelamento', case when n.estado = 'cancelado' then n.motivo end, 'criado_em', n.criado_em)
               order by n.criado_em, n.acao, n.numero)
        from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
       where n.usuario_id = p_perfil), '[]'::jsonb),
    'indicacoes_feitas', coalesce((
      select jsonb_agg(jsonb_build_object('estado', i.estado, 'registrada_em', i.criado_em, 'confirmada_em', i.confirmado_em,
               'numeros_ganhos', (select count(*) from public.premiado_numeros n
                                   where n.usuario_id = p_perfil and n.acao = 'indicou' and n.origem = i.id::text and n.estado = 'valendo'))
               order by i.criado_em, i.id)
        from public.premiado_indicacoes i where i.indicador_id = p_perfil), '[]'::jsonb),
    'entrou_por_indicacao', coalesce((
      select jsonb_build_object('entrou', true, 'estado', i.estado, 'registrada_em', i.criado_em)
        from public.premiado_indicacoes i where i.indicado_id = p_perfil),
      jsonb_build_object('entrou', false, 'estado', null, 'registrada_em', null)),
    'sorteios_ganhos', coalesce((
      select jsonb_agg(jsonb_build_object('periodo', e.sabado, 'numero', e.numero_ganhador, 'premio', e.premio_titulo,
               'nome', nullif(split_part(btrim(e.ganhador_nome), ' ', 1), ''), 'cidade', e.ganhador_cidade,
               'foto_url', case when e.foto_autorizada then e.foto_ganhador_url end,
               'entregue', e.entregue_em is not null, 'entregue_em', e.entregue_em) order by e.sabado, e.id)
        from public.premiado_edicoes e where e.ganhador_id = p_perfil), '[]'::jsonb),
    'aparelhos_com_lembrete', (
      select jsonb_build_object('quantos', count(*), 'ligados_em', coalesce(jsonb_agg(a.criado_em order by a.criado_em), '[]'::jsonb))
        from public.premiado_aparelhos a where a.usuario_id = p_perfil))
$$;

-- ---------------------------------------------------------------------
-- 2. Conta apagada
-- ---------------------------------------------------------------------
-- lib/conta-exclusao.ts chama antes de tentar apagar o perfil. Vale para os dois caminhos, o perfil apagado e o que só perde
-- os dados (pagamento ou prova), que por isso deixam o mesmo: os números e o sorteio ficam, sem dono. Pode rodar de novo.
--   * premiado_telefones fica, de propósito: é o resumo do WhatsApp, que impede refazer a conta para ganhar outra vez.
--   * Quem da equipe confirmou ou digitou um sorteio fica escrito, como o autor em admin_gestao_eventos. Quem decidiu uma
--     indicação (decidido_por) tem chave para perfis e segue configuracoes.atualizado_por: sai só se o perfil for apagado.
--   * A foto de quem ganhou sai pelo gatilho premiado_foto_sai_com_a_conta.
-- A pessoa é travada primeiro, na ordem do resto do Premiado: uma ação dela que esteja no meio termina antes, e as
-- seguintes já a encontram revogada e não dão número.
create function public.premiado_apagar_conta(p_usuario text)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  perform 1 from public.perfis p where p.id = p_usuario for update;
  delete from public.premiado_codigos where usuario_id = p_usuario;
  delete from public.premiado_aparelhos where usuario_id = p_usuario;
  update public.premiado_numeros set usuario_id = null where usuario_id = p_usuario;
  update public.premiado_indicacoes set indicador_id = null where indicador_id = p_usuario;
  update public.premiado_indicacoes set indicado_id = null where indicado_id = p_usuario;
  update public.premiado_edicoes set ganhador_id = null where ganhador_id = p_usuario;
  update public.premiado_falhas set usuario_id = null where usuario_id = p_usuario;
end $$;

revoke all on function public.conta_premiado(text), public.premiado_apagar_conta(text) from public, anon, authenticated;
grant execute on function public.conta_premiado(text), public.premiado_apagar_conta(text) to service_role;

-- ---------------------------------------------------------------------
-- 3. Falhas com mais de 90 dias
-- ---------------------------------------------------------------------
-- Como em 20261227030000, mais a primeira linha: a mesma limpeza de todo dia apaga a lista de falhas do Premiado. O que
-- a função devolve continua sendo só o diário do pg_cron.
create or replace function public.falhas_limpar_diario_cron()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  lote integer;
  total integer := 0;
  rodada integer := 0;
begin
  delete from public.premiado_falhas where criado_em < now() - interval '90 days';
  if to_regclass('cron.job_run_details') is null then return 0; end if;
  loop
    execute $q$
      with alvo as (select d.runid from cron.job_run_details d
                     where d.end_time < now() - interval '7 days' limit 5000)
      delete from cron.job_run_details d using alvo where d.runid = alvo.runid
    $q$;
    get diagnostics lote = row_count;
    total := total + lote;
    rodada := rodada + 1;
    exit when lote = 0 or rodada >= 20;
  end loop;
  return total;
end $$;

-- ---------------------------------------------------------------------
-- 4. Troca de ID do Clerk
-- ---------------------------------------------------------------------
-- Igual a 20261227050000, mais duas linhas: as colunas do Premiado que guardam ID sem chave para perfis e a foto de quem
-- ganhou, que fica na pasta da conta. Códigos, números, indicações, ganhador e aparelhos mudam pela própria chave.
-- tests/premiado-dados-pessoa.test.cjs compara as duas definições.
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
      ('premiado_falhas', 'usuario_id'), ('premiado_edicoes', 'confirmado_por'), ('premiado_edicoes', 'resultado_digitado_por'),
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
      ('premiado_edicoes', 'foto_ganhador_url'),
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
