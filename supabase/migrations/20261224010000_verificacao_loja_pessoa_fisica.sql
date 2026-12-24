-- Loja verificada como pessoa física: a loja sem CNPJ confirma WhatsApp, e-mail, nome completo, nascimento e documento com foto.
-- Usa a mesma tabela, a mesma fila da equipe e a mesma decisão única do caminho com CNPJ. Diferenças:
--   * o pedido vai direto para a equipe: o documento nunca passa pela IA (a CHECK abaixo não deixa);
--   * a equipe tem no máximo 7 dias; depois disso o documento, o nome e o nascimento são apagados sozinhos;
--   * ao decidir, sobra só o resultado (quem decidiu, quando e o motivo).

-- ---------------------------------------------------------------------
-- 1. Tabela
-- ---------------------------------------------------------------------
alter table public.verificacoes_loja
  add column titular text not null default 'cnpj' constraint verificacoes_loja_titular_check check (titular in ('cnpj', 'pf')),
  add column nome_completo text,
  add column nascimento date,
  alter column cnpj drop not null,
  add constraint verificacoes_loja_titular_dados_check check (
    (titular = 'cnpj' and cnpj is not null and nome_completo is null and nascimento is null)
    or (titular = 'pf' and cnpj is null
        and status in ('equipe', 'aprovada', 'correcao', 'recusada', 'obsoleta')
        and (nome_completo is not null) = (status = 'equipe')
        and (nascimento is not null) = (status = 'equipe'))
  );
comment on column public.verificacoes_loja.comprovante is 'Empresa: comprovante de endereço. Pessoa física: frente do documento com foto.';
comment on column public.verificacoes_loja.fachada is 'Empresa: foto da fachada. Pessoa física: verso do documento.';

-- Nome e nascimento saem junto com os arquivos em QUALQUER saída da fila (decisão, revisão manual antiga, prazo).
create function public.verificacao_loja_apagar_dados_pf()
returns trigger language plpgsql
set search_path = public
as $$
begin
  if new.status <> 'equipe' then
    new.nome_completo := null;
    new.nascimento := null;
  end if;
  return new;
end $$;
create trigger a_verificacao_loja_apagar_dados_pf before update on public.verificacoes_loja
  for each row when (new.titular = 'pf') execute function public.verificacao_loja_apagar_dados_pf();

-- ---------------------------------------------------------------------
-- 2. Motivos novos
-- ---------------------------------------------------------------------
alter table public.vitrines_lojas drop constraint vitrines_lojas_verificacao_motivo_check;
alter table public.vitrines_lojas add constraint vitrines_lojas_verificacao_motivo_check
  check (verificacao_motivo in ('dados_inconsistentes', 'link_invalido', 'contato_nao_confirmado', 'titularidade', 'outro',
                                'arquivo_ilegivel', 'comprovante_invalido', 'cnpj_inativo', 'cnpj_nao_encontrado', 'dados_mudaram',
                                'documento_invalido', 'dados_nao_batem', 'prazo_esgotado'));

create or replace function public.verificacao_frase_motivo_loja(p_motivo text)
returns text language sql immutable
set search_path = public, extensions
as $$
  select case p_motivo
    when 'arquivo_ilegivel' then 'Não conseguimos ler o arquivo. Envie de novo, mais nítido.'
    when 'comprovante_invalido' then 'O comprovante enviado não serve. Envie o comprovante de inscrição do CNPJ.'
    when 'cnpj_inativo' then 'O CNPJ não está ativo na Receita.'
    when 'cnpj_nao_encontrado' then 'Não achamos esse CNPJ na Receita. Confira o número.'
    when 'dados_mudaram' then 'Os dados da loja mudaram. Envie o pedido de novo.'
    when 'dados_inconsistentes' then 'Os dados da loja não batem.'
    when 'link_invalido' then 'Um link da loja não abre.'
    when 'contato_nao_confirmado' then 'Não conseguimos confirmar o contato da loja.'
    when 'titularidade' then 'Não conseguimos confirmar que a loja é sua.'
    when 'documento_invalido' then 'O documento enviado não serve. Envie RG, CNH ou outro documento oficial com foto.'
    when 'dados_nao_batem' then 'O nome ou o nascimento não é igual ao do documento. Confira e envie de novo.'
    when 'prazo_esgotado' then 'A conferência passou do prazo e apagamos seus documentos. Envie de novo.'
    else 'Abra a página de verificação para ver o que fazer.'
  end
$$;

create or replace function public.verificacao_frase_motivos_equipe(p_motivos text[])
returns text language sql immutable
set search_path = public, extensions
as $$
  select coalesce(nullif(string_agg(case m
    when 'ia_duvida' then 'a IA ficou em dúvida'
    when 'ia_falhou' then 'a IA não conseguiu analisar'
    when 'ia_desligada' then 'conferência automática desligada'
    when 'ia_sem_orcamento' then 'sem orçamento da IA'
    when 'nome_diferente' then 'nome diferente'
    when 'endereco_diferente' then 'endereço diferente'
    when 'cnpj_duplicado' then 'CNPJ em outra loja'
    when 'cidade_fora_da_regiao' then 'cidade fora da região'
    when 'receita_fora_do_ar' then 'Receita fora do ar'
    when 'fachada_estranha' then 'fachada estranha'
    when 'terceira_recusa' then 'terceira recusa em 24 horas'
    when 'pessoa_fisica' then 'loja de pessoa física'
    else 'conferir o pedido' end, ', ' order by ord), ''), 'conferir o pedido')
  from unnest(coalesce(p_motivos, '{}')) with ordinality as t(m, ord)
$$;

-- ---------------------------------------------------------------------
-- 3. Envio (só o servidor chama; o e-mail confirmado vem do Clerk, conferido na rota)
-- ---------------------------------------------------------------------
create function public.enviar_verificacao_loja_pf(p_usuario text, p_nome text, p_nascimento date, p_frente text, p_verso text,
                                                  p_email_confirmado boolean)
returns text language plpgsql security definer
set search_path = public, extensions
as $$
declare
  perfil public.perfis;
  loja public.vitrines_lojas;
  nome text := btrim(regexp_replace(coalesce(p_nome, ''), '\s+', ' ', 'g'));
  hoje date := (now() at time zone 'America/Fortaleza')::date;
  frente bytea;
  verso bytea;
  tipo_frente text;
  tipo_verso text;
  horas numeric;
  pedido uuid;
begin
  -- Mesma ordem de trava do envio com CNPJ: perfil, depois loja.
  select p.* into perfil from public.perfis p where p.id = p_usuario for update;
  if not found then return 'conta'; end if;
  select v.* into loja from public.vitrines_lojas v where v.dono_id = p_usuario and v.tipo = 'loja' limit 1 for update;
  if not found or loja.status <> 'ativa'
     or exists (select 1 from public.contas_revogadas r where r.usuario_id = p_usuario) then
    return 'conta';
  end if;
  if perfil.whatsapp is null or perfil.whatsapp_verificado_em is null then return 'whatsapp'; end if;
  if p_email_confirmado is not true then return 'email'; end if;
  if loja.selo_loja_verificada then return 'verificada'; end if;
  -- Loja que já provou um CNPJ segue por ele: CNPJ baixado não vira selo por outro caminho.
  if loja.cnpj is not null then return 'tem_cnpj'; end if;
  if exists (select 1 from public.verificacoes_loja v
              where v.vitrine_id = loja.id and v.status in ('enviada', 'analisando', 'equipe')) then
    return 'pendente';
  end if;
  if (select count(*) from public.verificacoes_loja v
       where v.vitrine_id = loja.id and v.criado_em >= now() - interval '24 hours') >= 3 then
    return 'limite';
  end if;

  -- Nome e sobrenome, só com o que aparece em nome de gente.
  if length(nome) not between 5 and 120 or nome !~ '^[^ ]{2,}( [^ ]+)+$' or nome ~ '[0-9<>@/\\{}_=*#$%&;:"]' then return 'nome'; end if;
  if p_nascimento is null or p_nascimento < date '1900-01-01' or p_nascimento > hoje then return 'nascimento'; end if;
  if p_nascimento > (hoje - interval '18 years')::date then return 'idade'; end if;

  if p_frente is null or length(p_frente) > 2796204 or (p_verso is not null and length(p_verso) > 2796204) then return 'invalido'; end if;
  begin
    frente := decode(p_frente, 'base64');
    if p_verso is not null then verso := decode(p_verso, 'base64'); end if;
  exception when invalid_parameter_value or invalid_text_representation then
    return 'invalido';
  end;
  tipo_frente := public.mime_documento_pf(frente);
  tipo_verso := case when verso is not null then public.mime_documento_pf(verso) end;
  if tipo_frente is null or octet_length(frente) not between 1 and 2097152
     or (verso is not null and (tipo_verso is null or octet_length(verso) > 2097152 or verso = frente)) then
    return 'invalido';
  end if;

  horas := coalesce(public.numero_ou_nulo(public.config('verificacao.prazo_equipe_horas', null, '24'::jsonb)), 24);
  if horas < 1 or horas > 144 then horas := 24; end if;  -- sempre antes dos 7 dias em que o documento é apagado

  perform public.verificacao_loja_definir(loja.id, 'pendente', null, 'verificacao_enviada', p_usuario, jsonb_build_object('titular', 'pf'));
  select v.* into loja from public.vitrines_lojas v where v.id = loja.id;

  insert into public.verificacoes_loja(vitrine_id, perfil_id, titular, nome_completo, nascimento, identidade, revisao_loja, status,
                                       comprovante, tipo_comprovante, fachada, tipo_fachada, motivos_equipe, encaminhada_em, prazo_em)
  values (loja.id, p_usuario, 'pf', nome, p_nascimento,
          md5(concat_ws('|', coalesce(loja.cidade, ''), coalesce(loja.bairro, ''), coalesce(loja.endereco, ''),
                         coalesce(loja.whatsapp, ''), coalesce(loja.microrregiao_id::text, ''), 'pf')),
          loja.verificacao_revisao, 'equipe', frente, tipo_frente, verso, tipo_verso, '{pessoa_fisica}', now(),
          now() + make_interval(hours => horas::int))
  returning id into pedido;

  -- O gatilho de avisos só vê mudança de status; este pedido já nasce com a equipe. Aviso nunca derruba o envio.
  begin
    perform public.verificacao_avisar_equipe('verificacao_equipe_chamada',
      jsonb_build_object('loja', loja.nome, 'cidade', coalesce(loja.cidade, ''),
                         'motivo', public.verificacao_frase_motivos_equipe('{pessoa_fisica}')),
      'verificacao_equipe_chamada:' || pedido);
  exception when others then
    raise warning 'Aviso da verificação não saiu: %', sqlerrm;
  end;
  return 'enviada';
end $$;

-- ---------------------------------------------------------------------
-- 4. Situação da loja: também diz o caminho do último pedido e se já há CNPJ (o número não sai daqui)
-- ---------------------------------------------------------------------
drop function public.minha_verificacao_loja_envio();
create function public.minha_verificacao_loja_envio()
returns table (status text, motivo text, criado_em timestamptz, decidido_em timestamptz, prazo_em timestamptz,
               envios_hoje integer, verificada boolean, whatsapp_ok boolean, titular text, tem_cnpj boolean)
language sql stable security definer
set search_path = public, extensions
as $$
  select case
           when v.selo_loja_verificada then 'aprovada'
           when u.status in ('enviada', 'analisando') then 'conferindo'
           when u.status = 'equipe' then 'equipe'
           when v.verificacao_estado in ('correcao', 'recusada') then v.verificacao_estado
           when u.status = 'obsoleta' then 'obsoleta'
           else 'nao_enviada'
         end,
         case when not v.selo_loja_verificada and coalesce(u.status, '-') not in ('enviada', 'analisando', 'equipe')
                   and v.verificacao_estado in ('correcao', 'recusada') then v.verificacao_motivo end,
         u.criado_em, u.decidido_em, u.prazo_em,
         (select count(*)::integer from public.verificacoes_loja h
           where h.vitrine_id = v.id and h.criado_em >= now() - interval '24 hours'),
         v.selo_loja_verificada,
         public.whatsapp_confirmado(v.dono_id),
         u.titular, v.cnpj is not null
    from public.vitrines_lojas v
    left join lateral (
      select r.status, r.criado_em, r.decidido_em, r.prazo_em, r.titular from public.verificacoes_loja r
       where r.vitrine_id = v.id order by r.criado_em desc, r.id desc limit 1
    ) u on true
   where v.dono_id = public.usuario_id() and v.tipo = 'loja'
$$;

-- ---------------------------------------------------------------------
-- 5. Fila da equipe
-- ---------------------------------------------------------------------
drop function public.admin_fila_verificacao_loja();
create function public.admin_fila_verificacao_loja()
returns table (id uuid, vitrine_id uuid, loja_nome text, cidade text, cnpj text, status text, motivos_equipe text[], parecer jsonb,
               criado_em timestamptz, prazo_em timestamptz, atrasada boolean, amostra boolean, tem_fachada boolean,
               titular text, nome_completo text, nascimento date, whatsapp_da_loja_confirmado boolean)
language plpgsql stable security definer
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
         v.titular, v.nome_completo, v.nascimento,
         coalesce(p.whatsapp_verificado_em is not null and coalesce(l.whatsapp, p.whatsapp) = p.whatsapp, false)
    from public.verificacoes_loja v
    join public.vitrines_lojas l on l.id = v.vitrine_id
    left join public.perfis p on p.id = l.dono_id
   where v.status in ('equipe', 'revisao_amostra')
   order by v.criado_em, v.id
   limit 50;
end $$;

-- ---------------------------------------------------------------------
-- 6. Decisão da equipe. Corpo de 20261118060000_verificacao_loja_reconferir.sql + o caminho da pessoa física:
--    motivos próprios e aprovação sem gravar CNPJ.
-- ---------------------------------------------------------------------
create or replace function public.admin_decidir_verificacao_loja(p_id uuid, p_decisao text, p_motivo text, p_conferido boolean)
returns void language plpgsql security definer
set search_path = public, extensions
as $$
declare
  vid uuid;
  l public.vitrines_lojas;
  v public.verificacoes_loja;
  ator text;
  v_motivo text := nullif(btrim(p_motivo), '');
  mudou constant text := 'Os dados ou a decisão mudaram. Atualize a página e confira novamente.';
  ident text;
  estado text;
  acao text;
  atual boolean;
begin
  if not public.tem_papel('suporte') then
    raise exception 'Só a equipe autorizada pode decidir o pedido.' using errcode = '42501';
  end if;
  if p_decisao is null or p_decisao not in ('aprovar', 'correcao', 'recusar', 'confirmar', 'tirar_selo') then
    raise exception 'Escolha uma decisão válida.' using errcode = '22023';
  end if;
  ator := public.usuario_id();

  -- Mesma ordem de trava do envio e da IA: loja primeiro, pedido depois.
  select x.vitrine_id into vid from public.verificacoes_loja x where x.id = p_id;
  if vid is null then raise exception '%', mudou using errcode = 'P0001'; end if;
  select * into l from public.vitrines_lojas x where x.id = vid and x.tipo = 'loja' for update;
  if not found then raise exception 'Loja não encontrada.' using errcode = '22023'; end if;
  select * into v from public.verificacoes_loja x where x.id = p_id for update;

  -- Outro da equipe (ou a rotina) pode ter decidido antes: o pedido precisa estar no status que esta decisão espera.
  if v.status is distinct from (case when p_decisao in ('aprovar', 'correcao', 'recusar') then 'equipe' else 'revisao_amostra' end) then
    raise exception '%', mudou using errcode = 'P0001';
  end if;

  if p_decisao in ('correcao', 'recusar', 'tirar_selo')
     and (v_motivo is null or v_motivo not in ('dados_inconsistentes', 'link_invalido', 'contato_nao_confirmado', 'titularidade', 'outro',
                                               'arquivo_ilegivel', 'dados_mudaram')
          and not (v.titular = 'cnpj' and v_motivo in ('comprovante_invalido', 'cnpj_inativo', 'cnpj_nao_encontrado'))
          and not (v.titular = 'pf' and v_motivo in ('documento_invalido', 'dados_nao_batem'))) then
    raise exception 'Escolha o motivo da decisão.' using errcode = '23514';
  end if;

  if p_decisao = 'aprovar' then
    if p_conferido is not true then
      raise exception '%', case when v.titular = 'pf' then 'Confirme que você conferiu o documento antes de aprovar.'
                                else 'Confirme que você conferiu o comprovante antes de aprovar.' end using errcode = '23514';
    end if;
    -- O cadastro precisa ser o mesmo que foi enviado (aprovar dados que mudaram seria aprovar outra coisa).
    ident := md5(concat_ws('|', coalesce(l.cidade, ''), coalesce(l.bairro, ''), coalesce(l.endereco, ''),
                           coalesce(l.whatsapp, ''), coalesce(l.microrregiao_id::text, ''),
                           case when v.titular = 'pf' then 'pf' else v.cnpj end));
    if ident is distinct from v.identidade or l.verificacao_revisao is distinct from v.revisao_loja or l.status <> 'ativa'
       or (v.titular = 'pf' and (l.cnpj is not null or l.dono_id is distinct from v.perfil_id)) then
      raise exception '%', mudou using errcode = 'P0001';
    end if;
    if not public.whatsapp_confirmado(l.dono_id) then
      raise exception 'A conta da loja precisa confirmar o WhatsApp antes da aprovação.' using errcode = '23514';
    end if;
    if v.titular = 'cnpj' then
      -- Grava o CNPJ ANTES da decisão (gravar reabre a verificação; a decisão abaixo fecha de novo), sem repetir o de outra loja.
      perform pg_advisory_xact_lock(hashtext('verificacao_cnpj:' || v.cnpj));
      if exists (select 1 from public.vitrines_lojas o where o.id <> l.id and o.cnpj = v.cnpj) then
        raise exception 'Este CNPJ já está em outra loja. Peça a correção ou recuse.' using errcode = '23514';
      end if;
      begin
        update public.vitrines_lojas set cnpj = v.cnpj where id = l.id and cnpj is distinct from v.cnpj;
      exception when unique_violation then
        raise exception 'Este CNPJ já está em outra loja. Peça a correção ou recuse.' using errcode = '23514';
      end;
    end if;
    perform public.verificacao_loja_definir(l.id, 'aprovada', null, 'verificacao_aprovada', ator,
      jsonb_build_object('pedido', v.id, 'origem', 'equipe', 'titular', v.titular));
    if v.titular = 'cnpj' then
      update public.vitrines_lojas set cnpj_conferido_em = now() where id = l.id;
    end if;
    update public.verificacoes_loja
       set status = 'aprovada', motivo = null, decidido_em = now(), decidido_por = ator, reserva = null,
           comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
     where id = v.id;

  elsif p_decisao in ('correcao', 'recusar') then
    -- Cadastro que mudou não impede pedir correção nem recusar: senão o pedido ficaria preso na fila.
    estado := case when p_decisao = 'correcao' then 'correcao' else 'recusada' end;
    acao := case when p_decisao = 'correcao' then 'verificacao_correcao' else 'verificacao_recusada' end;
    update public.verificacoes_loja
       set status = estado, motivo = v_motivo, decidido_em = now(), decidido_por = ator, reserva = null,
           comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
     where id = v.id;
    perform public.verificacao_loja_definir(l.id, estado, v_motivo, acao, ator, jsonb_build_object('pedido', v.id, 'origem', 'equipe'));

  elsif p_decisao = 'confirmar' then
    -- A aprovação da IA só se confirma enquanto o selo ainda vale.
    atual := l.selo_loja_verificada and l.verificacao_estado = 'aprovada';
    if not atual then raise exception '%', mudou using errcode = 'P0001'; end if;
    perform public.verificacao_loja_definir(l.id, 'aprovada', null, 'verificacao_revisada', ator,
      jsonb_build_object('pedido', v.id, 'origem', 'amostra'));
    update public.verificacoes_loja
       set status = 'aprovada', decidido_em = now(), decidido_por = ator, reserva = null,
           parecer = parecer || jsonb_build_array(jsonb_build_object('item', 'revisao_humana', 'ok', true)),
           comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
     where id = v.id;

  else  -- tirar_selo
    atual := l.selo_loja_verificada and l.verificacao_estado = 'aprovada';
    if not atual then raise exception '%', mudou using errcode = 'P0001'; end if;
    -- O pedido muda de status aqui: o gatilho do WhatsApp/sino já avisa a loja ("falta algo"). A equipe ganha só o aviso da lista.
    update public.verificacoes_loja
       set status = 'correcao', motivo = v_motivo, decidido_em = now(), decidido_por = ator, reserva = null,
           parecer = parecer || jsonb_build_array(jsonb_build_object('item', 'revisao_humana', 'ok', false, 'nota', 'selo removido')),
           comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
     where id = v.id;
    perform public.verificacao_loja_definir(l.id, 'correcao', v_motivo, 'verificacao_selo_removido', ator,
      jsonb_build_object('pedido', v.id, 'origem', 'amostra'));
    insert into public.verificacao_loja_avisos (vitrine_id, tipo, detalhe)
    values (l.id, 'amostra_erro', jsonb_build_object('pedido', v.id, 'motivo', v_motivo))
    on conflict (vitrine_id, tipo) where resolvido_em is null do nothing;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 7. Prazo do documento: no máximo 7 dias. Roda de hora em hora e fecha 1 hora antes, para o prazo prometido valer.
-- ---------------------------------------------------------------------
create function public.verificacao_loja_expirar_pf()
returns integer language plpgsql security definer
set search_path = public, extensions
as $$
declare
  r record;
  l public.vitrines_lojas;
  v public.verificacoes_loja;
  espera boolean;
  n integer := 0;
begin
  if coalesce(auth.role(), '') <> 'service_role' and session_user not in ('postgres', 'supabase_admin') then
    raise exception 'Acesso restrito.' using errcode = '42501';
  end if;
  for r in
    select x.id, x.vitrine_id from public.verificacoes_loja x
     where x.titular = 'pf' and x.status = 'equipe' and x.criado_em < now() - interval '6 days 23 hours'
     order by x.criado_em
  loop
    begin
      -- Loja primeiro, pedido depois, como na decisão da equipe.
      select * into l from public.vitrines_lojas x where x.id = r.vitrine_id for update;
      select * into v from public.verificacoes_loja x where x.id = r.id and x.status = 'equipe' for update;
      if not found then continue; end if;
      -- Só pede novo envio à loja que ainda espera esta conferência.
      espera := l.status = 'ativa' and l.tipo = 'loja' and not l.selo_loja_verificada and l.verificacao_estado = 'pendente';
      update public.verificacoes_loja
         set status = case when espera then 'correcao' else 'obsoleta' end, motivo = 'prazo_esgotado', decidido_em = now(), reserva = null,
             comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
       where id = v.id;
      if espera then
        perform public.verificacao_loja_definir(l.id, 'correcao', 'prazo_esgotado', 'verificacao_correcao', null,
          jsonb_build_object('pedido', v.id, 'origem', 'prazo'));
      end if;
      n := n + 1;
    exception when others then
      -- Um pedido com problema não pode segurar o documento dos outros.
      raise warning 'Documento vencido não foi apagado (pedido %): %', r.id, sqlerrm;
    end;
  end loop;
  return n;
end $$;

-- ---------------------------------------------------------------------
-- 8. Conta excluída com pagamentos guardados: o perfil é só anonimizado, então a cascata não apaga os pedidos
-- ---------------------------------------------------------------------
create function public.verificacao_loja_apagar_conta(p_usuario text)
returns void language sql security definer
set search_path = public
as $$
  delete from public.verificacoes_loja where perfil_id = p_usuario
$$;

-- ---------------------------------------------------------------------
-- 9. Revisão manual antiga (painel "Revisar dados da loja"). Corpo de 20261118070000 + a trava do documento:
--    este atalho não dá o selo a loja sem CNPJ. Pedir correção e recusar continuam valendo.
-- ---------------------------------------------------------------------
-- A regra, num lugar só (a decisão abaixo e o painel usam a mesma). Loja sem CNPJ guardado só ganha o selo pela fila, com o
-- documento ou o comprovante do CNPJ, mesmo que nunca tenha pedido. Loja com CNPJ guardado segue na revisão manual, desde
-- que não haja documento de pessoa física esperando. Quem já tem o selo não perde.
create function public.verificacao_loja_so_pela_fila(p_loja uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (select 1 from public.vitrines_lojas l
                  where l.id = p_loja
                    and (l.cnpj is null or exists (select 1 from public.verificacoes_loja x
                                                    where x.vitrine_id = l.id and x.titular = 'pf' and x.status = 'equipe')))
$$;

create or replace function public.admin_revisar_loja(p_loja uuid, p_revisao integer, p_decisao text, p_motivo text,
                                                     p_dados boolean, p_link boolean, p_whatsapp boolean)
returns void language plpgsql security definer
set search_path = public
as $$
declare
  loja public.vitrines_lojas;
  estado text;
  acao text;
begin
  if not public.tem_papel('suporte') then
    raise exception 'Só a equipe OLAKI pode revisar lojas.' using errcode = '42501';
  end if;
  if p_decisao = 'aprovar' then
    estado := 'aprovada';
    acao := 'verificacao_aprovada';
    if p_dados is not true or p_link is not true or p_whatsapp is not true then
      raise exception 'Confirme os dados, os links e o WhatsApp antes de aprovar.' using errcode = '23514';
    end if;
  elsif p_decisao in ('correcao', 'recusar') then
    estado := case when p_decisao = 'correcao' then 'correcao' else 'recusada' end;
    acao := case when p_decisao = 'correcao' then 'verificacao_correcao' else 'verificacao_recusada' end;
    if p_motivo is null or p_motivo not in ('dados_inconsistentes', 'link_invalido', 'contato_nao_confirmado', 'titularidade', 'outro') then
      raise exception 'Escolha o motivo da decisão.' using errcode = '23514';
    end if;
  else
    raise exception 'Escolha uma decisão válida.' using errcode = '22023';
  end if;

  select * into loja from public.vitrines_lojas v where v.id = p_loja and v.tipo = 'loja' for update;
  if not found then
    raise exception 'Loja não encontrada.' using errcode = '22023';
  end if;
  if p_revisao is distinct from loja.verificacao_revisao then
    raise exception 'Os dados ou a decisão mudaram. Atualize a página e confira novamente.' using errcode = 'P0001';
  end if;
  -- Sem CNPJ guardado, quem dá o selo é só a decisão que confere o documento ou o comprovante (fila ou conferência automática).
  if estado = 'aprovada' and public.verificacao_loja_so_pela_fila(loja.id) then
    raise exception 'O selo desta loja sai só pela fila de verificação, com o documento ou o comprovante do CNPJ. Se não há pedido na fila, a loja precisa enviar.' using errcode = '23514';
  end if;
  if estado = 'aprovada' and not public.whatsapp_confirmado(loja.dono_id) then
    raise exception 'A conta da loja precisa confirmar o WhatsApp antes da aprovação.' using errcode = '23514';
  end if;

  perform public.verificacao_loja_definir(loja.id, estado, case when estado <> 'aprovada' then p_motivo end,
                                          acao, public.usuario_id(), null);

  -- A loja decidiu por aqui: um pedido ainda aberto (IA, fila da equipe ou revisão por amostra) perde o sentido.
  -- Fecha depois da decisão, com a loja já travada (ordem: loja -> pedido). Os arquivos são apagados.
  -- Sem reserva, uma resposta tardia da IA cai em "ignorado" e não decide nada.
  update public.verificacoes_loja x
     set status = 'obsoleta', reserva = null, decidido_em = now(),
         decidido_por = (select p.id from public.perfis p where p.id = public.usuario_id()),
         comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
   where x.vitrine_id = loja.id and x.status in ('enviada', 'analisando', 'equipe', 'revisao_amostra');
end $$;

-- Dados do painel: diz quando o selo sai só pela fila, para a tela nem oferecer a aprovação, e se há documento esperando.
-- Corpo de 20261110150000 + as duas colunas.
drop function public.admin_verificacoes_lojas(uuid[]);
create function public.admin_verificacoes_lojas(p_ids uuid[])
returns table (id uuid, estado text, revisao integer, motivo text, cnpj text, instagram text,
               whatsapp_comercial text, whatsapp_conta text, responsavel text,
               nome text, slug text, cidade text, bairro text, endereco text, site_url text, telefone_publico text, so_pela_fila boolean,
               documento_na_fila boolean)
language plpgsql stable security definer
set search_path = public
as $$
declare
  equipe boolean := public.tem_papel('suporte');
  regiao uuid := public.minha_regiao_equipe();
begin
  if not equipe and regiao is null then
    raise exception 'Só a equipe OLAKI vê as verificações.' using errcode = '42501';
  end if;
  if cardinality(p_ids) > 200 then
    raise exception 'Selecione até 200 lojas.' using errcode = '22023';
  end if;

  return query
  select v.id, v.verificacao_estado,
         case when equipe then v.verificacao_revisao end,
         case when equipe then v.verificacao_motivo end,
         case when equipe then v.cnpj end,
         case when equipe then v.instagram end,
         case when equipe then v.whatsapp end,
         case when equipe and p.whatsapp_verificado_em is not null then p.whatsapp end,
         case when equipe then p.nome end,
         case when equipe then v.nome end,
         case when equipe then v.slug end,
         case when equipe then v.cidade end,
         case when equipe then v.bairro end,
         case when equipe then v.endereco end,
         case when equipe then v.site_url end,
         case when equipe then v.telefone_publico end,
         case when equipe then public.verificacao_loja_so_pela_fila(v.id) end,
         case when equipe then exists (select 1 from public.verificacoes_loja x
                                        where x.vitrine_id = v.id and x.titular = 'pf' and x.status = 'equipe') end
    from public.vitrines_lojas v
    join public.perfis p on p.id = v.dono_id
   where v.id = any(p_ids) and v.tipo = 'loja' and (equipe or v.microrregiao_id = regiao);
end $$;

-- ---------------------------------------------------------------------
-- 10. Loja que sai do ar por exclusão (dela ou da conta) ou arquivamento: o documento é apagado na mesma hora
-- ---------------------------------------------------------------------
-- Corpo de 20261118070000; muda só o aviso de "envie de novo", que não sai para loja fora do ar.
create or replace function public.verificacao_loja_avisos_gatilho()
returns trigger language plpgsql security definer
set search_path = public, extensions
as $$
declare loja public.vitrines_lojas;
begin
  if new.status is not distinct from old.status then return null; end if;
  begin
    if new.status in ('aprovada', 'revisao_amostra') then
      if old.status in ('analisando', 'equipe') then
        perform public.verificacao_avisar_loja(new.vitrine_id, 'verificacao_aprovada', '{}'::jsonb, 'verificacao_aprovada:' || new.id);
      end if;
    elsif new.status = 'correcao' then
      perform public.verificacao_avisar_loja(new.vitrine_id, 'verificacao_falta_algo',
        jsonb_build_object('motivo', public.verificacao_frase_motivo_loja(new.motivo)), 'verificacao_falta_algo:' || new.id);
    elsif new.status = 'obsoleta' then
      select * into loja from public.vitrines_lojas l where l.id = new.vitrine_id;
      -- Loja fora do ar (excluída, arquivada ou suspensa) não consegue enviar de novo: não recebe o pedido.
      if found and loja.status = 'ativa' and not loja.selo_loja_verificada and loja.verificacao_estado = 'pendente' then
        perform public.verificacao_avisar_loja(new.vitrine_id, 'verificacao_falta_algo',
          jsonb_build_object('motivo', public.verificacao_frase_motivo_loja('dados_mudaram')), 'verificacao_falta_algo:' || new.id);
      end if;
    elsif new.status = 'recusada' then
      perform public.verificacao_avisar_loja(new.vitrine_id, 'verificacao_recusada',
        jsonb_build_object('motivo', public.verificacao_frase_motivo_loja(new.motivo)), 'verificacao_recusada:' || new.id);
    elsif new.status = 'equipe' then
      select * into loja from public.vitrines_lojas l where l.id = new.vitrine_id;
      perform public.verificacao_avisar_equipe('verificacao_equipe_chamada',
        jsonb_build_object('loja', loja.nome, 'cidade', coalesce(loja.cidade, ''),
                           'motivo', public.verificacao_frase_motivos_equipe(new.motivos_equipe)),
        'verificacao_equipe_chamada:' || new.id);
    end if;
  exception when others then
    -- Aviso nunca derruba a decisão do pedido.
    raise warning 'Aviso da verificação não saiu: %', sqlerrm;
  end;
  return null;
end $$;

create function public.verificacao_loja_pf_fora_do_ar()
returns trigger language plpgsql security definer
set search_path = public
as $$
begin
  -- A loja já está travada por quem a tirou do ar (ordem: loja -> pedido).
  update public.verificacoes_loja x
     set status = 'obsoleta', reserva = null, decidido_em = now(),
         comprovante = null, tipo_comprovante = null, fachada = null, tipo_fachada = null
   where x.vitrine_id = new.id and x.titular = 'pf' and x.status = 'equipe';
  return null;
end $$;
create trigger z_verificacao_loja_pf_fora_do_ar after update of excluida_em, arquivada_em on public.vitrines_lojas
  for each row when ((new.excluida_em is not null and old.excluida_em is null)
                     or (new.arquivada_em is not null and old.arquivada_em is null))
  execute function public.verificacao_loja_pf_fora_do_ar();

-- ---------------------------------------------------------------------
-- 11. "Baixar meus dados": os pedidos do selo da própria pessoa. Arquivos, parecer e nomes da equipe não saem.
-- ---------------------------------------------------------------------
create function public.meus_pedidos_verificacao_loja()
returns jsonb language sql stable security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', v.id, 'caminho', case v.titular when 'pf' then 'pessoa_fisica' else 'cnpj' end, 'status', v.status, 'motivo', v.motivo,
           'criado_em', v.criado_em, 'decidido_em', v.decidido_em, 'cnpj', v.cnpj,
           'nome_completo', v.nome_completo, 'nascimento', v.nascimento,
           'documentos_guardados', (v.comprovante is not null)::integer + (v.fachada is not null)::integer)
         order by v.criado_em, v.id), '[]'::jsonb)
    from public.verificacoes_loja v
   where v.perfil_id = public.usuario_id()
$$;

-- ---------------------------------------------------------------------
-- Permissões
-- ---------------------------------------------------------------------
revoke all on function public.verificacao_loja_apagar_dados_pf(),
  public.verificacao_frase_motivo_loja(text), public.verificacao_frase_motivos_equipe(text[]),
  public.enviar_verificacao_loja_pf(text, text, date, text, text, boolean), public.minha_verificacao_loja_envio(),
  public.admin_fila_verificacao_loja(), public.admin_decidir_verificacao_loja(uuid, text, text, boolean),
  public.verificacao_loja_expirar_pf(), public.verificacao_loja_apagar_conta(text),
  public.admin_revisar_loja(uuid, integer, text, text, boolean, boolean, boolean), public.verificacao_loja_avisos_gatilho(),
  public.verificacao_loja_pf_fora_do_ar(), public.meus_pedidos_verificacao_loja(),
  public.verificacao_loja_so_pela_fila(uuid), public.admin_verificacoes_lojas(uuid[])
  from public, anon, authenticated, service_role;
grant execute on function public.enviar_verificacao_loja_pf(text, text, date, text, text, boolean),
  public.verificacao_loja_expirar_pf(), public.verificacao_loja_apagar_conta(text) to service_role;
grant execute on function public.minha_verificacao_loja_envio(), public.admin_fila_verificacao_loja(),
  public.admin_decidir_verificacao_loja(uuid, text, text, boolean),
  public.admin_revisar_loja(uuid, integer, text, text, boolean, boolean, boolean),
  public.meus_pedidos_verificacao_loja(), public.admin_verificacoes_lojas(uuid[]) to authenticated;

-- De hora em hora, no minuto 20. Só roda onde o pg_cron existe (Supabase); nos testes não há.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('olaki-verificacao-pf-prazo', '20 * * * *', 'select public.verificacao_loja_expirar_pf()');
  end if;
end $$;
