-- Mercado Premiado, base: ajustes do painel, períodos do sorteio e números da sorte.
-- Regras em docs/gestao/MERCADO-PREMIADO.md. O programa nasce desligado (premiado.ligado = false):
-- desligado, nenhum número é dado, nenhum período é criado por pedido de número e o resumo público vem vazio.
-- Quem dá e tira números são as próximas migrações (ações, indicação e sorteio), sempre por
-- premiado_dar_numeros. Nada aqui é chamado pelo site, a não ser premiado_resumo.
-- Todas as regras de dia e hora usam o horário de Fortaleza.

-- Com o site no ar: espera no máximo 3 segundos por cada trava; se não der, nada é gravado e é só rodar de novo.
-- As tabelas que já existem são seguras aqui, de uma vez e sempre nesta ordem nos três arquivos do Premiado, que é a
-- do próprio site (perfil, loja, anúncio): microrregioes, configuracoes, perfis, vitrines_lojas, anuncios,
-- radar_pedidos, favoritos, falhas_sistema. O site continua lendo; só as gravações nelas esperam o fim do arquivo.
-- Rode o arquivo inteiro de uma vez: o editor SQL faz dele uma transação só, e sem transação o lock table dá erro.
set local lock_timeout = '3s';
lock table public.microrregioes, public.configuracoes, public.perfis, public.vitrines_lojas in share row exclusive mode;

-- O sorteio dos números usa gen_random_bytes, que vem desta extensão. Se ela já existir, nada muda.
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Ajustes do painel, com exceção por região. Todos públicos, menos indicacoes_dia_alerta:
--    é a régua antifraude, só o painel e as funções do banco leem.
-- ---------------------------------------------------------------------
insert into public.configuracoes (chave, valor, grupo, publico, descricao) values
  ('premiado.ligado', 'false', 'premiado', true,
   'Liga o Mercado Premiado. Desligado, ninguém ganha número e nada aparece no site.'),
  ('premiado.numeros_captura', '1', 'premiado', true,
   'Números para quem toca em "Pegar meu número" nos dias certos'),
  ('premiado.numeros_indicou', '5', 'premiado', true,
   'Números para quem indicou um amigo que confirmou o WhatsApp'),
  ('premiado.numeros_indicado', '2', 'premiado', true,
   'Números para o amigo que entrou por indicação'),
  ('premiado.numeros_anuncio_primeiro', '5', 'premiado', true,
   'Números pelo primeiro anúncio aprovado no período'),
  ('premiado.numeros_anuncio_outros', '1', 'premiado', true,
   'Números por cada anúncio aprovado depois do primeiro'),
  ('premiado.numeros_loja', '5', 'premiado', true,
   'Números para quem cria uma loja, uma vez por loja'),
  ('premiado.loja_anuncios_minimo', '3', 'premiado', true,
   'Quantos anúncios aprovados a loja precisa ter para ganhar os números'),
  ('premiado.numeros_radar', '3', 'premiado', true,
   'Números pelo pedido no Radar, uma vez por período'),
  ('premiado.numeros_vendido', '1', 'premiado', true,
   'Números por marcar um anúncio como vendido'),
  ('premiado.vendidos_maximo', '5', 'premiado', true,
   'Quantos anúncios vendidos rendem números no mesmo período'),
  ('premiado.anuncio_dias_minimo', '7', 'premiado', true,
   'Apagou o anúncio antes destes dias, com o período ainda aberto e sem ter vendido: perde os números dele'),
  ('premiado.dias_captura', '[1, 5]', 'premiado', true,
   'Dias da semana em que dá para pegar o número.'),
  ('premiado.limite_periodo', '0', 'premiado', true,
   'Máximo de números por pessoa no período. Zero = sem limite.'),
  ('premiado.exigir_acao_real', 'false', 'premiado', true,
   'O amigo indicado só vale depois de anunciar, pedir no Radar ou favoritar'),
  ('premiado.indicacoes_dia_alerta', '10', 'premiado', false,
   'Acima destas indicações no mesmo dia, os números ficam em análise')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 2. Períodos e números
-- ---------------------------------------------------------------------
create table public.premiado_edicoes (
  id                uuid primary key default gen_random_uuid(),
  microrregiao_id   uuid not null references public.microrregioes(id),
  sabado            date not null,              -- primeiro sábado do mês: dá nome ao período
  abre_em           timestamptz not null,
  fecha_em          timestamptz not null,       -- esse sábado às 00:00; quem chega às 00:00 já é do próximo
  premio_titulo     text,
  premio_texto      text,
  premio_foto_url   text,
  premio_loja_id    uuid references public.vitrines_lojas(id) on delete set null,
  cliques           integer not null default 0, -- toques em links de indicação neste período
  status            text not null default 'aberta' check (status in ('aberta', 'confirmada', 'sem_ganhador')),
  concurso          integer,
  extracao_em       date,
  numero_loteria    char(5) check (numero_loteria ~ '^[0-9]{5}$'),
  numero_ganhador   char(5) check (numero_ganhador ~ '^[0-9]{5}$'),
  ganhador_id       text references public.perfis(id) on update cascade on delete set null,
  ganhador_nome     text,
  ganhador_cidade   text,
  total_numeros     integer,
  total_pessoas     integer,
  foto_ganhador_url text,
  foto_autorizada   boolean not null default false,
  entregue_em       timestamptz,
  confirmado_por    text,
  confirmado_em     timestamptz,
  unique (microrregiao_id, sabado),
  check (abre_em < fecha_em)
);

create table public.premiado_numeros (
  id         uuid primary key default gen_random_uuid(),
  edicao_id  uuid not null references public.premiado_edicoes(id),
  numero     char(5) not null check (numero ~ '^[0-9]{5}$'),
  usuario_id text references public.perfis(id) on update cascade on delete set null,   -- conta apagada: o número fica, sem dono
  acao       text not null check (acao in ('captura', 'indicou', 'indicado', 'anuncio', 'loja', 'radar', 'vendido')),
  origem     text not null,                                          -- o que rendeu (dia, anúncio, loja, amigo)
  ordem      integer not null default 1,
  estado     text not null default 'valendo' check (estado in ('valendo', 'em_analise', 'cancelado')),
  motivo     text,
  visto_em   timestamptz,
  criado_em  timestamptz not null default now(),
  unique (edicao_id, numero),
  unique (usuario_id, acao, origem, ordem)
);

-- Períodos: só pelas funções (têm o ganhador e quem confirmou). O site lê o resumo.
alter table public.premiado_edicoes enable row level security;
revoke all on public.premiado_edicoes from public, anon, authenticated;

-- Números: cada pessoa lê os seus, sem o motivo e a origem (diriam por que foi para análise e quem indicou).
alter table public.premiado_numeros enable row level security;
revoke all on public.premiado_numeros from public, anon, authenticated;
grant select (id, edicao_id, numero, usuario_id, acao, ordem, estado, visto_em, criado_em)
  on public.premiado_numeros to authenticated;
create policy "premiado numeros proprios" on public.premiado_numeros
  for select to authenticated using (usuario_id = (select public.usuario_id()));

-- ---------------------------------------------------------------------
-- 3. Ajustes e calendário
-- ---------------------------------------------------------------------
create or replace function public.premiado_ligado(p_regiao uuid)
returns boolean language sql stable security definer
set search_path = public, extensions
as $$ select public.config('premiado.ligado', p_regiao, 'false'::jsonb) = 'true'::jsonb $$;

-- Número inteiro do painel para a região (config_inteiro() só lê o valor geral).
-- Ajuste ausente ou estragado (texto, vazio, negativo, fração) vale p_padrao e não derruba a ação;
-- o estragado deixa um aviso no registro do banco. Quem chama escolhe o padrão:
--   * quantidade de números: zero, para não dar número por engano;
--   * régua, em que zero seria o valor mais frouxo: o valor inicial dela (loja_anuncios_minimo 3,
--     anuncio_dias_minimo 7, vendidos_maximo 5, indicacoes_dia_alerta 10);
--   * limite_periodo: zero, que é o valor inicial e quer dizer sem limite.
-- Zero gravado no painel é uma escolha e vale zero.
create or replace function public.premiado_config_inteiro(p_chave text, p_regiao uuid, p_padrao integer default 0)
returns integer language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v jsonb := public.config(p_chave, p_regiao, null);
  n numeric;
begin
  if v is null then return p_padrao; end if;
  if jsonb_typeof(v) = 'number' then n := (v #>> '{}')::numeric; end if;
  if n is null or n < 0 or n <> floor(n) then
    raise warning 'Ajuste % com valor inválido: usando %.', p_chave, p_padrao;
    return p_padrao;
  end if;
  return least(n, 100000)::integer;
end $$;

create or replace function public.premiado_primeiro_sabado(p_dia date)
returns date language sql immutable
set search_path = public, extensions
as $$ select d + (6 - extract(dow from d)::integer) from (select date_trunc('month', p_dia::timestamp)::date as d) m $$;

-- Período de um instante: o de menor fechamento depois dele. Só faz conta, não lê nem grava nada.
create or replace function public.premiado_calendario(
  p_quando timestamptz, out sabado date, out abre_em timestamptz, out fecha_em timestamptz)
language plpgsql stable
set search_path = public, extensions
as $$
declare mes date := date_trunc('month', p_quando at time zone 'America/Fortaleza')::date;
begin
  sabado := public.premiado_primeiro_sabado(mes);
  if sabado::timestamp at time zone 'America/Fortaleza' <= p_quando then
    mes := (mes + interval '1 month')::date;
    sabado := public.premiado_primeiro_sabado(mes);
  end if;
  fecha_em := sabado::timestamp at time zone 'America/Fortaleza';
  abre_em := public.premiado_primeiro_sabado((mes - interval '1 month')::date)::timestamp at time zone 'America/Fortaleza';
end $$;

-- Período da região naquele instante; cria se faltar. Duas chamadas juntas: a segunda espera a
-- primeira gravar, não insere nada e lê a mesma linha.
create or replace function public.premiado_edicao_atual(p_regiao uuid, p_quando timestamptz default now())
returns public.premiado_edicoes language plpgsql security definer
set search_path = public, extensions
as $$
declare
  c record;
  e public.premiado_edicoes;
begin
  select * into c from public.premiado_calendario(p_quando);
  select * into e from public.premiado_edicoes x where x.microrregiao_id = p_regiao and x.sabado = c.sabado;
  if not found then
    insert into public.premiado_edicoes (microrregiao_id, sabado, abre_em, fecha_em)
    values (p_regiao, c.sabado, c.abre_em, c.fecha_em)
    on conflict (microrregiao_id, sabado) do nothing;
    select * into e from public.premiado_edicoes x where x.microrregiao_id = p_regiao and x.sabado = c.sabado;
  end if;
  return e;
end $$;

-- ---------------------------------------------------------------------
-- 4. Quem participa e a entrega dos números
-- ---------------------------------------------------------------------
-- Lê as tabelas direto: e_admin() recusa perguntas sobre outra conta.
create or replace function public.premiado_participa(p_usuario text)
returns boolean language sql stable security definer
set search_path = public, extensions
as $$
  select exists (
    select 1 from public.perfis p
     where p.id = p_usuario
       and p.whatsapp is not null and p.whatsapp_verificado_em is not null
       and not p.e_admin
       and not exists (select 1 from public.equipe q where q.usuario_id = p.id and q.ativo)
       and not exists (select 1 from public.contas_bloqueadas b where b.usuario_id = p.id)
       and not exists (select 1 from public.contas_revogadas r where r.usuario_id = p.id)   -- apagada no Clerk, com o perfil ainda aqui
       and not exists (select 1 from public.lixeira_contas l where l.usuario_id = p.id))
$$;

-- Dá até p_quantos números ao acaso e devolve os que deu. Devolve vazio se o programa está desligado
-- na região da pessoa, se ela não participa ou se esta origem já rendeu (mesmo em outro período).
-- Se faltou número no período, deixa o recado 'premiado.esgotado' = '1' na transação, para quem chamou.
create or replace function public.premiado_dar_numeros(
  p_usuario text, p_acao text, p_origem text, p_quantos integer,
  p_estado text default 'valendo', p_quando timestamptz default now())
returns text[] language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_regiao  uuid;
  v_edicao  public.premiado_edicoes;
  v_limite  integer;
  v_quantos integer := coalesce(p_quantos, 0);
  v_sorteio char(5);
  v_numero  char(5);
  v_dados   text[] := '{}';
begin
  if v_quantos <= 0 then return v_dados; end if;
  -- Segura a pessoa antes da trava do período, sempre nesta ordem: quem está mudando o próprio
  -- perfil (confirmando o WhatsApp) e pede número ao mesmo tempo espera, em vez de travar os dois.
  -- Quem premia mais de uma pessoa na mesma transação precisa, antes da primeira chamada, segurar
  -- as linhas de todas elas em perfis, em ordem de id. Sem isso, duas transações podem se travar.
  select p.microrregiao_id into v_regiao from public.perfis p where p.id = p_usuario for key share;
  if not found or not public.premiado_ligado(v_regiao) or not public.premiado_participa(p_usuario) then
    return v_dados;
  end if;

  v_edicao := public.premiado_edicao_atual(v_regiao, p_quando);
  -- Um pedido por vez no período. As leituras abaixo já enxergam o que o pedido anterior gravou.
  perform pg_advisory_xact_lock(hashtextextended('premiado:periodo:' || v_edicao.id::text, 0));

  if exists (select 1 from public.premiado_numeros n
              where n.usuario_id = p_usuario and n.acao = p_acao and n.origem = p_origem) then
    return v_dados;
  end if;

  -- Limite por pessoa (zero = sem limite). O período é o mesmo sábado em qualquer região.
  v_limite := public.premiado_config_inteiro('premiado.limite_periodo', v_regiao);
  if v_limite > 0 then
    v_quantos := least(v_quantos, v_limite - (
      select count(*)::integer from public.premiado_numeros n
        join public.premiado_edicoes e on e.id = n.edicao_id
       where n.usuario_id = p_usuario and n.estado <> 'cancelado' and e.sabado = v_edicao.sabado));
  end if;

  for i in 1..v_quantos loop
    v_numero := null;
    for tentativa in 1..20 loop
      v_sorteio := lpad((('x' || encode(gen_random_bytes(7), 'hex'))::bit(56)::bigint % 100000)::text, 5, '0');
      if not exists (select 1 from public.premiado_numeros n where n.edicao_id = v_edicao.id and n.numero = v_sorteio) then
        v_numero := v_sorteio;
        exit;
      end if;
    end loop;
    -- Período quase cheio: escolhe ao acaso só entre os que sobraram.
    if v_numero is null then
      select livre.numero into v_numero
        from (select lpad(g::text, 5, '0')::char(5) as numero from generate_series(0, 99999) g) livre
       where not exists (select 1 from public.premiado_numeros n where n.edicao_id = v_edicao.id and n.numero = livre.numero)
       order by gen_random_bytes(8) limit 1;
    end if;
    if v_numero is null then
      perform set_config('premiado.esgotado', '1', true);
      perform public.notificar(p.id, 'premiado_esgotado', 'Acabaram os números da sorte',
                format('Todos os números deste período em %s já foram entregues. Quem participar agora não recebe número até o próximo período.',
                       (select m.nome from public.microrregioes m where m.id = v_regiao)),
                '/admin/premiado', 'premiado:esgotado:' || v_edicao.id::text)
         from public.perfis p where p.e_admin;
      exit;
    end if;
    -- A mesma origem entrando ao mesmo tempo por outro período não está sob esta trava: fica quem gravou antes.
    insert into public.premiado_numeros (edicao_id, numero, usuario_id, acao, origem, ordem, estado)
    values (v_edicao.id, v_numero, p_usuario, p_acao, p_origem, i, p_estado)
    on conflict do nothing;
    exit when not found;
    v_dados := v_dados || v_numero::text;
  end loop;
  return v_dados;
end $$;

-- ---------------------------------------------------------------------
-- 5. Resumo público
-- ---------------------------------------------------------------------
-- Só lê: período que ainda não existe aparece com a data de fechamento e sem prêmio.
-- Do ganhador saem o primeiro nome, a cidade e o número; a foto, só com autorização.
create or replace function public.premiado_resumo(p_regiao uuid)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  c        record;
  v_premio jsonb;
  v_ultimo jsonb;
begin
  if not public.premiado_ligado(p_regiao) then
    return jsonb_build_object('ligado', false, 'fecha_em', null, 'premio', null, 'ultimo', null);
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
           'foto_url', case when e.foto_autorizada then e.foto_ganhador_url end)
    into v_ultimo
    from public.premiado_edicoes e
   where e.microrregiao_id = p_regiao and e.status <> 'aberta'
   order by e.sabado desc limit 1;

  return jsonb_build_object('ligado', true, 'fecha_em', c.fecha_em, 'premio', v_premio, 'ultimo', v_ultimo);
end $$;

-- ---------------------------------------------------------------------
-- 6. Permissões: só o resumo sai para o site
-- ---------------------------------------------------------------------
revoke all on function
  public.premiado_ligado(uuid), public.premiado_config_inteiro(text, uuid, integer),
  public.premiado_primeiro_sabado(date), public.premiado_calendario(timestamptz),
  public.premiado_edicao_atual(uuid, timestamptz), public.premiado_participa(text),
  public.premiado_dar_numeros(text, text, text, integer, text, timestamptz),
  public.premiado_resumo(uuid)
  from public, anon, authenticated;
grant execute on function public.premiado_resumo(uuid) to anon, authenticated;
