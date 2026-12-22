-- Preserva a agenda e os privilégios da função interna já instalada.
do $$ begin
  if to_regprocedure('public.whatsapp_fila_disparar()') is null then
    raise exception 'Falta a rotina de envio de WhatsApp.';
  end if;
end $$;

-- O cron roda a cada minuto. Consulte apenas os envios em curso.
create index if not exists whatsapp_fila_enviando_idx
  on public.whatsapp_fila (enviar_apos) where estado = 'enviando';

create or replace function public.whatsapp_fila_disparar()
returns bigint language plpgsql security definer
set search_path = public, extensions
as $$
declare segredo text; endereco text; pedido bigint;
begin
  -- O servidor pode ter enviado a mensagem antes de perder a conexão.
  -- A mesma janela do consumidor vale mesmo quando não chega outro aviso.
  update public.whatsapp_fila f set estado = 'incerta', erro = 'travada'
   where f.estado = 'enviando' and f.enviar_apos < now() - interval '10 minutes';

  if not exists (select 1 from public.whatsapp_fila f where f.estado = 'pendente' and f.enviar_apos <= now()) then
    return null;
  end if;
  select decrypted_secret into segredo from vault.decrypted_secrets where name = 'olaki_moderacao_ia_token';
  if segredo is null or length(segredo) < 32 then return null; end if;
  select decrypted_secret into endereco from vault.decrypted_secrets where name = 'olaki_loja_ia_endpoint';
  if endereco is null or endereco !~ '^https://[A-Za-z0-9.-]+/api/interno/loja-ia$' then return null; end if;
  endereco := regexp_replace(endereco, '/loja-ia$', '/whatsapp-fila');
  select net.http_post(url := endereco,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || segredo),
    body := '{}'::jsonb, timeout_milliseconds := 60000) into pedido;
  return pedido;
end $$;
