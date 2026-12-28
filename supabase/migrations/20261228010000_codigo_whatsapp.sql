-- Códigos de WhatsApp (Etapa 2, S3 e N2):
-- 1. Número que já é de outra conta (ou de uma loja de outra conta) não recebe código. A resposta é neutra ("em_uso"):
--    não diz de quem é. Quem já é dono do número continua podendo pedir código para ele.
-- 2. Tetos diários de códigos por número e por conta, lidos do painel (configuracoes). Valor 0 = sem teto,
--    como hoje. Nascem em 0 e fora do site. O dia é o de Fortaleza. Pedido que falhou no envio não conta.
-- 3. admin_criar_regiao aceita o DDD da região e o da cidade-sede (parâmetro novo, opcional).
-- Não muda confirmar_codigo_whatsapp: ela continua recusando número de outra conta (whatsapp_vinculos).
-- Pode rodar de novo: semente com "on conflict do nothing", funções com "create or replace" e grants refeitos.

-- ---------------------------------------------------------------------
-- 1. Tetos no painel (desligados por padrão: 0 = sem teto)
-- ---------------------------------------------------------------------
insert into public.configuracoes (chave, valor, grupo, publico, descricao) values
  ('whatsapp.codigos_por_numero_dia', '0'::jsonb, 'whatsapp', false,
   'Quantos códigos de confirmação um mesmo número pode receber por dia. Zero = sem limite.'),
  ('whatsapp.codigos_por_conta_dia', '0'::jsonb, 'whatsapp', false,
   'Quantos códigos de confirmação uma conta pode pedir por dia. Zero = sem limite.')
on conflict do nothing;

-- ---------------------------------------------------------------------
-- 2. Reserva do código (definição atual de 20261110191153, com as checagens novas)
-- ---------------------------------------------------------------------
create or replace function public.reservar_codigo_whatsapp(p_usuario text, p_id uuid, p_numero text, p_resumo text)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_dia timestamptz := date_trunc('day', clock_timestamp() at time zone 'America/Fortaleza') at time zone 'America/Fortaleza';
  v_teto_numero text := coalesce(public.config('whatsapp.codigos_por_numero_dia', null, '0'::jsonb) #>> '{}', '0');
  v_teto_conta text := coalesce(public.config('whatsapp.codigos_por_conta_dia', null, '0'::jsonb) #>> '{}', '0');
begin
  -- Serializa a reserva, inclusive quando contas diferentes usam o mesmo número.
  perform pg_advisory_xact_lock(771192004);
  if p_numero !~ '^55[1-9][0-9]9[0-9]{8}$' or p_resumo !~ '^[a-f0-9]{64}$' or p_id is null then return 'invalido'; end if;
  perform 1 from perfis where id = p_usuario for update;
  if not found then return 'conta'; end if;
  -- Retenção máxima operacional: a limpeza ocorre no próximo envio solicitado.
  delete from whatsapp_desafios where criado_em < clock_timestamp() - interval '2 days';
  -- Número que já é de outra conta (perfil ou loja) não recebe código.
  if exists(select 1 from whatsapp_vinculos where numero = p_numero and dono_id <> p_usuario) then return 'em_uso'; end if;
  if exists(select 1 from whatsapp_desafios where (usuario_id = p_usuario or numero = p_numero)
    and criado_em > clock_timestamp() - interval '60 seconds') then return 'aguarde'; end if;
  -- Tetos do dia. Pedido cujo envio falhou (envio = 'falha') não gasta o teto.
  if v_teto_numero ~ '^[1-9][0-9]{0,3}$' and (select count(*) from whatsapp_desafios
      where numero = p_numero and criado_em >= v_dia and envio <> 'falha') >= v_teto_numero::int then
    return 'teto_numero';
  end if;
  if v_teto_conta ~ '^[1-9][0-9]{0,3}$' and (select count(*) from whatsapp_desafios
      where usuario_id = p_usuario and criado_em >= v_dia and envio <> 'falha') >= v_teto_conta::int then
    return 'teto_conta';
  end if;
  update whatsapp_desafios set cancelado = true where usuario_id = p_usuario and consumido_em is null and not cancelado;
  insert into whatsapp_desafios(id,usuario_id,numero,resumo) values(p_id,p_usuario,p_numero,p_resumo);
  return 'reservado';
end $$;

revoke all on function public.reservar_codigo_whatsapp(text,uuid,text,text) from public, anon, authenticated;
grant execute on function public.reservar_codigo_whatsapp(text,uuid,text,text) to service_role;

-- ---------------------------------------------------------------------
-- 3. Região e cidade-sede com DDD (recriada com o parâmetro novo; a de 4 parâmetros sai)
-- ---------------------------------------------------------------------
drop function if exists public.admin_criar_regiao(text, text, text, text);

create or replace function public.admin_criar_regiao(p_nome text, p_slug text, p_sede text, p_uf text, p_ddd text default null)
returns uuid language plpgsql security definer
set search_path = public, extensions
as $$
declare
  v_slug text := lower(btrim(coalesce(p_slug, '')));
  v_sede text := regexp_replace(btrim(coalesce(p_sede, '')), '\s+', ' ', 'g');
  v_ddd  text := nullif(btrim(coalesce(p_ddd, '')), '');
  v_id   uuid;
begin
  if not public.e_admin() then
    raise exception 'Só a equipe do OLAKI pode criar regiões.' using errcode = '42501';
  end if;
  if v_slug !~ '^[a-z0-9-]{2,60}$' then
    raise exception using errcode = '23514', detail = 'campo:nome',
      message = 'O nome da região precisa ter letras ou números (de 2 a 60 no endereço interno).';
  end if;
  if exists (select 1 from public.microrregioes m where m.slug = v_slug) then
    raise exception using errcode = '23505', detail = 'campo:nome',
      message = format('Já existe uma região com o endereço "%s". Mude um pouco o nome.', v_slug);
  end if;
  if char_length(v_sede) < 2 then
    raise exception using errcode = '23514', detail = 'campo:sede', message = 'Escreva a cidade-sede da região.';
  end if;
  if v_ddd is not null and v_ddd !~ '^(1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1345]|6[1-9]|7[13-579]|8[1-9]|9[1-9])$' then
    raise exception using errcode = '23514', detail = 'campo:ddd', message = 'DDD inválido. Use dois números, como 89.';
  end if;
  insert into public.microrregioes (slug, nome, cidade_sede, ddd) values (v_slug, p_nome, null, v_ddd) returning id into v_id;
  insert into public.cidades (microrregiao_id, nome, uf, ddd) values (v_id, v_sede, p_uf, v_ddd);
  update public.microrregioes set cidade_sede = v_sede where id = v_id;
  return v_id;
end $$;

revoke all on function public.admin_criar_regiao(text, text, text, text, text) from public, anon;
grant execute on function public.admin_criar_regiao(text, text, text, text, text) to authenticated;
