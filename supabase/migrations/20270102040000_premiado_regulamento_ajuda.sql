-- Mercado Premiado, regulamento e dúvidas. Regras em docs/gestao/MERCADO-PREMIADO.md.
-- ORDEM DE SUBIDA: esta migração entra DEPOIS do código novo no ar. As 20270102010000 a 20270102030000, a 20270102050000
-- (sorteio), a 20270102060000 (lembrete) e a 20270102070000 (dados da pessoa) entram antes dele, nesta ordem.
-- O site antigo mostraria o assunto na Ajuda, com links para uma página que não existe. O código novo funciona sem ela:
-- a página fica sem dúvidas e o regulamento aparece como ainda não publicado.
-- VOLTA DO SITE: antes de voltar à versão anterior, ocultar o assunto "Mercado Premiado" em /admin/textos, aba Ajuda,
-- e tirar o lembrete de Preferências, onde o site antigo mostraria o código dele. No editor SQL:
--   update public.configuracoes set valor = valor - 'premiado_lembrete' where chave = 'radar.avisos_escolha';
-- A escolha de cada pessoa fica guardada. Para pôr de volta, rode este arquivo outra vez.
-- 1) Assunto "Mercado Premiado" na Ajuda, com dez perguntas. As quantidades, os dias e os prazos mudam no painel:
--    por isso as respostas apontam para a tabela da página. O site esconde o assunto com o programa desligado.
-- 2) O regulamento vira um tipo de documento, publicado no painel como os Termos, mas ninguém precisa aceitar:
--    sem o filtro em termos_pendentes(), publicar o regulamento pediria aceite ao site inteiro e travaria o Radar.
-- 3) O lembrete do número do dia entra nos avisos que a pessoa liga e desliga em Preferências. O site antigo mostraria o
--    código do aviso no lugar do nome: por isso vem aqui, e não na 20270102060000.
-- Pode rodar de novo: as dúvidas só entram junto com o assunto. Com ele no banco, dúvida mudada ou apagada no painel
-- fica como está. Se o assunto inteiro foi apagado no painel, rodar de novo cria outra vez o assunto e as dez dúvidas.
-- Funções recriadas (partiram da definição no ar; o create or replace mantém os grants):
--   public.publicar_documento_legal(text, text, text, text, boolean)   -- de 20261227080000
--   public.termos_pendentes()                                          -- de 20261108030000
--   public.aceitar_documentos_legais(uuid[])                           -- de 20261108030000

-- Espera curta: o site lê esta tabela em toda página de quem tem conta.
set local lock_timeout = '3s';

-- ---------------------------------------------------------------------
-- 1. Dúvidas
-- ---------------------------------------------------------------------
with assunto as (
  insert into public.ajuda_categorias (slug, nome, descricao, ordem)
  values ('premiado', 'Mercado Premiado', 'Números da sorte, sorteio e prêmio', 45)
  on conflict (slug) do nothing returning slug
)
insert into public.ajuda_perguntas (categoria, ordem, pergunta, resposta)
select a.slug, d.ordem, d.pergunta, d.resposta from assunto a cross join (values
  (10, 'Como ganho números?',
   $t$Usando o site. Cada ação dá uma quantidade de números da sorte, e a lista completa está na [tabela do Mercado Premiado](/mercado-premiado#tabela).

Os números saem ao acaso. Só concorre quem confirmou o WhatsApp.$t$),
  (20, 'Quando posso pegar o número do dia?',
   $t$Nos dias que aparecem na [tabela do Mercado Premiado](/mercado-premiado#tabela). Nesses dias, entre na sua conta, abra [Meus números](/minha-conta/numeros) e toque em **Pegar meu número**.

É um toque por dia. O dia que passou não volta.$t$),
  (30, 'Quando a lista fecha?',
   $t$Na sexta-feira, às 23h59, véspera do primeiro sábado do mês. A lista seguinte começa no sábado, à meia-noite.

A data certa fica no alto da [página do Mercado Premiado](/mercado-premiado) e em Meus números.$t$),
  (40, 'Como sai o ganhador?',
   $t$Vale o 1º prêmio da primeira extração da Loteria Federal depois que a lista fecha. Contam os 5 últimos dígitos: se sair 033701, vale 33701.

Ganha o número mais próximo do resultado, para cima ou para baixo. 99999 e 00000 não são vizinhos.$t$),
  (50, 'E se dois números ficarem à mesma distância?',
   $t$Vence o maior. Por exemplo: se o resultado for 00015, o 00010 e o 00020 ficam à mesma distância, e vence o 00020.$t$),
  (60, 'Por que meu número está em análise?',
   $t$Porque a equipe confere algumas indicações antes de o número valer. Isso acontece quando:

- você e o seu amigo usaram o mesmo aparelho ou a mesma internet;
- alguém indica muitos amigos no mesmo dia.

Número em análise não concorre. Se a lista fechar sem uma decisão, ele fica fora daquele sorteio.$t$),
  (70, 'Meu amigo entrou e não ganhei. Por quê?',
   $t$Pode ser um destes motivos:

- ele ainda não confirmou o WhatsApp, ou falta outra ação que a [tabela](/mercado-premiado#tabela) pede;
- ele já tinha conta no site;
- o WhatsApp dele já tinha sido usado em outra conta;
- ele entrou sem abrir o seu link;
- a indicação está em análise.$t$),
  (80, 'Apaguei um anúncio. Perco os números?',
   $t$Perde se você apagar cedo demais. Quando há um tempo mínimo, ele está na [tabela do Mercado Premiado](/mercado-premiado#tabela). Se você apagar antes disso, com a lista aberta e sem ter vendido, saem os números que ele ganhou por ser publicado. Marcar o anúncio como vendido não é motivo para perder os números.

Se a equipe bloquear o anúncio por descumprir as regras do site, os números que ele ganhou por ser publicado também saem enquanto a lista estiver aberta, mesmo que ele já tenha sido vendido. O número ganho por marcar como vendido continua valendo.$t$),
  (90, 'Os números passam para o próximo mês?',
   $t$Não. Cada lista começa do zero, e os números valem só para o sorteio dela.$t$),
  (100, 'Como recebo o prêmio?',
   $t$O site avisa quem ganhou, e a equipe chama pelo WhatsApp confirmado na conta para combinar a retirada. **Você não paga nada nem passa código para receber.**

No site aparecem o seu primeiro nome, a sua cidade e o número. A foto só aparece se você autorizar.$t$)
) d(ordem, pergunta, resposta);

-- ---------------------------------------------------------------------
-- 2. Publicar: aceita o tipo "premiado". A recusa de texto com pendência continua igual.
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
   if coalesce(p_tipo, '') not in ('termos', 'privacidade', 'premiado') then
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
-- 3. Aceite: só termos e privacidade
-- ---------------------------------------------------------------------
create or replace function public.termos_pendentes()
returns table (id uuid, tipo text, versao integer, titulo text, resumo_mudancas text, publicado_em timestamptz, primeira_vez boolean)
language sql stable security definer
set search_path = public, extensions
as $$
  select d.id, d.tipo, d.versao, d.titulo, d.resumo_mudancas, d.publicado_em,
         not exists (select 1 from public.aceites x where x.usuario_id = public.usuario_id() and x.tipo = d.tipo)
    from public.documentos_legais d
   where d.ativo
     and d.tipo in ('termos', 'privacidade')   -- o regulamento do Mercado Premiado não pede aceite
     and public.usuario_id() is not null
     and not exists (select 1 from public.aceites a where a.usuario_id = public.usuario_id() and a.documento_id = d.id)
   order by d.tipo desc   -- termos antes de privacidade
$$;

create or replace function public.aceitar_documentos_legais(p_documentos uuid[])
returns integer language plpgsql security definer
set search_path = public, extensions
as $$
declare
  uid   text := public.usuario_id();
  d     public.documentos_legais;
  pedidos uuid[];
  novos integer := 0;
  n     integer;
begin
  if uid is null then
    raise exception 'Entre na sua conta para aceitar os termos.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.perfis where id = uid) then
    raise exception 'Conta não encontrada. Saia e entre de novo.' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct x), '{}') into pedidos from unnest(coalesce(p_documentos, '{}')) x where x is not null;
  if cardinality(pedidos) = 0 or cardinality(pedidos) > 10 then
    raise exception 'Não há nada para aceitar.' using errcode = '22023';
  end if;
  if (select count(*) from public.documentos_legais where id = any(pedidos)) <> cardinality(pedidos) then
    raise exception 'Documento não encontrado.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.documentos_legais x where x.id = any(pedidos) and x.tipo not in ('termos', 'privacidade')) then
    raise exception 'O regulamento do Mercado Premiado não pede aceite.' using errcode = '22023';
  end if;

  for d in select * from public.documentos_legais where id = any(pedidos) loop
    if not d.ativo then
      raise exception 'Os termos mudaram agora. Leia a versão nova e aceite de novo.' using errcode = 'P0001';
    end if;
    insert into public.aceites (usuario_id, documento_id, tipo, versao)
    values (uid, d.id, d.tipo, d.versao)
    on conflict (usuario_id, documento_id) do nothing;
    get diagnostics n = row_count;
    novos := novos + n;
  end loop;

  -- resumo no perfil (campos protegidos: só por aqui)
  perform set_config('olaki.sistema', '1', true);
  update public.perfis p
     set aceitou_termos_em = now(),
         versao_termos = (select string_agg(x.tipo || ' v' || x.versao, ' · ' order by x.tipo desc)
                            from public.documentos_legais x
                           where x.ativo and exists (select 1 from public.aceites a where a.usuario_id = uid and a.documento_id = x.id))
   where p.id = uid;
  perform set_config('olaki.sistema', '', true);
  return novos;
end $$;

-- ---------------------------------------------------------------------
-- 4. Lembrete do número do dia em Preferências
-- ---------------------------------------------------------------------
update public.configuracoes set valor = valor || '["premiado_lembrete"]'::jsonb
 where chave = 'radar.avisos_escolha' and jsonb_typeof(valor) = 'array' and not (valor ? 'premiado_lembrete');

-- ---------------------------------------------------------------------
-- 5. Tipo novo na tabela (por último: é o que segura a tabela). "aceites" continua só com termos e privacidade.
-- ---------------------------------------------------------------------
alter table public.documentos_legais drop constraint if exists documentos_legais_tipo_check;
alter table public.documentos_legais add constraint documentos_legais_tipo_check check (tipo in ('termos', 'privacidade', 'premiado'));
