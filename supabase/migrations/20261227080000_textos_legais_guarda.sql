-- Textos legais: guarda da publicação e versão do aviso de WhatsApp (Etapa 1, tarefa 11).
-- Ordem de subida: depois de 20261227070000; não depende de outra migração desta etapa.
-- 1) Publicar um documento e marcar o selo de revisão recusam texto com pendência
--    ("[a preencher", "[preencher", "[a definir", "[inserir"). Vale para versões novas;
--    as versões antigas e as migrações que já rodaram não mudam.
-- 2) Cada confirmação de aviso por WhatsApp do Radar grava a versão do texto que a pessoa leu
--    (rótulo vindo do painel, chave radar.whatsapp_texto_versao). A fila de envio copia essa versão.
-- Pode rodar de novo: "if not exists", "create or replace" e "add column if not exists".
-- Funções recriadas (partiram da definição atual no ar; grants preservados pelo create or replace):
--   public.publicar_documento_legal(text, text, text, text, boolean)
--   public.marcar_documento_revisado(uuid, boolean)
--   public.radar_salvar_preferencia(text[], boolean, boolean)
--   public.radar_enfileirar_whatsapp(text, uuid, text, timestamptz, text, text, text)
-- Função nova: public.texto_tem_pendencia(text).

-- ---------------------------------------------------------------------
-- 1. Detector de pendência no texto (usado pelas duas funções de documento)
-- ---------------------------------------------------------------------
create or replace function public.texto_tem_pendencia(p_texto text)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select coalesce(p_texto, '') ~* '\[\s*(a\s+preencher|preencher|a\s+definir|inserir)\y'
$$;
revoke all on function public.texto_tem_pendencia(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Publicar documento: recusa pendência no título, no texto e no resumo
-- ---------------------------------------------------------------------
create or replace function public.publicar_documento_legal(p_tipo text, p_titulo text, p_conteudo text, p_resumo text default null::text, p_revisado boolean default false)
returns public.documentos_legais
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
 declare
   atual  public.documentos_legais;
   novo   public.documentos_legais;
   texto  text := btrim(coalesce(p_conteudo, ''));
   nome   text := btrim(coalesce(p_titulo, ''));
   resumo text := nullif(btrim(coalesce(p_resumo, '')), '');
 begin
   if not public.e_admin() then
     raise exception 'Só a equipe do OLAKI publica os termos.' using errcode = '42501';
   end if;
   if coalesce(p_tipo, '') not in ('termos', 'privacidade') then
     raise exception 'Tipo de documento inválido.' using errcode = '22023';
   end if;
   if char_length(nome) not between 3 and 120 then
     raise exception 'O título precisa ter de 3 a 120 letras.' using errcode = '22023';
   end if;
   if char_length(texto) < 50 then
     raise exception 'O texto está curto demais (mínimo 50 letras).' using errcode = '22023';
   end if;
   if char_length(texto) > 100000 then
     raise exception 'O texto está longo demais (máximo 100 mil letras).' using errcode = '22023';
   end if;
   if char_length(coalesce(resumo, '')) > 500 then
     raise exception 'O resumo do que mudou pode ter no máximo 500 letras.' using errcode = '22023';
   end if;
   if public.texto_tem_pendencia(nome) or public.texto_tem_pendencia(texto) or public.texto_tem_pendencia(resumo) then
     raise exception 'Complete os trechos pendentes antes de publicar o documento.' using errcode = '22023';
   end if;

   -- duas publicações ao mesmo tempo não criam o mesmo número de versão
   perform pg_advisory_xact_lock(hashtextextended('olaki:documento_legal:' || p_tipo, 0));
   select * into atual from public.documentos_legais where tipo = p_tipo and ativo;
   if atual.id is not null and atual.conteudo = texto and atual.titulo = nome then
     raise exception 'O texto é igual ao da versão que está no ar. Mude alguma coisa antes de publicar.' using errcode = '22023';
   end if;

   update public.documentos_legais set ativo = false where id = atual.id;
   insert into public.documentos_legais (tipo, versao, titulo, conteudo, resumo_mudancas, revisado_advogado, ativo, publicado_por)
   values (p_tipo,
           coalesce((select max(versao) from public.documentos_legais where tipo = p_tipo), 0) + 1,
           nome, texto, resumo, coalesce(p_revisado, false), true, public.usuario_id())
   returning * into novo;
   return novo;
 end $function$;

-- ---------------------------------------------------------------------
-- 3. Selo de revisão: não marca "revisado" em versão que ainda tem pendência
--    (desmarcar sempre pode)
-- ---------------------------------------------------------------------
create or replace function public.marcar_documento_revisado(p_documento_id uuid, p_revisado boolean)
returns boolean
language plpgsql
security definer
set search_path to 'public', 'extensions'
as $function$
declare
  pendente boolean;
begin
  if not public.e_admin() then
    raise exception 'Só a equipe do OLAKI muda isso.' using errcode = '42501';
  end if;
  if coalesce(p_revisado, false) then
    select public.texto_tem_pendencia(d.titulo) or public.texto_tem_pendencia(d.conteudo)
           or public.texto_tem_pendencia(d.resumo_mudancas)
      into pendente
      from public.documentos_legais d where d.id = p_documento_id;
    if coalesce(pendente, false) then
      raise exception 'Complete os trechos pendentes antes de marcar o documento como revisado.' using errcode = '22023';
    end if;
  end if;
  update public.documentos_legais set revisado_advogado = coalesce(p_revisado, false) where id = p_documento_id;
  if not found then
    raise exception 'Versão não encontrada.' using errcode = 'P0001';
  end if;
  return coalesce(p_revisado, false);
end $function$;

-- ---------------------------------------------------------------------
-- 4. Nome da versão do texto do aviso de WhatsApp: chave do painel (só o rótulo; o texto fica
--    na Política e nos Termos publicados). Não aparece para o público (publico = false).
-- ---------------------------------------------------------------------
insert into public.configuracoes (chave, valor, grupo, publico, descricao)
select 'radar.whatsapp_texto_versao', '"avisos-whatsapp-v1"'::jsonb, 'radar', false,
       'Nome da versão do texto de consentimento dos avisos por WhatsApp. Troque só quando o sentido do texto mudar: a versão fica guardada junto de cada confirmação.'
 where not exists (select 1 from public.configuracoes c where c.chave = 'radar.whatsapp_texto_versao' and c.microrregiao_id is null);

alter table public.preferencias_avisos add column if not exists texto_versao text;
alter table public.whatsapp_fila add column if not exists texto_versao text;

-- ---------------------------------------------------------------------
-- 5. Confirmar o aviso grava a versão; desligar e religar sem confirmar mantém a versão
-- ---------------------------------------------------------------------
create or replace function public.radar_salvar_preferencia(p_tipos text[], p_ligado boolean, p_por_tipo boolean)
returns boolean
language plpgsql
set search_path to ''
as $function$
declare
   uid text := public.usuario_id();
   instante timestamptz;
   modo text;
   regiao uuid;
   rotulo_texto text;
 begin
   if uid is null then raise exception 'Entre na sua conta para continuar.' using errcode = '28000'; end if;
   if p_ligado is null then raise exception 'Escolha ligar ou desligar.' using errcode = '22023'; end if;

   if p_ligado then perform 1 from public.radar_piloto_controle where id for share; end if;
   perform pg_advisory_xact_lock(hashtext('whatsapp_voltar:' || uid));
   instante := clock_timestamp();

   if p_ligado then
     if not coalesce(public.whatsapp_confirmado(uid), false) then
       raise exception 'Confirme seu WhatsApp antes de ligar os avisos por WhatsApp.' using errcode = '42501';
     end if;
     modo := public.radar_piloto_modo(instante);
     select microrregiao_id into regiao from public.perfis where id = uid;
     if public.config('radar.whatsapp_ativo', null, 'false') is distinct from 'true'::jsonb
        or modo = 'pausado'
        or (modo = 'fechado' and (not p_por_tipo or not public.radar_piloto_participante(uid, regiao, instante))) then
       raise exception 'Este aviso ainda não está disponível.' using errcode = '55000';
     end if;
     rotulo_texto := public.config('radar.whatsapp_texto_versao', null, null::jsonb) #>> '{}';
     if p_por_tipo and coalesce(rotulo_texto, '') = '' then
       raise exception 'Falta a versão do texto do aviso no painel. Avise a equipe.' using errcode = '55000';
     end if;

     insert into public.preferencias_avisos as a
       (usuario_id, tipo, canal, ligado, atualizado_em, consentido_em, radar_autorizacao_id, texto_versao)
     select uid, t, 'whatsapp', true, instante, case when p_por_tipo then instante end, gen_random_uuid(),
            case when p_por_tipo then rotulo_texto end
       from unnest(p_tipos) as t
     on conflict (usuario_id, tipo, canal) do update
       set ligado = true, atualizado_em = instante, radar_autorizacao_id = gen_random_uuid(),
           consentido_em = case when p_por_tipo then instante else a.consentido_em end,
           texto_versao = case when p_por_tipo then excluded.texto_versao else a.texto_versao end,
           retomar_apos_sair = false
       where not a.ligado or (p_por_tipo and a.consentido_em is null);
   else
     update public.preferencias_avisos
        set ligado = false, retomar_apos_sair = false, atualizado_em = instante, radar_autorizacao_id = gen_random_uuid()
      where usuario_id = uid and canal = 'whatsapp' and tipo = any(p_tipos) and (ligado or retomar_apos_sair);
   end if;
   return p_ligado;
 end $function$;

-- ---------------------------------------------------------------------
-- 6. A fila de envio copia a versão do texto que a pessoa confirmou
-- ---------------------------------------------------------------------
create or replace function public.radar_enfileirar_whatsapp(p_usuario text, p_regiao uuid, p_tipo text, p_evento_em timestamp with time zone, p_texto text, p_link text, p_chave text)
returns boolean
language plpgsql
set search_path to ''
as $function$
declare
   instante timestamptz;
   rodada uuid;
   autorizacao uuid;
   rotulo_texto text;
 begin
   if p_tipo not in ('pedido_novo','proposta_nova','proposta_escolhida')
      or split_part(p_chave,':',1) <> 'radar_' || p_tipo then return false; end if;
   perform 1 from public.radar_piloto_controle where id for share;
   instante := clock_timestamp();

   select case when c.modo = 'fechado' then c.rodada_id end, a.radar_autorizacao_id, a.texto_versao
     into rodada, autorizacao, rotulo_texto
     from public.radar_piloto_controle c
     join public.preferencias_avisos a on a.usuario_id = p_usuario and a.tipo = p_tipo and a.canal = 'whatsapp'
    where c.id and a.ligado and (a.radar_autorizacao_id is null or p_evento_em > a.atualizado_em)
      and (c.modo = 'legado' or (
        a.consentido_em is not null and a.radar_autorizacao_id is not null
        and p_evento_em >= c.piso_fila_em and p_evento_em < c.fim_em
        and public.radar_piloto_participante(p_usuario,p_regiao,p_evento_em)
        and public.radar_piloto_participante(p_usuario,p_regiao,instante)));
   if not found or not public.whatsapp_enfileirar(p_usuario,p_texto,p_link,p_chave) then return false; end if;

   update public.whatsapp_fila set radar_piloto_id = rodada, radar_autorizacao_id = autorizacao, texto_versao = rotulo_texto
    where chave = p_chave;
   return true;
 end $function$;
