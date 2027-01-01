-- Mercado Premiado, sorteio: resultado da Loteria Federal, prévia, confirmação pelo administrador, avisos e entrega.
-- Regras em docs/gestao/MERCADO-PREMIADO.md.
--
-- O caminho de um período: fecha na sexta à meia-noite; a rotina busca na Caixa a primeira extração depois dela (ou o
-- administrador digita); o administrador vê a prévia e confirma; só então o site mostra e as pessoas são avisadas.
--   * Antes de confirmar, o ganhador é sempre uma conta feita na hora: nada é gravado e nada sai para o público.
--   * Confirmar exige o número e o resultado (número, concurso e data) que a tela mostrou; digitar, o resultado que ela
--     mostrava. Se algum mudou, recusa (40001).
--   * Depois de confirmar, só a entrega e a foto mudam. Número, primeiro nome, cidade, totais e números próximos são o
--     retrato da hora. O nome inteiro não é guardado: o painel lê na conta, enquanto ela existir.
--
-- Ordem na publicação: não depende de 20270102040000. Sobe ANTES do código, junto com 010000, 020000 e 030000. O site
-- que está no ar não muda com ela: não usa nada daqui, e a rotina só chama a rota nova com um período esperando
-- resultado, o que não existe enquanto o programa nunca foi ligado.
-- O código precisa dela até para excluir conta: quem fica sem dados por guarda fiscal ou prova é solto do sorteio aqui.

-- Espera curta: ver o começo de 20270102010000_premiado_base.sql. Rode o arquivo inteiro de uma vez.
set local lock_timeout = '3s';
lock table public.premiado_edicoes in share row exclusive mode;

alter table public.premiado_edicoes
  add column vizinhos              text[],        -- os 10 números mais próximos que concorriam; o ganhador é o primeiro
  add column resultado_digitado_por text,         -- nulo: o resultado veio da Caixa
  add column busca_em              timestamptz,   -- última busca do resultado na Caixa
  add column busca_falhou          boolean not null default false;

-- A foto de quem ganhou não sobrevive à conta. Conta apagada solta o ganhador (on delete set null); conta que fica sem
-- dados por guarda fiscal ou prova é solta por lib/conta-exclusao.ts. Nos dois casos a foto sai aqui.
create function public.premiado_foto_sai_com_a_conta()
returns trigger language plpgsql
set search_path = public, extensions
as $$
begin
  new.foto_ganhador_url := null;
  new.foto_autorizada := false;
  return new;
end $$;
create trigger premiado_foto_sai_com_a_conta before update of ganhador_id on public.premiado_edicoes
  for each row when (old.ganhador_id is not null and new.ganhador_id is null) execute function public.premiado_foto_sai_com_a_conta();
grant select (id, ganhador_id), update (ganhador_id) on public.premiado_edicoes to service_role;

-- Como em 20261111011000, mais a foto de quem ganhou: enquanto um sorteio usa, o arquivo fica.
create or replace function public.urls_sem_uso(p_urls text[])
returns text[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(distinct u), '{}') from unnest(p_urls) u
   where u is not null
     and not exists(select 1 from public.anuncios a where u = any(a.fotos))
     and not exists(select 1 from public.vitrines_lojas v where u in (v.logo_url, v.capa_url, v.banner_url))
     and not exists(select 1 from public.radar_propostas rp where rp.foto_url = u)
     and not exists(select 1 from public.premiado_edicoes e where e.foto_ganhador_url = u)
$$;

-- ---------------------------------------------------------------------
-- 1. Resultado da Loteria Federal
-- ---------------------------------------------------------------------
-- Por que este resultado não serve para a lista que fechou em p_sexta; nulo quando serve.
create function public.premiado_problema_resultado(p_sexta date, p_concurso integer, p_data date, p_numero text)
returns text language sql stable security definer
set search_path = public, extensions
as $$
  select case
    when p_concurso is null or p_concurso <= 0 then 'Escreva o número do concurso.'
    when p_data is null then 'Escolha a data da extração.'
    when p_data <= p_sexta then format('A extração precisa ser depois de %s, quando a lista fechou.', to_char(p_sexta, 'DD/MM/YYYY'))
    when p_data > (now() at time zone 'America/Fortaleza')::date then 'Esta data ainda não chegou.'
    when p_numero is null or p_numero !~ '^[0-9]{5}$' then 'O resultado precisa ter 5 números.' end
$$;

-- O que a rotina ainda procura: lista fechada há até 45 dias, sem resultado. Desligar o programa depois de fechar não
-- apaga o sorteio de quem já tem número.
create function public.premiado_esperando_resultado()
returns table(edicao_id uuid, sexta date) language sql stable security definer
set search_path = public, extensions
as $$
  select e.id, e.sabado - 1 from public.premiado_edicoes e
   where e.status = 'aberta' and e.fecha_em <= now() and e.numero_loteria is null
     and e.sabado >= (now() at time zone 'America/Fortaleza')::date - 45
     and (exists (select 1 from public.premiado_numeros n where n.edicao_id = e.id and n.estado <> 'cancelado')
          or public.premiado_ligado(e.microrregiao_id))
   order by e.sabado, e.id
$$;

-- Guarda o resultado lido na Caixa e avisa os administradores. Falso: nada mudou (já havia resultado, da Caixa ou
-- digitado, ou este não serve). Duas chamadas juntas: a segunda espera e não encontra mais a linha sem resultado.
create function public.premiado_guardar_resultado(p_edicao uuid, p_concurso integer, p_data date, p_numero text)
returns boolean language plpgsql security definer
set search_path = public, extensions
as $$
declare v_regiao uuid;
begin
  update public.premiado_edicoes e
     set concurso = p_concurso, extracao_em = p_data, numero_loteria = p_numero, resultado_digitado_por = null,
         busca_em = now(), busca_falhou = false
   where e.id = p_edicao and e.status = 'aberta' and e.fecha_em <= now() and e.numero_loteria is null
     and public.premiado_problema_resultado(e.sabado - 1, p_concurso, p_data, p_numero) is null
  returning e.microrregiao_id into v_regiao;
  if not found then return false; end if;
  begin
    perform public.notificar(p.id, 'premiado_resultado', 'Saiu o resultado. Confira e confirme o ganhador.',
              'O resultado da Loteria Federal já está no painel. Nada aparece no site antes de você confirmar.',
              format('/admin/premiado?aba=sorteio&regiao=%s&edicao=%s', v_regiao, p_edicao), 'premiado:resultado:' || p_edicao::text)
       from public.perfis p where p.e_admin;
  exception when others then
    raise warning 'Mercado Premiado: aviso do resultado aos administradores falhou (%).', sqlstate;
  end;
  return true;
end $$;

-- Busca que não trouxe resultado: "ainda não saiu" (falso) ou "falhou" (verdadeiro). O painel mostra.
create function public.premiado_anotar_busca(p_edicao uuid, p_falhou boolean)
returns void language sql security definer
set search_path = public, extensions
as $$
  update public.premiado_edicoes e set busca_em = now(), busca_falhou = coalesce(p_falhou, true)
   where e.id = p_edicao and e.status = 'aberta' and e.numero_loteria is null
$$;

-- ---------------------------------------------------------------------
-- 2. Quem concorre e quem ganha
-- ---------------------------------------------------------------------
-- A conta do sorteio, a mesma na prévia e na confirmação. Concorre o número valendo, de quem participa agora. Ganha o
-- mais próximo do resultado; na mesma distância, o maior. Sem resultado, só os totais.
create function public.premiado_apurar(p_edicao uuid, p_resultado text)
returns table(ganhador uuid, vizinhos text[], pessoas text[], total_numeros integer) language sql stable security definer
set search_path = public, extensions
as $$
  with participam as materialized (
    select d.usuario_id from (select distinct n.usuario_id from public.premiado_numeros n
                               where n.edicao_id = p_edicao and n.estado = 'valendo' and n.usuario_id is not null) d
     where public.premiado_participa(d.usuario_id)),
  concorrem as materialized (
    select n.id, n.numero::text as numero, abs(n.numero::integer - p_resultado::integer) as distancia
      from public.premiado_numeros n join participam p on p.usuario_id = n.usuario_id
     where n.edicao_id = p_edicao and n.estado = 'valendo'),
  perto as (
    select c.id, c.numero, row_number() over (order by c.distancia, c.numero desc) as lugar
      from concorrem c where p_resultado is not null order by lugar limit 10)
  select (select id from perto where lugar = 1),
         case when p_resultado is not null then coalesce((select array_agg(numero order by lugar) from perto), '{}') end,
         coalesce((select array_agg(usuario_id) from participam), '{}'),
         (select count(*)::integer from concorrem)
$$;

-- Avisa pelo sino. O ganhador, sempre e primeiro; os outros que concorriam, só com o programa ligado na região. Desligado,
-- a tela dos números não mostra nada: o aviso do ganhador vai sem link.
-- Aviso que falha não desfaz a confirmação: fica no registro do banco. Passados 5 segundos do pedido, contando a espera
-- pela vez e a conta do sorteio, para de avisar: o banco corta o pedido de quem está logado em 8 segundos, e isso
-- desfaria tudo. Os 8 segundos são o padrão do Supabase para o papel authenticated; não estão definidos neste repositório.
create function public.premiado_avisar_resultado(p_edicao uuid, p_pessoas text[])
returns void language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '200ms'
as $$
declare
  e        public.premiado_edicoes;
  v_fim    timestamptz := statement_timestamp() + interval '5 seconds';
  v_ligado boolean;
  v_quem   text;
  v_falta  integer := 0;
begin
  select * into e from public.premiado_edicoes x where x.id = p_edicao;
  v_ligado := public.premiado_ligado(e.microrregiao_id);
  begin
    perform public.notificar(e.ganhador_id, 'premiado_ganhador', 'Você ganhou o Mercado Premiado!',
      format('Seu número %s foi o mais próximo do resultado. A equipe vai chamar você pelo WhatsApp confirmado na conta. Você não paga nada nem passa código para receber.', e.numero_ganhador),
      case when v_ligado then '/minha-conta/numeros' end, 'premiado:ganhador:' || e.id::text);
  exception when others then
    raise warning 'Mercado Premiado: aviso do resultado ao ganhador falhou (%).', sqlstate;
  end;
  if not v_ligado then return; end if;
  foreach v_quem in array p_pessoas loop
    continue when v_quem = e.ganhador_id;
    if clock_timestamp() > v_fim then v_falta := v_falta + 1; continue; end if;
    begin
      perform public.notificar(v_quem, 'premiado_saiu', 'Saiu o resultado do Mercado Premiado', 'Veja o número que ganhou.',
                '/minha-conta/numeros', 'premiado:saiu:' || e.id::text);
    exception when others then v_falta := v_falta + 1;
    end;
  end loop;
  if v_falta > 0 then raise warning 'Mercado Premiado: aviso do resultado não chegou a % pessoas.', v_falta; end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Painel
-- ---------------------------------------------------------------------
-- Os períodos fechados, do mais novo para o mais antigo. Região nula traz todas (tela Hoje). O que fechou sem nenhum
-- número e com o programa desligado não entra: não há o que sortear.
--   situacao: 'esperando' o resultado | 'pronto' para confirmar | 'confirmada' | 'sem_ganhador'
create function public.admin_premiado_sorteios(p_regiao uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', e.id, 'regiao_id', m.id, 'regiao', m.nome, 'sabado', e.sabado, 'fecha_em', e.fecha_em,
             'situacao', case when e.status <> 'aberta' then e.status when e.numero_loteria is null then 'esperando' else 'pronto' end)
             order by e.sabado desc, m.nome, e.id)
      from public.premiado_edicoes e join public.microrregioes m on m.id = e.microrregiao_id
     where e.fecha_em <= now() and (p_regiao is null or e.microrregiao_id = p_regiao)
       and (e.status <> 'aberta' or e.numero_loteria is not null or public.premiado_ligado(e.microrregiao_id)
            or exists (select 1 from public.premiado_numeros n where n.edicao_id = e.id and n.estado <> 'cancelado'))), '[]'::jsonb);
end $$;

-- Tudo que a aba Sorteio mostra de um período fechado. Antes de confirmar, o ganhador é a conta deste instante; depois,
-- o que foi gravado, com o nome inteiro lido na conta; sem a conta, o primeiro nome. "anuncio": a situação hoje do anúncio que rendeu o número vencedor ('no_ar' | 'vendido' |
-- 'fora_do_ar' | 'bloqueado' | 'apagado'); nulo quando o número não veio de anúncio. Nunca sai telefone nem e-mail.
-- "procurando": a busca automática ainda procura o resultado.
create function public.admin_premiado_previa(p_edicao uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  e public.premiado_edicoes;
  a record;
  n public.premiado_numeros;
  p public.perfis;
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select * into e from public.premiado_edicoes x where x.id = p_edicao;
  if not found then raise exception 'Período não encontrado.' using errcode = 'P0002'; end if;
  if e.fecha_em > now() then raise exception 'Este período ainda não fechou.' using errcode = '55000'; end if;

  if e.status = 'aberta' then
    select * into a from public.premiado_apurar(e.id, e.numero_loteria);
    select * into n from public.premiado_numeros x where x.id = a.ganhador;
    select * into p from public.perfis x where x.id = n.usuario_id;
    e.numero_ganhador := n.numero; e.ganhador_id := p.id;
    e.ganhador_nome := nullif(btrim(p.nome), ''); e.ganhador_cidade := nullif(btrim(p.cidade), '');
    e.vizinhos := a.vizinhos; e.total_numeros := a.total_numeros; e.total_pessoas := cardinality(a.pessoas);
  else
    select * into n from public.premiado_numeros x where x.edicao_id = e.id and x.numero = e.numero_ganhador;
    e.ganhador_nome := coalesce((select nullif(btrim(x.nome), '') from public.perfis x where x.id = e.ganhador_id), e.ganhador_nome);
  end if;

  return jsonb_build_object(
    'id', e.id, 'regiao_id', e.microrregiao_id, 'sabado', e.sabado, 'sexta', e.sabado - 1,
    'situacao', case when e.status <> 'aberta' then e.status when e.numero_loteria is null then 'esperando' else 'pronto' end,
    'procurando', exists (select 1 from public.premiado_esperando_resultado() x where x.edicao_id = e.id),
    'busca_em', e.busca_em, 'busca_falhou', e.busca_falhou,
    'resultado', case when e.numero_loteria is not null then jsonb_build_object(
      'numero', e.numero_loteria, 'concurso', e.concurso, 'data', e.extracao_em, 'digitado', e.resultado_digitado_por is not null,
      'digitado_por', (select x.nome from public.perfis x where x.id = e.resultado_digitado_por)) end,
    'ganhador', case when e.numero_ganhador is not null then jsonb_build_object(
      'id', e.ganhador_id, 'numero', e.numero_ganhador, 'nome', e.ganhador_nome, 'cidade', e.ganhador_cidade, 'acao', n.acao,
      'anuncio', case when n.acao in ('anuncio', 'vendido') then coalesce((
        select case x.status when 'ativo' then 'no_ar' when 'vendido' then 'vendido' when 'congelado' then 'bloqueado'
                 when 'excluido' then 'apagado' else 'fora_do_ar' end
          from public.anuncios x where x.id::text = n.origem), 'apagado') end) end,
    'vizinhos', to_jsonb(e.vizinhos), 'total_numeros', e.total_numeros, 'total_pessoas', e.total_pessoas,
    'confirmado_em', e.confirmado_em, 'confirmado_por', (select x.nome from public.perfis x where x.id = e.confirmado_por),
    'entregue_em', e.entregue_em, 'foto_url', e.foto_ganhador_url, 'foto_autorizada', e.foto_autorizada);
end $$;

-- Escreve ou corrige o resultado, só antes de confirmar. Troca até o que veio da Caixa, que já corrigiu publicação;
-- fica marcado quem digitou, com o antes e o depois no registro de atividades. p_resultado_visto é o que a tela mostrava,
-- {numero, concurso, data}, ou nulo: quem abriu a tela antes de outro resultado chegar confere antes de trocar.
create function public.admin_premiado_digitar_resultado(p_edicao uuid, p_concurso integer, p_data date, p_numero text, p_resultado_visto jsonb)
returns void language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '3s'
as $$
declare
  e          public.premiado_edicoes;
  v_problema text;
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select * into e from public.premiado_edicoes x where x.id = p_edicao for update;
  if not found then raise exception 'Período não encontrado.' using errcode = 'P0002'; end if;
  if e.status <> 'aberta' then raise exception 'Este sorteio já foi confirmado e não muda mais.' using errcode = '55000'; end if;
  if e.fecha_em > now() then raise exception 'Este período ainda não fechou.' using errcode = '55000'; end if;
  v_problema := public.premiado_problema_resultado(e.sabado - 1, p_concurso, p_data, p_numero);
  if v_problema is not null then raise exception '%', v_problema using errcode = '22023'; end if;
  if (e.concurso, e.extracao_em, e.numero_loteria::text) is not distinct from (p_concurso, p_data, p_numero) then return; end if;
  if (case when e.numero_loteria is not null then jsonb_build_object('numero', e.numero_loteria, 'concurso', e.concurso, 'data', e.extracao_em) end)
     is distinct from nullif(p_resultado_visto, 'null') then
    raise exception 'O resultado mudou. Confira de novo.' using errcode = '40001';
  end if;

  update public.premiado_edicoes x
     set concurso = p_concurso, extracao_em = p_data, numero_loteria = p_numero, resultado_digitado_por = public.usuario_id()
   where x.id = e.id;
  insert into public.logs_atividade (tabela, registro_id, acao, usuario_id, ip, user_agent, dados_antes, dados_depois)
  values ('premiado_edicoes', e.id::text, 'UPDATE', public.usuario_id(), public.ip_requisicao(), public.user_agent_requisicao(),
          jsonb_build_object('numero_loteria', e.numero_loteria, 'concurso', e.concurso, 'extracao_em', e.extracao_em, 'resultado_digitado_por', e.resultado_digitado_por),
          jsonb_build_object('numero_loteria', p_numero, 'concurso', p_concurso, 'extracao_em', p_data, 'resultado_digitado_por', public.usuario_id()));
exception when lock_not_available then
  raise exception 'Este sorteio está sendo mudado agora. Tente de novo em instantes.' using errcode = '55P03';
end $$;

-- Confirma o ganhador e publica. p_numero_visto e p_resultado_visto {numero, concurso, data} são os que a tela mostrou
-- (número nulo: a tela disse que ninguém concorria). Segura o período, refaz a conta e só grava se der o mesmo. Repetir não muda nem avisa
-- de novo: devolve o que já está gravado ('confirmada' | 'sem_ganhador').
create function public.admin_premiado_confirmar(p_edicao uuid, p_numero_visto text, p_resultado_visto jsonb)
returns text language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '3s'
as $$
declare
  e public.premiado_edicoes;
  a record;
  n public.premiado_numeros;
  p public.perfis;
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  select * into e from public.premiado_edicoes x where x.id = p_edicao for update;
  if not found then raise exception 'Período não encontrado.' using errcode = 'P0002'; end if;
  if e.status <> 'aberta' then return e.status; end if;
  if e.fecha_em > now() then raise exception 'Este período ainda não fechou.' using errcode = '55000'; end if;
  if e.numero_loteria is null then raise exception 'O resultado da Loteria Federal ainda não saiu.' using errcode = '55000'; end if;

  select * into a from public.premiado_apurar(e.id, e.numero_loteria);
  select * into n from public.premiado_numeros x where x.id = a.ganhador;
  if jsonb_build_object('numero', e.numero_loteria, 'concurso', e.concurso, 'data', e.extracao_em) is distinct from p_resultado_visto
     or n.numero::text is distinct from p_numero_visto then
    raise exception 'O resultado mudou. Confira de novo.' using errcode = '40001';
  end if;
  -- Segura a conta até o fim: bloqueio ou exclusão que estava no meio termina antes, e a conta é conferida de novo.
  select * into p from public.perfis x where x.id = n.usuario_id for key share;
  if n.id is not null and (p.id is null or not public.premiado_participa(p.id)) then
    raise exception 'O resultado mudou. Confira de novo.' using errcode = '40001';
  end if;

  update public.premiado_edicoes x
     set status = case when n.id is null then 'sem_ganhador' else 'confirmada' end,
         numero_ganhador = n.numero, ganhador_id = p.id,
         ganhador_nome = nullif(split_part(btrim(p.nome), ' ', 1), ''), ganhador_cidade = nullif(btrim(p.cidade), ''),
         vizinhos = a.vizinhos, total_numeros = a.total_numeros, total_pessoas = cardinality(a.pessoas),
         confirmado_por = public.usuario_id(), confirmado_em = now()
   where x.id = e.id returning * into e;
  insert into public.logs_atividade (tabela, registro_id, acao, usuario_id, ip, user_agent, dados_antes, dados_depois)
  values ('premiado_edicoes', e.id::text, 'UPDATE', public.usuario_id(), public.ip_requisicao(), public.user_agent_requisicao(),
          jsonb_build_object('status', 'aberta'),
          jsonb_build_object('status', e.status, 'numero_loteria', e.numero_loteria, 'concurso', e.concurso, 'numero_ganhador', e.numero_ganhador,
            'ganhador_id', e.ganhador_id, 'total_numeros', e.total_numeros, 'total_pessoas', e.total_pessoas));
  if e.status = 'confirmada' then perform public.premiado_avisar_resultado(e.id, a.pessoas); end if;
  return e.status;
exception when lock_not_available then
  raise exception 'Este sorteio está sendo mudado agora. Tente de novo em instantes.' using errcode = '55P03';
end $$;

-- Entrega do prêmio. Sem autorização da pessoa, a foto não é gravada e a que existir sai do site. Marcar de novo não
-- muda a data da entrega. Devolve:
--   foto_no_site: a foto gravada aparece agora no resultado que o site mostra;
--   foto_retirada: o endereço da foto trocada ou retirada, já na fila de limpeza, para o site apagar o arquivo na hora.
--     Só quando o arquivo é nosso, está na pasta do programa de uma conta (<conta>/premiado/) e mais nada o usa.
create function public.admin_premiado_entrega(p_edicao uuid, p_entregue boolean, p_foto text, p_autorizada boolean)
returns jsonb language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '3s'
as $$
declare
  e            public.premiado_edicoes;
  v_antiga     text;
  v_antes      jsonb;
  v_site       jsonb;
  v_autorizada boolean := coalesce(p_autorizada, false);
  v_foto       text := case when v_autorizada then nullif(btrim(p_foto), '') end;
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if v_foto !~ '^https://[^[:space:]]+$' or length(v_foto) > 500 then
    raise exception 'O link da foto precisa começar com https:// e ter até 500 letras.' using errcode = '22023';
  end if;
  select * into e from public.premiado_edicoes x where x.id = p_edicao for update;
  if not found then raise exception 'Período não encontrado.' using errcode = 'P0002'; end if;
  if e.status <> 'confirmada' then raise exception 'A entrega só vale para sorteio com ganhador confirmado.' using errcode = '55000'; end if;
  if v_foto is not null and e.ganhador_id is null then
    raise exception 'A conta de quem ganhou foi apagada: a foto não pode mais aparecer no site.' using errcode = '55000';
  end if;

  v_antiga := e.foto_ganhador_url;
  v_antes := jsonb_build_object('entregue_em', e.entregue_em, 'foto_ganhador_url', e.foto_ganhador_url, 'foto_autorizada', e.foto_autorizada);
  update public.premiado_edicoes x
     set entregue_em = case when p_entregue then coalesce(x.entregue_em, now()) end, foto_ganhador_url = v_foto, foto_autorizada = v_autorizada
   where x.id = e.id returning * into e;
  insert into public.logs_atividade (tabela, registro_id, acao, usuario_id, ip, user_agent, dados_antes, dados_depois)
  values ('premiado_edicoes', e.id::text, 'UPDATE', public.usuario_id(), public.ip_requisicao(), public.user_agent_requisicao(), v_antes,
          jsonb_build_object('entregue_em', e.entregue_em, 'foto_ganhador_url', e.foto_ganhador_url, 'foto_autorizada', e.foto_autorizada));

  -- A conta vem do próprio endereço: depois de uma troca de ID, a foto continua na pasta do ID antigo.
  if v_antiga is not distinct from v_foto
     or not public.foto_do_olaki(v_antiga, substring(v_antiga from '/anuncios/([A-Za-z0-9_]+)/premiado/'), 'premiado') then
    v_antiga := null;
  end if;
  v_site := public.premiado_resumo(e.microrregiao_id)->'ultimo';
  return jsonb_build_object(
    'foto_no_site', coalesce(v_foto is not null and (v_site->>'sabado')::date = e.sabado and v_site->>'foto_url' = v_foto, false),
    'foto_retirada', case when v_antiga is not null then (public.limpeza_enfileirar(array[v_antiga]))[1] end);
exception when lock_not_available then
  raise exception 'Este sorteio está sendo mudado agora. Tente de novo em instantes.' using errcode = '55P03';
end $$;

-- ---------------------------------------------------------------------
-- 4. O que o site lê: as duas funções já existiam e ganham o que o sorteio trouxe
-- ---------------------------------------------------------------------
-- Como em 20270102010000, mais "vizinhos" no último sorteio e "esperando": a sexta da lista fechada mais nova que tem
-- números e ainda não foi confirmada. Nunca diz o resultado antes da confirmação. Com a conta de quem ganhou na
-- lixeira, a foto não aparece; restaurada a conta, volta.
create or replace function public.premiado_resumo(p_regiao uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  c           record;
  v_premio    jsonb;
  v_ultimo    jsonb;
  v_esperando date;
begin
  if not public.premiado_ligado(p_regiao) then
    return jsonb_build_object('ligado', false, 'fecha_em', null, 'premio', null, 'ultimo', null, 'esperando', null);
  end if;
  select * into c from public.premiado_calendario(now());

  select jsonb_build_object('titulo', e.premio_titulo, 'texto', e.premio_texto, 'foto_url', e.premio_foto_url,
           'loja', (select jsonb_build_object('nome', v.nome, 'slug', v.slug)
                      from public.vitrines_lojas v where v.id = e.premio_loja_id and v.status = 'ativa'))
    into v_premio
    from public.premiado_edicoes e
   where e.microrregiao_id = p_regiao and e.sabado = c.sabado and e.premio_titulo is not null;

  select jsonb_build_object('sabado', e.sabado, 'status', e.status, 'extracao_em', e.extracao_em,
           'numero_loteria', e.numero_loteria, 'numero_ganhador', e.numero_ganhador,
           'nome', nullif(split_part(btrim(e.ganhador_nome), ' ', 1), ''), 'cidade', e.ganhador_cidade,
           'foto_url', case when e.foto_autorizada and not exists (select 1 from public.lixeira_contas l where l.usuario_id = e.ganhador_id)
             then e.foto_ganhador_url end, 'vizinhos', to_jsonb(e.vizinhos))
    into v_ultimo
    from public.premiado_edicoes e
   where e.microrregiao_id = p_regiao and e.status <> 'aberta'
   order by e.sabado desc limit 1;

  select max(e.sabado) - 1 into v_esperando
    from public.premiado_edicoes e
   where e.microrregiao_id = p_regiao and e.status = 'aberta' and e.fecha_em <= now()
     and exists (select 1 from public.premiado_numeros n where n.edicao_id = e.id and n.estado <> 'cancelado');

  return jsonb_build_object('ligado', true, 'fecha_em', c.fecha_em, 'premio', v_premio, 'ultimo', v_ultimo, 'esperando', v_esperando);
end $$;

-- Como em 20270102020000, mais "esperando": os números da pessoa na lista fechada mais nova que ainda não foi
-- confirmada, em qualquer região: {fechou_em, numeros}. Nulo se ela não tem nenhum valendo lá ou se não concorre.
create or replace function public.premiado_meus_numeros()
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v_eu        text := public.usuario_id();
  v_hoje      date := (now() at time zone 'America/Fortaleza')::date;
  v_regiao    uuid;
  v_proximo   date;
  v_situacao  text;
  v_limite    integer;
  v_esperando jsonb;
  c           record;
begin
  select p.microrregiao_id into v_regiao from public.perfis p where p.id = v_eu;
  if not found or not public.premiado_ligado(v_regiao) then
    return jsonb_build_object('edicao_id', null, 'fecha_em', null, 'situacao_hoje', null, 'pode_pegar_hoje', false,
                              'ja_pegou_hoje', false, 'proximo_dia', null, 'numeros', '[]'::jsonb, 'esperando', null);
  end if;
  select * into c from public.premiado_calendario(now());
  v_limite := public.premiado_config_inteiro('premiado.limite_periodo', v_regiao);   -- zero é sem limite
  -- Os sete dias seguintes passam por todos os dias da semana: nulo é nenhum dia marcado.
  v_proximo := (select min(v_hoje + g) from generate_series(1, 7) g where public.premiado_dia_de_captura(v_hoje + g, v_regiao));
  v_situacao := case
    when exists (select 1 from public.perfis p
                  where p.id = v_eu and (p.whatsapp is null or p.whatsapp_verificado_em is null) and not p.e_admin
                    and not exists (select 1 from public.equipe q where q.usuario_id = p.id and q.ativo)) then 'sem_whatsapp'
    when not public.premiado_participa(v_eu) then 'nao_participa'
    when v_proximo is null or public.premiado_config_inteiro('premiado.numeros_captura', v_regiao) = 0 then 'sem_captura'
    when not public.premiado_dia_de_captura(v_hoje, v_regiao) then 'fora_do_dia'
    when exists (select 1 from public.premiado_numeros n
                  where n.usuario_id = v_eu and n.acao = 'captura' and n.origem = v_hoje::text) then 'ja_pegou'
    when v_limite > 0 and v_limite <= (
           select count(*) from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
            where n.usuario_id = v_eu and n.estado <> 'cancelado' and e.sabado = c.sabado) then 'limite'
    else 'pode' end;
  if v_situacao not in ('sem_whatsapp', 'nao_participa') then
    select jsonb_build_object('fechou_em', e.sabado - 1, 'numeros', jsonb_agg(n.numero order by n.numero)) into v_esperando
      from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
     where n.usuario_id = v_eu and n.estado = 'valendo' and e.status = 'aberta' and e.fecha_em <= now()
     group by e.sabado order by e.sabado desc limit 1;
  end if;
  return jsonb_build_object(
    'edicao_id', (select e.id from public.premiado_edicoes e where e.microrregiao_id = v_regiao and e.sabado = c.sabado),
    'fecha_em', c.fecha_em,
    'situacao_hoje', v_situacao,
    'pode_pegar_hoje', v_situacao = 'pode',
    'ja_pegou_hoje', v_situacao = 'ja_pegou',
    'proximo_dia', v_proximo,
    'numeros', coalesce((
      select jsonb_agg(jsonb_build_object('numero', n.numero, 'acao', n.acao, 'estado', n.estado, 'criado_em', n.criado_em)
                       order by n.criado_em desc, n.acao, n.origem, n.ordem)
        from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
       where n.usuario_id = v_eu and e.sabado = c.sabado), '[]'::jsonb),
    'esperando', v_esperando);
end $$;

-- ---------------------------------------------------------------------
-- 5. Rotina: pede ao site que busque o resultado, só quando há lista esperando
-- ---------------------------------------------------------------------
-- No molde de categorizacao_ia_disparar: segredo e endereço do cofre, só HTTPS.
create function public.premiado_disparar()
returns bigint language plpgsql security definer
set search_path = public, extensions
as $$
declare
  segredo text; endereco text;
  pedido bigint;
begin
  if not exists (select 1 from public.premiado_esperando_resultado()) then return null; end if;
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'olaki_moderacao_ia_token';
  if segredo is null or length(segredo) < 32 then return null; end if;
  select decrypted_secret into endereco from vault.decrypted_secrets where name = 'olaki_loja_ia_endpoint';
  if endereco is null or endereco !~ '^https://[A-Za-z0-9.-]+/api/interno/loja-ia$' then return null; end if;
  endereco := regexp_replace(endereco, '/loja-ia$', '/premiado');
  select net.http_post(url := endereco,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || segredo),
    body := '{}'::jsonb, timeout_milliseconds := 60000) into pedido;
  return pedido;
end $$;

-- ---------------------------------------------------------------------
-- 6. Permissões
-- ---------------------------------------------------------------------
revoke all on function
  public.premiado_problema_resultado(date, integer, date, text), public.premiado_esperando_resultado(),
  public.premiado_guardar_resultado(uuid, integer, date, text), public.premiado_anotar_busca(uuid, boolean),
  public.premiado_apurar(uuid, text), public.premiado_avisar_resultado(uuid, text[]), public.premiado_disparar(),
  public.admin_premiado_sorteios(uuid), public.admin_premiado_previa(uuid),
  public.admin_premiado_digitar_resultado(uuid, integer, date, text, jsonb), public.admin_premiado_confirmar(uuid, text, jsonb),
  public.admin_premiado_entrega(uuid, boolean, text, boolean), public.premiado_resumo(uuid), public.premiado_meus_numeros(),
  public.premiado_foto_sai_com_a_conta()
  from public, anon, authenticated;
grant execute on function public.premiado_resumo(uuid) to anon, authenticated;
grant execute on function public.premiado_meus_numeros(), public.admin_premiado_sorteios(uuid), public.admin_premiado_previa(uuid),
  public.admin_premiado_digitar_resultado(uuid, integer, date, text, jsonb), public.admin_premiado_confirmar(uuid, text, jsonb),
  public.admin_premiado_entrega(uuid, boolean, text, boolean) to authenticated;
grant execute on function public.premiado_esperando_resultado(), public.premiado_guardar_resultado(uuid, integer, date, text),
  public.premiado_anotar_busca(uuid, boolean), public.premiado_disparar() to service_role;

-- A cada 30 minutos. Agenda: só com pg_cron, com a mesma guarda de fuso das outras rotinas (agenda em UTC).
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if coalesce(current_setting('cron.timezone', true), 'GMT') not in ('GMT', 'UTC', 'Etc/UTC') then
      raise exception 'Conferir fuso do pg_cron antes de instalar a busca do resultado (agenda esperada UTC).';
    end if;
    perform cron.schedule('olaki-premiado', '*/30 * * * *', 'select public.premiado_disparar()');
  else
    raise notice 'pg_cron ausente: busca do resultado definida, agendamento pendente.';
  end if;
end $$;
