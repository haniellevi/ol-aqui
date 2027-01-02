-- Mercado Premiado, indicação: link de cada pessoa, crédito quando o amigo confirma o WhatsApp, suspeitos
-- em análise e decisão do painel. Regras em docs/gestao/MERCADO-PREMIADO.md, seções 2 e 5.
--
-- Como nada rende duas vezes:
--   * cada amigo tem uma indicação só, para sempre (indicado_id é único, e recusada não volta);
--   * cada número de WhatsApp rende uma indicação só, para sempre, mesmo que a conta seja apagada ou o número
--     passe por várias contas (premiado_telefones, que só guarda números a partir do momento em que o programa é ligado);
--   * a origem dos números é o ID da indicação, e cada origem rende uma vez (premiado_dar_numeros).
-- Como nada se perde: se o crédito falhar (em geral, por espera de trava), os dois ficam sem número e a indicação
-- vai para a lista de análise do painel com o motivo 'falha_no_credito'. Dali ela rende quando o painel aprova ou,
-- sozinha, na próxima ação do amigo (anunciar, pedir no Radar, favoritar, confirmar outro número, abrir o link de novo).
-- Se acabaram os números do período e ninguém ganharia nada, é igual, com o motivo 'numeros_acabaram': o WhatsApp do
-- amigo não é gasto à toa, e a indicação rende no período seguinte. Não é falha, então não vai para premiado_falhas.
--
-- Motivos que o banco escreve em premiado_indicacoes.motivo (texto diferente destes foi escrito no painel):
--   recusada:   'whatsapp_repetido', 'programa_desligado', 'amigo_nao_participa', 'recusada_no_painel'
--   em_analise: 'falha_no_credito' e 'numeros_acabaram' (sem números ainda); nulo quando a razão está em suspeitas
-- Nos números, a recusa do painel usa o motivo 'indicacao_recusada', que nenhuma outra parte devolve.

-- Espera curta e ordem das tabelas: ver o começo de 20270102010000_premiado_base.sql.
set local lock_timeout = '3s';
lock table public.configuracoes, public.perfis, public.vitrines_lojas, public.anuncios, public.radar_pedidos, public.favoritos
  in share row exclusive mode;

-- ---------------------------------------------------------------------
-- 1. Tabelas: só as funções leem e gravam
-- ---------------------------------------------------------------------
create table public.premiado_codigos (
  usuario_id text primary key references public.perfis(id) on update cascade on delete cascade,
  codigo     text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{7}$'),
  cliques    integer not null default 0,
  aparelho   text,          -- último aparelho e última internet vistos: só para comparar com os do amigo
  ip         inet,
  criado_em  timestamptz not null default now()
);

create table public.premiado_indicacoes (
  id            uuid primary key default gen_random_uuid(),
  indicador_id  text references public.perfis(id) on update cascade on delete set null,
  indicado_id   text unique references public.perfis(id) on update cascade on delete set null,
  suspeitas     text[] not null default '{}' check (suspeitas <@ array['mesmo_aparelho', 'mesma_internet', 'muitas_no_dia']),
  estado        text not null check (estado in ('aguardando_whatsapp', 'aguardando_acao', 'valendo', 'em_analise', 'recusada')),
  motivo        text,
  decidido_por  text references public.perfis(id) on update cascade on delete set null,
  decidido_em   timestamptz,
  criado_em     timestamptz not null default now(),
  confirmado_em timestamptz
);
create index premiado_indicacoes_indicador_idx on public.premiado_indicacoes (indicador_id);

-- Números de WhatsApp já confirmados no site. Guarda o resumo, nunca o número, e fica mesmo depois de a conta ser
-- apagada: é o que impede refazer a conta para ganhar de novo. Por isso não tem ligação com perfis.
-- Com o programa desligado em todas as regiões, nada entra aqui. Ligar em qualquer uma carrega os já confirmados
-- (premiado_ao_ligar); desligar não apaga. O custo aceito: o número de uma conta apagada antes de ligar pode render uma vez.
create table public.premiado_telefones (
  resumo   text primary key,
  visto_em timestamptz not null,   -- primeira confirmação conhecida do número, em qualquer conta
  usado_em timestamptz             -- quando o número rendeu uma indicação
);

alter table public.premiado_codigos enable row level security;
alter table public.premiado_indicacoes enable row level security;
alter table public.premiado_telefones enable row level security;
revoke all on public.premiado_codigos, public.premiado_indicacoes from public, anon, authenticated;
revoke all on public.premiado_telefones from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------
-- 2. Números de WhatsApp já vistos
-- ---------------------------------------------------------------------
-- Resumo do número na forma única do site: 55 + DDD + número, com o 9 dos celulares (src/lib/telefone.ts).
-- O banco aceita o mesmo celular com e sem o 9, em duas contas: aqui os dois são um só.
create function public.premiado_resumo_telefone(p_numero text)
returns text language sql immutable security definer
set search_path = public, extensions
as $$
  select encode(sha256(convert_to(
    regexp_replace(regexp_replace(p_numero, '[^0-9]', '', 'g'), '^(55[1-9][0-9])([6-9][0-9]{7})$', '\19\2'), 'UTF8')), 'hex')
$$;

-- Ligado em alguma região, pelo valor geral ou por uma exceção. É o que permite guardar números de WhatsApp.
create function public.premiado_ligado_em_alguma_regiao()
returns boolean language sql stable security definer
set search_path = public, extensions
as $$ select exists (select 1 from public.configuracoes c where c.chave = 'premiado.ligado' and c.valor = 'true'::jsonb) $$;

-- Com o programa desligado em todas as regiões, não faz nada.
-- A hora é a do relógio, não a do começo da transação nem a que o site manda: o perfil pode nascer já confirmado
-- com uma hora um pouco anterior à dele, e o próprio número não pode parecer de outra conta.
create function public.premiado_registrar_telefone(p_numero text)
returns void language sql security definer
set search_path = public, extensions
as $$
  insert into public.premiado_telefones (resumo, visto_em)
  select public.premiado_resumo_telefone(p_numero), clock_timestamp() where public.premiado_ligado_em_alguma_regiao()
  on conflict (resumo) do nothing
$$;

-- Guarda os números confirmados hoje nos perfis, com a data da confirmação (nunca antes de o perfil existir, pelo mesmo
-- motivo da hora do relógio). Pode rodar de novo: fica sempre a data mais antiga, e o uso não muda.
-- A trava espera as confirmações em andamento, que leram "desligado" e não se registraram, e segura as novas, que só vão
-- ler os ajustes depois: nenhuma fica de fora. Ela também faz duas cargas juntas virarem uma depois da outra. Ler perfis
-- e travar a linha de uma pessoa continuam livres; gravar em perfis espera a carga
-- (cerca de meio segundo com 50 mil contas confirmadas, medido num banco de teste).
create function public.premiado_carregar_telefones()
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  lock table public.perfis in share row exclusive mode;
  insert into public.premiado_telefones as t (resumo, visto_em)
  select public.premiado_resumo_telefone(p.whatsapp), min(greatest(p.whatsapp_verificado_em, p.criado_em))
    from public.perfis p where p.whatsapp is not null and p.whatsapp_verificado_em is not null
   group by 1
  on conflict (resumo) do update set visto_em = excluded.visto_em where excluded.visto_em < t.visto_em;
end $$;

-- Ligar carrega os números na mesma transação, por qualquer caminho: painel, exceção de região ou SQL direto. Apagar uma
-- exceção desligada com o geral ligado também liga a região. Sem a carga a regra contra número repetido ficaria furada:
-- se ela falhar, ligar falha junto. Desligar e mudar outros ajustes não passam por ela.
create function public.premiado_ao_ligar()
returns trigger language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '3s'
as $$
declare
  -- Nulo: a linha não existia (ou deixou de existir) ou é de outro ajuste.
  v_antes  boolean := case when tg_op <> 'INSERT' and old.chave = 'premiado.ligado' then old.valor = 'true'::jsonb end;
  v_depois boolean := case when tg_op <> 'DELETE' and new.chave = 'premiado.ligado' then new.valor = 'true'::jsonb end;
begin
  if (v_depois and v_antes is not true)
     or (v_antes = false and v_depois is null and public.premiado_ligado_em_alguma_regiao()) then
    perform public.premiado_carregar_telefones();
  end if;
  return null;
exception
  when lock_not_available or deadlock_detected then
    raise exception 'O Mercado Premiado não foi ligado: há contas sendo gravadas neste momento. Tente de novo em instantes.' using errcode = '55P03';
  when query_canceled or others then   -- query_canceled: passou do tempo máximo de uma consulta
    raise exception 'O Mercado Premiado não foi ligado: não foi possível registrar os números de WhatsApp já confirmados. Tente de novo.'
      using errcode = sqlstate, detail = sqlerrm;
end $$;
create trigger zz_premiado_ligar after insert or update or delete on public.configuracoes
  for each row execute function public.premiado_ao_ligar();

-- ---------------------------------------------------------------------
-- 3. Código de cada pessoa
-- ---------------------------------------------------------------------
-- Cria na primeira vez. Nulo com o programa desligado na região da pessoa e para quem não participa (sem WhatsApp
-- confirmado, equipe, conta bloqueada): os amigos dela confirmariam e ela ficaria sem os números.
create function public.premiado_codigo_de(p_usuario text)
returns text language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_letras constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   -- 32, sem I, O, 0 e 1
  v_codigo text;
  v_acaso  bytea;
begin
  if not public.premiado_participa(p_usuario)
     or not public.premiado_ligado((select p.microrregiao_id from public.perfis p where p.id = p_usuario)) then
    return null;
  end if;
  loop
    select c.codigo into v_codigo from public.premiado_codigos c where c.usuario_id = p_usuario;
    if found then return v_codigo; end if;
    if v_acaso is null then   -- vai criar: se a conta estava sendo apagada, espera e confere de novo
      perform public.premiado_travar_pessoa(p_usuario);
      if not public.premiado_participa(p_usuario) then return null; end if;
    end if;
    v_acaso := gen_random_bytes(7);
    -- Código já usado ou duas abas juntas: não insere, e a volta seguinte lê ou tenta outro.
    insert into public.premiado_codigos (usuario_id, codigo)
    select p_usuario, string_agg(substr(v_letras, 1 + get_byte(v_acaso, g) % 32, 1), '') from generate_series(0, 6) g
    on conflict do nothing;
  end loop;
end $$;

-- Nulo também enquanto nenhum aparelho foi gravado (premiado_marcar_origem): quem chamasse direto, sem passar pelo site,
-- teria um link que não dá para comparar com o aparelho do amigo.
create function public.premiado_meu_codigo()
returns text language sql security definer
set search_path = public, extensions
as $$
  select public.premiado_codigo_de(public.usuario_id())
   where exists (select 1 from public.premiado_codigos c where c.usuario_id = public.usuario_id() and c.aparelho is not null)
$$;

-- Aparelho e internet de quem indica. Dado que faltar não apaga o que já havia.
create function public.premiado_marcar_origem(p_usuario text, p_aparelho text, p_ip inet)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if public.premiado_codigo_de(p_usuario) is null then return; end if;
  update public.premiado_codigos c
     set aparelho = coalesce(nullif(btrim(left(p_aparelho, 100)), ''), c.aparelho), ip = coalesce(p_ip, c.ip)
   where c.usuario_id = p_usuario;
end $$;

-- Conta na pessoa e no período da região dela. Falso: o código não existe, ou o programa está desligado lá.
create function public.premiado_contar_clique(p_codigo text)
returns boolean language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_regiao  uuid;
  v_periodo uuid;
begin
  update public.premiado_codigos c set cliques = c.cliques + 1
    from public.perfis p
   where c.codigo = upper(btrim(p_codigo)) and p.id = c.usuario_id and public.premiado_ligado(p.microrregiao_id)
  returning p.microrregiao_id into v_regiao;
  if not found then return false; end if;
  v_periodo := (public.premiado_edicao_atual(v_regiao)).id;
  update public.premiado_edicoes e set cliques = e.cliques + 1 where e.id = v_periodo;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 4. Contas de apoio
-- ---------------------------------------------------------------------
-- Mesma internet: endereço igual; em IPv6, a mesma rede (/64), porque cada aparelho da casa tem um final diferente.
create function public.premiado_mesma_internet(a inet, b inet)
returns boolean language sql immutable security definer
set search_path = public, extensions
as $$
  select coalesce(case when family(a) = 6 and family(b) = 6 then network(set_masklen(a, 64)) = network(set_masklen(b, 64))
                       else host(a) = host(b) end, false)
$$;

-- O amigo já fez alguma coisa no site: anúncio no ar (ou vendido), pedido no Radar já liberado ou favorito.
create function public.premiado_tem_acao_real(p_usuario text)
returns boolean language sql stable security definer
set search_path = public, extensions
as $$
  select exists (select 1 from public.anuncios a join public.vitrines_lojas v on v.id = a.vitrine_id
                  where v.dono_id = p_usuario and a.status in ('ativo', 'vendido'))
      or exists (select 1 from public.radar_pedidos r where r.comprador_id = p_usuario and r.status in ('aberto', 'atendido'))
      or exists (select 1 from public.favoritos f where f.usuario_id = p_usuario)
$$;

-- Segura as duas pessoas, em ordem de ID, e depois a indicação, e devolve como ela está. Toda mudança numa
-- indicação passa por aqui: o que for lido depois não muda até o fim da transação. Quem está confirmando o
-- WhatsApp já segura o amigo, e só espera por quem indicou.
create function public.premiado_travar_indicacao(p_id uuid)
returns public.premiado_indicacoes language plpgsql security definer
set search_path = public, extensions
as $$
declare
  i        public.premiado_indicacoes;
  v_pessoa text;
begin
  select * into i from public.premiado_indicacoes x where x.id = p_id;
  for v_pessoa in select x from unnest(array[i.indicador_id, i.indicado_id]) x where x is not null order by x loop
    perform public.premiado_travar_pessoa(v_pessoa);
  end loop;
  select * into i from public.premiado_indicacoes x where x.id = p_id for update;
  return i;
end $$;

-- ---------------------------------------------------------------------
-- 5. O crédito
-- ---------------------------------------------------------------------
-- Confere as regras e dá os números dos dois. Devolve o estado em que a indicação ficou; se ainda falta alguma
-- coisa (o WhatsApp, a ação), devolve o estado em que ela já estava. Indicação resolvida não muda. Com p_aprovada
-- (decisão do painel), as suspeitas e a falta de ação não seguram; número de WhatsApp repetido recusa sempre.
-- Quem já está no próprio limite não ganha, e a indicação vale do mesmo jeito. Mas, se faltou número no período e
-- ninguém ganhou, ela fica em análise, o WhatsApp continua sem uso e a resposta é 'numeros_acabaram'.
-- Espera até 150 ms por trava. As esperas possíveis são seis (o número, no gatilho e aqui, quem indicou, a indicação
-- e os dois períodos), mais 50 ms em premiado_tentar_indicacao para anotar a falha. Somadas, 950 ms: menos que o
-- 1 segundo em que o Postgres escolhe quem cancelar. Quem desiste é o Premiado.
create function public.premiado_creditar_indicacao(p_id uuid, p_aprovada boolean default false)
returns text language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '150ms'
as $$
declare
  i          public.premiado_indicacoes;
  amigo      public.perfis;
  v_regiao   uuid;      -- de quem indicou; nula se a conta foi apagada
  v_resumo   text;
  v_recusa   text;
  v_deram    integer := 0;
  p          record;
begin
  i := public.premiado_travar_indicacao(p_id);
  if i.id is null or i.estado in ('valendo', 'recusada')
     or (i.estado = 'em_analise' and coalesce(i.motivo, '') not in ('falha_no_credito', 'numeros_acabaram')) then
    return i.estado;
  end if;
  select * into amigo from public.perfis x where x.id = i.indicado_id;
  if amigo.whatsapp is null or amigo.whatsapp_verificado_em is null then return i.estado; end if;

  select x.microrregiao_id into v_regiao from public.perfis x where x.id = i.indicador_id;
  if not public.premiado_ligado(amigo.microrregiao_id) and (v_regiao is null or not public.premiado_ligado(v_regiao)) then
    -- Só a confirmação do WhatsApp com o programa desligado recusa. Quem já tinha confirmado continua esperando.
    if p_aprovada or i.estado <> 'aguardando_whatsapp' then return i.estado; end if;
    v_recusa := 'programa_desligado';
  elsif not public.premiado_participa(amigo.id) then
    v_recusa := 'amigo_nao_participa';
  else
    -- Número livre: não rendeu antes e não foi confirmado por outra conta antes de esta existir. Registra aqui
    -- também, para o caso de o registro na confirmação ter falhado.
    v_resumo := public.premiado_resumo_telefone(amigo.whatsapp);
    perform public.premiado_registrar_telefone(amigo.whatsapp);
    perform 1 from public.premiado_telefones t
      where t.resumo = v_resumo and t.usado_em is null and t.visto_em >= amigo.criado_em for update;
    if not found then v_recusa := 'whatsapp_repetido'; end if;
  end if;

  i.confirmado_em := coalesce(i.confirmado_em, now());
  i.motivo := v_recusa;
  if v_recusa is not null then
    i.estado := 'recusada';
  elsif not p_aprovada and public.config('premiado.exigir_acao_real', amigo.microrregiao_id, 'false'::jsonb) = 'true'::jsonb
        and not public.premiado_tem_acao_real(amigo.id) then
    i.estado := 'aguardando_acao';
  else
    -- Com quem indicou travado, esta conta não muda enquanto os números são dados.
    if v_regiao is not null and (
         select count(*) from public.premiado_indicacoes x
          where x.indicador_id = i.indicador_id and x.id <> i.id and x.estado <> 'recusada'
            and (x.confirmado_em at time zone 'America/Fortaleza')::date = (i.confirmado_em at time zone 'America/Fortaleza')::date)
         >= public.premiado_config_inteiro('premiado.indicacoes_dia_alerta', v_regiao, 10)
       and not 'muitas_no_dia' = any (i.suspeitas) then
      i.suspeitas := i.suspeitas || 'muitas_no_dia'::text;
    end if;
    i.estado := case when p_aprovada or i.suspeitas = '{}' then 'valendo' else 'em_analise' end;
    perform set_config('premiado.esgotado', '', true);
    -- Cada um no período da própria região, e só se o programa está ligado lá (premiado_dar_numeros confere).
    -- Em ordem de região: duas indicações cruzadas entre regiões travam os períodos na mesma ordem.
    for p in select x.id, x.microrregiao_id, case when x.id = i.indicado_id then 'indicado' else 'indicou' end as acao
               from public.perfis x where x.id in (i.indicador_id, i.indicado_id) order by x.microrregiao_id, x.id loop
      v_deram := v_deram + cardinality(public.premiado_dar_numeros(p.id, p.acao, i.id::text,
                   public.premiado_config_inteiro('premiado.numeros_' || p.acao, p.microrregiao_id), i.estado));
    end loop;
    if v_deram = 0 and current_setting('premiado.esgotado', true) = '1' then
      i.estado := 'em_analise';
      i.motivo := 'numeros_acabaram';
    else
      update public.premiado_telefones t set usado_em = now() where t.resumo = v_resumo;
    end if;
  end if;
  update public.premiado_indicacoes x
     set estado = i.estado, motivo = i.motivo, suspeitas = i.suspeitas, confirmado_em = i.confirmado_em where x.id = i.id;
  return case when i.motivo = 'numeros_acabaram' then i.motivo else i.estado end;
end $$;

-- Tenta o crédito do amigo e nunca dá erro: é o que os gatilhos e o registro chamam. Sem indicação esperando, é só
-- uma busca no índice. Na falha, desfaz tudo, anota para o painel e põe a indicação na lista de análise. Se nem isso
-- der, ela continua esperando, e as mesmas saídas servem: o painel também decide a que está esperando.
create function public.premiado_tentar_indicacao(p_usuario text)
returns void language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '150ms'
as $$
declare v_id uuid;
begin
  select i.id into v_id from public.premiado_indicacoes i join public.perfis p on p.id = i.indicado_id
   where i.indicado_id = p_usuario and p.whatsapp is not null and p.whatsapp_verificado_em is not null
     and (i.estado in ('aguardando_whatsapp', 'aguardando_acao') or (i.estado = 'em_analise' and i.motivo in ('falha_no_credito', 'numeros_acabaram')));
  if not found then return; end if;
  perform public.premiado_creditar_indicacao(v_id);
exception when others then
  perform public.premiado_falhou(p_usuario, 'indicacao', v_id::text, sqlerrm, sqlstate);
  begin
    perform set_config('lock_timeout', '50ms', true);   -- volta ao valor de antes no fim da função
    update public.premiado_indicacoes i
       set estado = 'em_analise', motivo = 'falha_no_credito', confirmado_em = coalesce(i.confirmado_em, now())
     where i.id = v_id and i.estado in ('aguardando_whatsapp', 'aguardando_acao');
  exception when others then
    raise warning 'Mercado Premiado: indicação % fora da lista de análise: % (%)', v_id, sqlerrm, sqlstate;
  end;
end $$;

-- ---------------------------------------------------------------------
-- 6. Registro da indicação (o servidor do site chama, com o código guardado do link)
-- ---------------------------------------------------------------------
-- 'registrada' | 'ja_tinha' | 'conta_antiga' | 'propria' | 'invalida' | 'desligado'. 'desligado' é nas duas regiões.
-- 'conta_antiga' também é a resposta quando o amigo já tinha conta antes de quem indicou: sem isso, duas contas
-- novas indicariam uma à outra. Se der erro de espera (55P03), nada foi gravado e o site pode chamar de novo.
create function public.premiado_registrar_indicacao(p_usuario text, p_codigo text, p_aparelho text, p_ip inet)
returns text language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '450ms'
as $$
declare
  amigo       public.perfis;
  quem        public.perfis;
  c           public.premiado_codigos;
  v_suspeitas text[] := '{}';
  v_pessoa    text;
begin
  select * into amigo from public.perfis x where x.id = p_usuario;
  if not found then return 'invalida'; end if;
  select * into c from public.premiado_codigos x where x.codigo = upper(btrim(p_codigo));
  select * into quem from public.perfis x where x.id = c.usuario_id;
  if not public.premiado_ligado(amigo.microrregiao_id) and (quem.id is null or not public.premiado_ligado(quem.microrregiao_id)) then
    return 'desligado';
  end if;
  if quem.id is null then return 'invalida'; end if;
  if quem.id = amigo.id then return 'propria'; end if;
  if exists (select 1 from public.premiado_indicacoes i where i.indicado_id = amigo.id) then
    perform public.premiado_tentar_indicacao(amigo.id);   -- completa a que falhou, se for o caso
    return 'ja_tinha';
  end if;
  if amigo.criado_em <= now() - interval '24 hours' or amigo.criado_em < quem.criado_em then return 'conta_antiga'; end if;

  if nullif(btrim(left(p_aparelho, 100)), '') = c.aparelho then v_suspeitas := v_suspeitas || 'mesmo_aparelho'::text; end if;
  if public.premiado_mesma_internet(p_ip, c.ip) or public.premiado_mesma_internet(p_ip, quem.criado_ip) then
    v_suspeitas := v_suspeitas || 'mesma_internet'::text;
  end if;

  -- Com o amigo travado, a confirmação do WhatsApp vem antes (e o crédito sai aqui) ou depois (e sai no gatilho).
  for v_pessoa in select x from unnest(array[amigo.id, quem.id]) x order by x loop
    if public.premiado_travar_pessoa(v_pessoa) is null then return 'invalida'; end if;   -- conta apagada agora há pouco
  end loop;
  -- Na conta apagada o perfil pode ficar (pagamento ou prova), e o que foi lido antes da trava já não vale. Apagada é a
  -- revogada que não está bloqueada: bloquear também revoga, e com quem indicou só bloqueado o amigo ganha os dele.
  if not exists (select 1 from public.premiado_codigos x where x.codigo = c.codigo and x.usuario_id = quem.id)
     or exists (select 1 from public.contas_revogadas r where r.usuario_id in (amigo.id, quem.id)
                 and not exists (select 1 from public.contas_bloqueadas b where b.usuario_id = r.usuario_id)) then return 'invalida'; end if;
  insert into public.premiado_indicacoes (indicador_id, indicado_id, suspeitas, estado)
  values (quem.id, amigo.id, v_suspeitas, 'aguardando_whatsapp') on conflict (indicado_id) do nothing;
  if not found then return 'ja_tinha'; end if;
  perform public.premiado_tentar_indicacao(amigo.id);
  return 'registrada';
end $$;

-- ---------------------------------------------------------------------
-- 7. Gatilhos: rodam depois da ação principal e nunca a derrubam
-- ---------------------------------------------------------------------
-- Número confirmado: registra, se o programa está ligado em alguma região, e tenta o crédito.
create function public.premiado_ao_confirmar_whatsapp()
returns trigger language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '150ms'
as $$
begin
  begin
    perform public.premiado_registrar_telefone(new.whatsapp);
  exception when others then
    perform public.premiado_falhou(new.id, 'telefone', 'whatsapp', sqlerrm, sqlstate);   -- o ID só em usuario_id
  end;
  perform public.premiado_tentar_indicacao(new.id);
  return null;
end $$;
-- O nome põe estes depois de zz_vincular_whatsapp_perfil, que decide de quem é o número: quem chega aqui já é o dono.
create trigger zzz_premiado_whatsapp_novo after insert on public.perfis
  for each row when (new.whatsapp is not null and new.whatsapp_verificado_em is not null)
  execute function public.premiado_ao_confirmar_whatsapp();
create trigger zzz_premiado_whatsapp_mudou after update on public.perfis
  for each row when (new.whatsapp is not null and new.whatsapp_verificado_em is not null
    and (old.whatsapp, old.whatsapp_verificado_em) is distinct from (new.whatsapp, new.whatsapp_verificado_em))
  execute function public.premiado_ao_confirmar_whatsapp();

-- O programa nasce desligado, e esta migração não guarda número nenhum. Só se alguém o ligou entre a primeira migração
-- e esta, antes de o gatilho de ligar existir, a carga é feita aqui.
do $$ begin
  if public.premiado_ligado_em_alguma_regiao() then perform public.premiado_carregar_telefones(); end if;
end $$;

-- A ação do amigo completa a indicação que esperava por ela, e a que tinha falhado.
create function public.premiado_ao_agir()
returns trigger language plpgsql security definer
set search_path = public, extensions
as $$
begin
  if tg_table_name = 'anuncios' then
    perform public.premiado_tentar_indicacao((select v.dono_id from public.vitrines_lojas v where v.id = new.vitrine_id));
  elsif tg_table_name = 'radar_pedidos' then
    perform public.premiado_tentar_indicacao(new.comprador_id);
  else
    perform public.premiado_tentar_indicacao(new.usuario_id);
  end if;
  return null;
end $$;
create trigger zz_premiado_indicacao_anuncio_novo after insert on public.anuncios
  for each row when (new.status = 'ativo') execute function public.premiado_ao_agir();
-- Reativar, que as rotinas do sistema fazem em massa, não chama a função.
create trigger zz_premiado_indicacao_anuncio_mudou after update on public.anuncios
  for each row when (new.status = 'ativo' and old.status in ('rascunho', 'em_analise')) execute function public.premiado_ao_agir();
create trigger zz_premiado_indicacao_radar_novo after insert on public.radar_pedidos
  for each row when (new.status = 'aberto') execute function public.premiado_ao_agir();
create trigger zz_premiado_indicacao_radar_mudou after update on public.radar_pedidos
  for each row when (new.status = 'aberto' and old.status is distinct from new.status) execute function public.premiado_ao_agir();
create trigger zz_premiado_indicacao_favorito after insert on public.favoritos
  for each row execute function public.premiado_ao_agir();

-- ---------------------------------------------------------------------
-- 8. Painel
-- ---------------------------------------------------------------------
-- As indicações de uma região (de qualquer um dos dois, ou dos números deles), da mais nova para a mais antiga:
-- {total, itens}, 30 por página. Região ou estado nulo traz todos; 'para_decidir' são as em análise que o painel
-- ainda pode decidir. Nunca sai IP, aparelho, telefone ou ID de conta; nome nulo é conta apagada.
-- "aberta": ainda dá para decidir. "fecha_em": até quando; nulo se ela ainda não tem números.
-- "numeros_indicador" e "numeros_indicado": quantos cada um tem por esta indicação, sem os cancelados.
create function public.admin_premiado_indicacoes(p_regiao uuid, p_estado text, p_pagina integer default 1)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  return (
    -- O estado filtra antes de contar números e procurar nomes: a tela Hoje só quer o total dos que esperam decisão.
    with filtradas as (
      select i.*, n.do_indicador, n.do_indicado, n.fecha_em,
             i.estado not in ('valendo', 'recusada') and coalesce(n.aberto, true) as aberta
        from public.premiado_indicacoes i
        left join public.perfis quem on quem.id = i.indicador_id
        left join public.perfis amigo on amigo.id = i.indicado_id
        cross join lateral (
          select count(*) filter (where x.acao = 'indicou' and x.estado <> 'cancelado') as do_indicador,
                 count(*) filter (where x.acao = 'indicado' and x.estado <> 'cancelado') as do_indicado,
                 min(e.fecha_em) as fecha_em, bool_and(e.status = 'aberta' and e.fecha_em > now()) as aberto,
                 bool_or(e.microrregiao_id = p_regiao) as da_regiao
            from public.premiado_numeros x join public.premiado_edicoes e on e.id = x.edicao_id
           where x.origem = i.id::text and x.acao in ('indicou', 'indicado')) n
       where (p_estado is null or i.estado = case p_estado when 'para_decidir' then 'em_analise' else p_estado end)
         and (p_estado is distinct from 'para_decidir' or coalesce(n.aberto, true))
         and (p_regiao is null or p_regiao in (quem.microrregiao_id, amigo.microrregiao_id) or n.da_regiao)),
    pagina as (
      select * from filtradas order by criado_em desc, id
       limit 30 offset (greatest(1, least(coalesce(p_pagina, 1), 100000)) - 1) * 30)
    select jsonb_build_object('total', (select count(*) from filtradas), 'itens', coalesce((
      select jsonb_agg(jsonb_build_object('id', f.id, 'estado', f.estado, 'motivo', f.motivo, 'suspeitas', f.suspeitas,
               'indicador', quem.nome, 'indicado', amigo.nome,
               'numeros_indicador', f.do_indicador, 'numeros_indicado', f.do_indicado, 'fecha_em', f.fecha_em,
               'aberta', f.aberta, 'criado_em', f.criado_em, 'confirmado_em', f.confirmado_em,
               'decidido_em', f.decidido_em, 'decidido_por', adm.nome) order by f.criado_em desc, f.id)
        from pagina f
        left join public.perfis quem on quem.id = f.indicador_id
        left join public.perfis amigo on amigo.id = f.indicado_id
        left join public.perfis adm on adm.id = f.decidido_por), '[]'::jsonb)));
end $$;

-- Aprova ou recusa uma indicação ainda não resolvida, com o período dos números aberto. A que não tem números
-- (falhou, ou espera a ação do amigo) rende agora, no período aberto. Devolve {estado, numeros_indicador,
-- numeros_indicado}: como ela ficou e quantos números valendo cada um tem por ela. Aprovar pode terminar em
-- 'recusada', se o WhatsApp do amigo já rendeu em outra conta, e em zero números para quem já está no próprio limite.
create function public.admin_premiado_decidir(p_id uuid, p_aprovar boolean, p_motivo text)
returns jsonb language plpgsql security definer
set search_path = public, extensions
set lock_timeout = '450ms'
as $$
declare
  i        public.premiado_indicacoes;
  v_antes  text;
  v_estado text;
  v_texto  text := nullif(btrim(left(p_motivo, 300)), '');
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if p_aprovar is null then raise exception 'Escolha aprovar ou recusar.' using errcode = '22023'; end if;
  i := public.premiado_travar_indicacao(p_id);
  if i.id is null then raise exception 'Indicação não encontrada.' using errcode = 'P0002'; end if;
  v_antes := i.estado;
  if v_antes in ('valendo', 'recusada') then raise exception 'Esta indicação já foi decidida.' using errcode = '22023'; end if;
  if exists (select 1 from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
              where n.origem = i.id::text and n.acao in ('indicou', 'indicado')
                and (e.status <> 'aberta' or e.fecha_em <= clock_timestamp())) then
    raise exception 'Este período já fechou.' using errcode = '55000';
  end if;

  if p_aprovar and (v_antes <> 'em_analise' or i.motivo in ('falha_no_credito', 'numeros_acabaram')) then
    v_estado := public.premiado_creditar_indicacao(i.id, true);
    -- O erro desfaz tudo: a indicação continua como estava, sem decisão.
    if v_estado = 'numeros_acabaram' then
      raise exception 'Acabaram os números deste período, e ninguém ganharia nada. A indicação continua esperando: aprove quando abrir o próximo período.' using errcode = '55000';
    end if;
    if v_estado not in ('valendo', 'recusada') then
      if exists (select 1 from public.perfis p where p.id = i.indicado_id and p.whatsapp is not null and p.whatsapp_verificado_em is not null) then
        raise exception 'O Mercado Premiado está desligado na região destas pessoas.' using errcode = '22023';
      end if;
      raise exception 'O amigo ainda não confirmou o WhatsApp.' using errcode = '22023';
    end if;
  else
    v_estado := case when p_aprovar then 'valendo' else 'recusada' end;
    update public.premiado_numeros n
       set estado = case when p_aprovar then 'valendo' else 'cancelado' end,
           motivo = case when p_aprovar then null else 'indicacao_recusada' end
     where n.origem = i.id::text and n.acao in ('indicou', 'indicado') and n.estado = 'em_analise';
  end if;

  update public.premiado_indicacoes x
     set estado = v_estado, decidido_por = public.usuario_id(), decidido_em = now(),
         motivo = case when p_aprovar and v_estado = 'recusada' then x.motivo   -- a regra recusou: fica o motivo dela
                       when p_aprovar then v_texto else coalesce(v_texto, 'recusada_no_painel') end
   where x.id = i.id returning * into i;
  insert into public.logs_atividade (tabela, registro_id, acao, usuario_id, ip, user_agent, dados_antes, dados_depois)
  select 'premiado_indicacoes', i.id::text, 'UPDATE', public.usuario_id(), public.ip_requisicao(), public.user_agent_requisicao(),
         jsonb_build_object('estado', v_antes), jsonb_build_object('estado', i.estado, 'motivo', i.motivo, 'aprovar', p_aprovar);
  return (
    select jsonb_build_object('estado', i.estado, 'numeros_indicador', count(*) filter (where n.acao = 'indicou'),
             'numeros_indicado', count(*) filter (where n.acao = 'indicado'))
      from public.premiado_numeros n
     where n.origem = i.id::text and n.acao in ('indicou', 'indicado') and n.estado = 'valendo');
exception when lock_not_available then
  raise exception 'Outra ação destas pessoas está em andamento. Tente de novo em instantes.' using errcode = '55P03';
end $$;

-- Os números de um período da região (sem p_edicao, o atual). Só lê: período que ainda não nasceu vem com as datas,
-- sem ID e zerado.
--   numeros: entregues, sem os cancelados (em_analise está dentro). ocupados: todos, porque o cancelado não volta a
--     sair; em 100 mil o período acaba.
--   confirmados: indicações valendo com os números neste período (os de quem indicou; sem eles, os do amigo). Assim a
--     conta não muda depois e combina com os participantes. A que não deu número a ninguém conta pela data da
--     confirmação e pela região de quem indicou.
create function public.admin_premiado_resumo(p_regiao uuid, p_edicao uuid default null)
returns jsonb language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  e             public.premiado_edicoes;
  c             record;
  n             record;
  v_confirmados integer;
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if not exists (select 1 from public.microrregioes m where m.id = p_regiao) then
    raise exception 'Região não encontrada.' using errcode = 'P0002';
  end if;
  if p_edicao is not null then
    select * into e from public.premiado_edicoes x where x.id = p_edicao and x.microrregiao_id = p_regiao;
    if not found then raise exception 'Período não encontrado.' using errcode = 'P0002'; end if;
  else
    select * into c from public.premiado_calendario(now());
    select * into e from public.premiado_edicoes x where x.microrregiao_id = p_regiao and x.sabado = c.sabado;
    if not found then
      e.sabado := c.sabado; e.abre_em := c.abre_em; e.fecha_em := c.fecha_em; e.status := 'aberta'; e.cliques := 0;
    end if;
  end if;

  select count(*) as ocupados, count(*) filter (where x.estado <> 'cancelado') as numeros,
         count(*) filter (where x.estado = 'em_analise') as em_analise,
         count(distinct x.usuario_id) filter (where x.estado <> 'cancelado') as participantes
    into n from public.premiado_numeros x where x.edicao_id = e.id;
  select count(*) into v_confirmados
    from public.premiado_indicacoes i
    left join public.perfis quem on quem.id = i.indicador_id
    left join public.perfis amigo on amigo.id = i.indicado_id
    left join lateral (
      select x.edicao_id from public.premiado_numeros x
       where x.origem = i.id::text and x.acao in ('indicou', 'indicado') and x.estado <> 'cancelado'
       order by x.acao = 'indicou' desc limit 1) n_dela on true
   where i.estado = 'valendo'
     and case when n_dela.edicao_id is not null then n_dela.edicao_id = e.id
              else i.confirmado_em >= e.abre_em and i.confirmado_em < e.fecha_em
                   and coalesce(quem.microrregiao_id, amigo.microrregiao_id) = p_regiao end;

  return jsonb_build_object(
    'edicao', jsonb_build_object('id', e.id, 'sabado', e.sabado, 'abre_em', e.abre_em, 'fecha_em', e.fecha_em,
      'status', e.status, 'aberta', e.status = 'aberta' and e.fecha_em > now(),
      'premio_titulo', e.premio_titulo, 'premio_texto', e.premio_texto, 'premio_foto_url', e.premio_foto_url,
      'loja', (select jsonb_build_object('id', v.id, 'nome', v.nome, 'slug', v.slug, 'ativa', v.status = 'ativa')
                 from public.vitrines_lojas v where v.id = e.premio_loja_id)),
    'participantes', n.participantes, 'numeros', n.numeros, 'em_analise', n.em_analise, 'ocupados', n.ocupados,
    'cliques', e.cliques, 'confirmados', v_confirmados,
    'por_participante', round(v_confirmados::numeric / nullif(n.participantes, 0), 2),
    'por_acao', coalesce((select jsonb_agg(jsonb_build_object('acao', a.acao, 'numeros', a.numeros, 'pessoas', a.pessoas) order by a.numeros desc, a.acao)
      from (select x.acao, count(*) as numeros, count(distinct x.usuario_id) as pessoas
              from public.premiado_numeros x where x.edicao_id = e.id and x.estado <> 'cancelado' group by x.acao) a), '[]'::jsonb),
    'periodos', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'sabado', x.sabado) order by x.sabado desc)
      from public.premiado_edicoes x where x.microrregiao_id = p_regiao), '[]'::jsonb));
end $$;

-- Grava o prêmio do período aberto, que nasce aqui se ainda não existe. p_sabado é o período que a tela mostrava: se
-- ele fechou enquanto a pessoa escrevia, nada muda, e o prêmio não cai no período seguinte. Devolve o ID do período.
create function public.admin_premiado_salvar_premio(
  p_regiao uuid, p_sabado date, p_titulo text, p_texto text, p_foto_url text, p_loja_id uuid)
returns uuid language plpgsql security definer
set search_path = public, extensions
as $$
declare
  e        public.premiado_edicoes;
  v_titulo text := nullif(btrim(p_titulo), '');
  v_texto  text := nullif(btrim(p_texto), '');
  v_foto   text := nullif(btrim(p_foto_url), '');
  v_antes  jsonb;
begin
  if not public.e_admin() then raise exception 'Acesso restrito.' using errcode = '42501'; end if;
  if not exists (select 1 from public.microrregioes m where m.id = p_regiao) then
    raise exception 'Região não encontrada.' using errcode = 'P0002';
  end if;
  if v_titulo is null then raise exception 'Escreva o nome do prêmio.' using errcode = '22023'; end if;
  if length(v_titulo) > 80 then raise exception 'O nome do prêmio pode ter até 80 letras.' using errcode = '22023'; end if;
  if length(v_texto) > 300 then raise exception 'Os detalhes do prêmio podem ter até 300 letras.' using errcode = '22023'; end if;
  if v_foto !~ '^https://[^[:space:]]+$' or length(v_foto) > 500 then
    raise exception 'O link da foto precisa começar com https:// e ter até 500 letras.' using errcode = '22023';
  end if;

  e := public.premiado_edicao_atual(p_regiao, clock_timestamp());
  select * into e from public.premiado_edicoes x where x.id = e.id for no key update;
  if e.sabado is distinct from p_sabado or e.status <> 'aberta' or e.fecha_em <= clock_timestamp() then
    raise exception 'Este período já fechou.' using errcode = '55000';
  end if;
  -- A loja que já estava escolhida pode ter saído do ar depois: não impede mudar o resto.
  if p_loja_id is not null and p_loja_id is distinct from e.premio_loja_id
     and not exists (select 1 from public.vitrines_lojas v where v.id = p_loja_id and v.status = 'ativa') then
    raise exception 'Esta loja não está no ar. Escolha outra.' using errcode = '22023';
  end if;

  v_antes := jsonb_build_object('premio_titulo', e.premio_titulo, 'premio_texto', e.premio_texto,
               'premio_foto_url', e.premio_foto_url, 'premio_loja_id', e.premio_loja_id);
  update public.premiado_edicoes x
     set premio_titulo = v_titulo, premio_texto = v_texto, premio_foto_url = v_foto, premio_loja_id = p_loja_id
   where x.id = e.id returning * into e;
  insert into public.logs_atividade (tabela, registro_id, acao, usuario_id, ip, user_agent, dados_antes, dados_depois)
  values ('premiado_edicoes', e.id::text, 'UPDATE', public.usuario_id(), public.ip_requisicao(), public.user_agent_requisicao(), v_antes,
          jsonb_build_object('premio_titulo', e.premio_titulo, 'premio_texto', e.premio_texto,
            'premio_foto_url', e.premio_foto_url, 'premio_loja_id', e.premio_loja_id));
  return e.id;
end $$;

-- ---------------------------------------------------------------------
-- 9. Permissões
-- ---------------------------------------------------------------------
revoke all on function
  public.premiado_resumo_telefone(text), public.premiado_ligado_em_alguma_regiao(), public.premiado_registrar_telefone(text),
  public.premiado_carregar_telefones(), public.premiado_ao_ligar(), public.premiado_codigo_de(text),
  public.premiado_meu_codigo(), public.premiado_marcar_origem(text, text, inet), public.premiado_contar_clique(text),
  public.premiado_mesma_internet(inet, inet), public.premiado_tem_acao_real(text), public.premiado_travar_indicacao(uuid),
  public.premiado_creditar_indicacao(uuid, boolean), public.premiado_tentar_indicacao(text),
  public.premiado_registrar_indicacao(text, text, text, inet), public.premiado_ao_confirmar_whatsapp(), public.premiado_ao_agir(),
  public.admin_premiado_indicacoes(uuid, text, integer), public.admin_premiado_decidir(uuid, boolean, text),
  public.admin_premiado_resumo(uuid, uuid), public.admin_premiado_salvar_premio(uuid, date, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.premiado_meu_codigo(), public.admin_premiado_indicacoes(uuid, text, integer),
  public.admin_premiado_decidir(uuid, boolean, text), public.admin_premiado_resumo(uuid, uuid),
  public.admin_premiado_salvar_premio(uuid, date, text, text, text, uuid) to authenticated;
grant execute on function public.premiado_marcar_origem(text, text, inet), public.premiado_contar_clique(text),
  public.premiado_registrar_indicacao(text, text, text, inet) to service_role;
