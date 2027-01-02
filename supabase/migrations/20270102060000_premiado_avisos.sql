-- Mercado Premiado, lembrete do número do dia: no sino do site e, para quem ligar, como notificação no celular.
-- Regras em docs/gestao/MERCADO-PREMIADO.md.
--
--   * Uma regra só diz quem é lembrado (premiado_quem_lembrar), para o sino e para o celular.
--   * Só das 9h00 às 10h59 de Fortaleza, nos dias de pegar número. A hora é conferida aqui dentro, não só na agenda.
--   * O sino é feito no banco e não depende do site. O celular depende: o banco escolhe os aparelhos, marca o dia e o
--     site envia. Um aparelho é marcado antes do envio e não é tentado de novo no mesmo dia.
--   * O endereço do aparelho é um segredo de quem o ligou: ninguém lê a tabela direto.
--
-- Ordem na publicação: sobe ANTES do código, com 010000, 020000, 030000, 050000 e 070000. A 20270102040000 sobe depois dele e
-- põe o aviso novo em Preferências. Com o programa desligado, nada aqui avisa ninguém.
-- Função recriada: public.premiado_capturar(), de 20270102020000 (o create or replace mantém os grants).

-- Espera curta: ver o começo de 20270102010000_premiado_base.sql. Rode o arquivo inteiro de uma vez.
set local lock_timeout = '3s';
lock table public.perfis, public.notificacoes in share row exclusive mode;

-- ---------------------------------------------------------------------
-- 1. Aparelhos
-- ---------------------------------------------------------------------
-- Só os serviços de notificação dos navegadores, sem usuário e sem porta. O site confere a mesma lista antes de enviar
-- (src/lib/premiado/push.ts): mudou aqui, muda lá.
create function public.premiado_endereco_aceito(p_endpoint text)
returns boolean language sql immutable
set search_path = public, extensions
as $$
  select length(p_endpoint) <= 2048 and p_endpoint ~
    '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))/[!-~]*$'
$$;

create table public.premiado_aparelhos (
  id           uuid primary key default gen_random_uuid(),
  usuario_id   text not null references public.perfis (id) on delete cascade on update cascade,
  endpoint     text not null unique check (public.premiado_endereco_aceito(endpoint)),
  ultimo_envio date,                          -- dia de Fortaleza do último lembrete, marcado antes do envio
  falhas       integer not null default 0,    -- seguidas
  criado_em    timestamptz not null default now()   -- última vez que a pessoa ligou
);
create index premiado_aparelhos_usuario on public.premiado_aparelhos (usuario_id);
alter table public.premiado_aparelhos enable row level security;
revoke all on public.premiado_aparelhos from public, anon, authenticated, service_role;

-- Liga o lembrete neste aparelho para a conta que está aberta nele, mesmo que antes fosse de outra (celular
-- compartilhado). Até 5 por pessoa: o novo entra e sai o mais antigo. Ligar aqui também liga o aviso em Preferências.
create function public.premiado_salvar_aparelho(p_endpoint text)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare v_eu text := public.usuario_id();
begin
  if v_eu is null then raise exception 'Entre na sua conta para continuar.' using errcode = '28000'; end if;
  if public.premiado_endereco_aceito(p_endpoint) is not true then
    raise exception 'Este aparelho não pode receber o lembrete.' using errcode = '22023';
  end if;
  -- Dois toques juntos: o segundo espera aqui. E quem esperou a própria conta ser apagada já não participa.
  perform 1 from public.perfis p where p.id = v_eu for no key update;
  if not public.premiado_participa(v_eu) then
    raise exception 'Esta conta não participa do Mercado Premiado.' using errcode = '42501';
  end if;
  -- ultimo_envio fica: trocar de conta não faz o mesmo celular tocar duas vezes no dia.
  insert into public.premiado_aparelhos as a (usuario_id, endpoint) values (v_eu, p_endpoint)
  on conflict (endpoint) do update set usuario_id = excluded.usuario_id, falhas = 0, criado_em = now();
  delete from public.premiado_aparelhos a
   where a.usuario_id = v_eu and a.id not in (
     select b.id from public.premiado_aparelhos b where b.usuario_id = v_eu
      order by (b.endpoint = p_endpoint) desc, b.criado_em desc, b.id limit 5);
  insert into public.preferencias_avisos as pa (usuario_id, tipo, canal, ligado) values (v_eu, 'premiado_lembrete', 'app', true)
  on conflict (usuario_id, tipo, canal) do update set ligado = true, atualizado_em = now() where not pa.ligado;
end $$;

create function public.premiado_tirar_aparelho(p_endpoint text)
returns void language sql security definer
set search_path = public, extensions
as $$ delete from public.premiado_aparelhos where usuario_id = public.usuario_id() and endpoint = p_endpoint $$;

-- A tela só diz "ligado" se este aparelho está guardado nesta conta e o aviso não foi desligado em Preferências.
create function public.premiado_aparelho_ligado(p_endpoint text)
returns boolean language sql stable security definer
set search_path = public, extensions
as $$
  select exists (select 1 from public.premiado_aparelhos a where a.usuario_id = public.usuario_id() and a.endpoint = p_endpoint)
     and not exists (select 1 from public.preferencias_avisos pa
                      where pa.usuario_id = public.usuario_id() and pa.tipo = 'premiado_lembrete' and pa.canal = 'app' and not pa.ligado)
$$;

-- ---------------------------------------------------------------------
-- 2. Quem é lembrado
-- ---------------------------------------------------------------------
-- As mesmas condições de premiado_capturar_em: lembrar quem não pode pegar seria prometer à toa. Os ajustes são lidos
-- uma vez por região. ultimo_dia: a sexta em que a lista fecha.
create function public.premiado_quem_lembrar(p_quando timestamptz)
returns table(usuario_id text, ultimo_dia boolean) language plpgsql stable security definer
set search_path = public, extensions
as $$
declare
  v_local  timestamp := p_quando at time zone 'America/Fortaleza';
  v_dia    date := v_local::date;
  v_sabado date;
begin
  if v_local::time < time '09:00' or v_local::time >= time '11:00' then return; end if;
  select c.sabado into v_sabado from public.premiado_calendario(p_quando) c;
  return query
  with regioes as materialized (
    select m.id, public.premiado_config_inteiro('premiado.limite_periodo', m.id) as limite from public.microrregioes m
     where public.premiado_ligado(m.id) and public.premiado_dia_de_captura(v_dia, m.id)
       and public.premiado_config_inteiro('premiado.numeros_captura', m.id) > 0)
  select p.id, v_dia = v_sabado - 1
    from regioes r join public.perfis p on p.microrregiao_id = r.id
   where not exists (select 1 from public.preferencias_avisos pa
                      where pa.usuario_id = p.id and pa.tipo = 'premiado_lembrete' and pa.canal = 'app' and not pa.ligado)
     and not exists (select 1 from public.premiado_numeros n
                      where n.usuario_id = p.id and n.acao = 'captura' and n.origem = v_dia::text)
     and (r.limite = 0 or r.limite > (
           select count(*) from public.premiado_numeros n join public.premiado_edicoes e on e.id = n.edicao_id
            where n.usuario_id = p.id and n.estado <> 'cancelado' and e.sabado = v_sabado))
     and public.premiado_participa(p.id);
end $$;

-- ---------------------------------------------------------------------
-- 3. Sino
-- ---------------------------------------------------------------------
-- Um por dia. A primeira rodada do dia tira os de outros dias, de todo mundo: lembrete vencido não serve nem para quem
-- desligou o aviso, nem com o programa desligado, nem em dia sem número para pegar. O erro com uma pessoa não tira o das outras.
create index notificacoes_lembrete_idx on public.notificacoes (chave) where tipo = 'premiado_lembrete';

create function public.premiado_lembrar_sino_em(p_quando timestamptz)
returns integer language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_local  timestamp := p_quando at time zone 'America/Fortaleza';
  v_dia    text := v_local::date::text;
  v_chave  text := 'premiado:lembrete:' || v_dia;
  v_feitos integer := 0;
  v_erro   boolean := false;
  r        record;
begin
  if v_local::time < time '09:00' or v_local::time >= time '11:00' then return 0; end if;
  delete from public.notificacoes a where a.tipo = 'premiado_lembrete' and a.chave is distinct from v_chave;
  -- Quem pegou o número enquanto a rodada anterior gravava: o lembrete dela não serve mais.
  update public.notificacoes a set lida_em = now()
   where a.tipo = 'premiado_lembrete' and a.chave = v_chave and a.lida_em is null
     and exists (select 1 from public.premiado_numeros n where n.usuario_id = a.usuario_id and n.acao = 'captura' and n.origem = v_dia);
  -- Assim, e não com "not exists": a chave do dia é nova para o banco, que escolhia comparar todos com todos (11 s com
  -- 20 mil pessoas). Aqui é sempre uma busca no índice por pessoa.
  for r in
    select q.usuario_id, q.ultimo_dia from public.premiado_quem_lembrar(p_quando) q
     where (select a.id from public.notificacoes a where a.usuario_id = q.usuario_id and a.chave = v_chave) is null
  loop
    begin
      if public.notificar(r.usuario_id, 'premiado_lembrete', 'Hoje é dia de pegar seu número',
           case when r.ultimo_dia then 'É o último dia desta lista. ' else '' end || 'Toque para pegar seu número da sorte.',
           '/minha-conta/numeros', v_chave) then
        v_feitos := v_feitos + 1;
      end if;
    exception when others then
      v_erro := true;
      raise warning 'Mercado Premiado: lembrete não gravado no sino: % (%)', sqlerrm, sqlstate;
    end;
  end loop;
  if v_erro then perform public.registrar_falha('rotina_respondeu_erro'); end if;
  return v_feitos;
end $$;

create function public.premiado_lembrar_sino()
returns integer language sql security definer
set search_path = public, extensions
as $$ select public.premiado_lembrar_sino_em(now()) $$;

-- Pegar o número deixa os lembretes da pessoa como lidos: o de hoje e, antes das 9h, o que sobrou de outro dia. Um erro nisso não tira o número de ninguém.
create or replace function public.premiado_capturar()
returns table(resultado text, numero text) language plpgsql security definer
set search_path = public, extensions
as $$
begin
  select c.resultado, c.numero into resultado, numero from public.premiado_capturar_em(public.usuario_id(), now()) c;
  if resultado in ('pegou', 'ja_pegou') then
    begin
      update public.notificacoes a set lida_em = now()
       where a.usuario_id = public.usuario_id() and a.lida_em is null and a.tipo = 'premiado_lembrete';
    exception when others then raise warning 'Mercado Premiado: lembrete não marcado como lido: % (%)', sqlerrm, sqlstate;
    end;
  end if;
  return next;
end $$;

-- ---------------------------------------------------------------------
-- 4. Celular: aparelhos da vez e resultado do envio
-- ---------------------------------------------------------------------
-- Duas rotinas juntas não pegam o mesmo aparelho: uma pula o que a outra segurou, e o dia já fica marcado.
create function public.premiado_lembretes_pegar_em(p_quando timestamptz, p_limite integer)
returns table(id uuid, endpoint text) language plpgsql security definer
set search_path = public, extensions
as $$
declare v_dia date := (p_quando at time zone 'America/Fortaleza')::date;
begin
  return query
  with vez as materialized (
    select a.id from public.premiado_aparelhos a
     where a.ultimo_envio is distinct from v_dia
       and a.usuario_id in (select q.usuario_id from public.premiado_quem_lembrar(p_quando) q)
     order by a.ultimo_envio nulls first, a.criado_em
     limit greatest(coalesce(p_limite, 0), 0) for update of a skip locked)
  update public.premiado_aparelhos a set ultimo_envio = v_dia from vez where a.id = vez.id returning a.id, a.endpoint;
end $$;

create function public.premiado_lembretes_pegar(p_limite integer default 200)
returns table(id uuid, endpoint text) language sql security definer
set search_path = public, extensions
as $$ select * from public.premiado_lembretes_pegar_em(now(), p_limite) $$;

-- p_apagar: o serviço disse que o endereço não existe mais (404 e 410). A falha só conta contra o aparelho se outro
-- envio do mesmo lote deu certo: o lote inteiro falhando é problema da chave ou do serviço. O site faz a mesma conta por
-- serviço e só manda em p_falha o que é do aparelho. Cinco seguidas apagam.
create function public.premiado_lembretes_resultado(p_ok uuid[], p_apagar uuid[], p_falha uuid[])
returns void language plpgsql security definer
set search_path = public, extensions
as $$
begin
  delete from public.premiado_aparelhos a where a.id = any(p_apagar);
  if coalesce(cardinality(p_ok), 0) = 0 then return; end if;
  update public.premiado_aparelhos a set falhas = 0 where a.id = any(p_ok) and a.falhas > 0;
  delete from public.premiado_aparelhos a where a.id = any(p_falha) and a.falhas >= 4;
  update public.premiado_aparelhos a set falhas = a.falhas + 1 where a.id = any(p_falha);
end $$;

-- ---------------------------------------------------------------------
-- 5. Rotina
-- ---------------------------------------------------------------------
-- Faz o sino e, só se houver aparelho para avisar agora, chama o site. Um erro num não impede o outro: o painel mostra.
create function public.premiado_lembrete_disparar_em(p_quando timestamptz)
returns bigint language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_local  timestamp := p_quando at time zone 'America/Fortaleza';
  v_erro   boolean := false;
  segredo  text;
  endereco text;
  pedido   bigint;
begin
  if v_local::time < time '09:00' or v_local::time >= time '11:00' then return null; end if;
  begin
    perform public.premiado_lembrar_sino_em(p_quando);
  exception when others then
    v_erro := true;
    raise warning 'Mercado Premiado: sino do lembrete com erro: % (%)', sqlerrm, sqlstate;
  end;
  begin
    if exists (select 1 from public.premiado_aparelhos a where a.ultimo_envio is distinct from v_local::date
                and a.usuario_id in (select q.usuario_id from public.premiado_quem_lembrar(p_quando) q)) then
      -- Mesmo segredo e mesma conferência de endereço de premiado_disparar (20270102050000).
      select decrypted_secret into segredo from vault.decrypted_secrets where name = 'olaki_moderacao_ia_token';
      select decrypted_secret into endereco from vault.decrypted_secrets where name = 'olaki_loja_ia_endpoint';
      if length(segredo) >= 32 and endereco ~ '^https://[A-Za-z0-9.-]+/api/interno/loja-ia$' then
        select net.http_post(
          url := regexp_replace(endereco, '/loja-ia$', '/premiado/lembrete'),
          headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || segredo),
          body := '{}'::jsonb, timeout_milliseconds := 60000) into pedido;
      end if;
    end if;
  exception when others then
    v_erro := true;
    pedido := null;
    raise warning 'Mercado Premiado: chamada do lembrete com erro: % (%)', sqlerrm, sqlstate;
  end;
  if v_erro then perform public.registrar_falha('rotina_respondeu_erro'); end if;
  return pedido;
end $$;

create function public.premiado_lembrete_disparar()
returns bigint language sql security definer
set search_path = public, extensions
as $$ select public.premiado_lembrete_disparar_em(now()) $$;

revoke all on function public.premiado_endereco_aceito(text), public.premiado_salvar_aparelho(text), public.premiado_tirar_aparelho(text),
  public.premiado_aparelho_ligado(text), public.premiado_quem_lembrar(timestamptz), public.premiado_lembrar_sino_em(timestamptz),
  public.premiado_lembrar_sino(), public.premiado_lembretes_pegar_em(timestamptz, integer), public.premiado_lembretes_pegar(integer),
  public.premiado_lembretes_resultado(uuid[], uuid[], uuid[]), public.premiado_lembrete_disparar_em(timestamptz),
  public.premiado_lembrete_disparar() from public, anon, authenticated;
grant execute on function public.premiado_salvar_aparelho(text), public.premiado_tirar_aparelho(text), public.premiado_aparelho_ligado(text) to authenticated;
grant execute on function public.premiado_lembrar_sino(), public.premiado_lembretes_pegar(integer),
  public.premiado_lembretes_resultado(uuid[], uuid[], uuid[]), public.premiado_lembrete_disparar() to service_role;

-- A cada 5 minutos, das 12h00 às 13h55 em UTC (9h00 às 10h55 em Fortaleza). Todo dia, e não só nos de pegar número: os
-- dias mudam no painel, e o vigia das rotinas (falhas_checar_saude) estranha uma rotina "olaki-" que fica dias parada.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    if coalesce(current_setting('cron.timezone', true), 'GMT') not in ('GMT', 'UTC', 'Etc/UTC') then
      raise exception 'Conferir fuso do pg_cron antes de instalar o lembrete (agenda esperada UTC).';
    end if;
    perform cron.schedule('olaki-premiado-lembrete', '*/5 12-13 * * *', 'select public.premiado_lembrete_disparar()');
  else
    raise notice 'pg_cron ausente: lembrete definido, agendamento pendente.';
  end if;
end $$;
