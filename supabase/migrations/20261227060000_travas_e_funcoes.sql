-- Etapa 1 · Tarefa 7: travas e funções do banco.
-- Ordem de subida: depois de 20261227050000 (usa a chave de acesso e a trilha de gestão); antes de 20261227070000.
-- N3: a palavra da lista de bloqueio entra como texto literal (não como expressão regular).
-- Q37: chave 'whatsapp.exigir_confirmacao' (semente ligada) decide se a trava de WhatsApp dos gatilhos vale.
--      Só o valor 'false' desliga. Sem linha, valor estranho ou 'true', a trava exige.
--      A trava de WhatsApp já nasceu ligada na migração 20261110014434, cujo comentário do topo ("Ativar depois...")
--      está errado. Aquela migração não é editada; o comportamento certo é este: ligada desde o início.
-- Q38: a trava de proposta roda só na criação e na mudança de mensagem, preço, foto ou anúncio.
-- S36: config() deixa de ser chamada por quem está logado (usa-se config_publica);
--      funções de categoria saem do visitante anônimo; relatório de receita confere administrador por dentro;
--      gerente vê só o primeiro nome do dono da loja.
-- As migrações antigas não são editadas. As funções recriadas partem da definição atual do banco,
-- e os grants ficam como estão. Rodar de novo não duplica nada.

-- N3 · função nova: compara a palavra como texto literal, com borda explícita.
create or replace function public.palavra_bloqueada(p_texto text, p_palavra text)
returns boolean
language sql
immutable
security definer
set search_path to 'public'
as $$
  select case
    when btrim(coalesce(p_palavra, '')) = '' then false
    else public.sem_acento(lower(coalesce(p_texto, ''))) ~ (
      '(^|[^[:alnum:]_])'
      || regexp_replace(public.sem_acento(lower(btrim(p_palavra))), '([^[:alnum:] ])', '\\\1', 'g')
      || '([^[:alnum:]_]|$)')
  end
$$;

revoke all on function public.palavra_bloqueada(text, text) from public, anon, authenticated;

-- N3 e Q37 · troca só o trecho afetado nas funções que já existem.
-- Cada troca confere se o trecho antigo aparece exatamente uma vez antes de mexer.
-- Se a troca já foi feita, não faz nada. Se não achar o trecho, para com erro.
do $migracao$
declare
  alvo record;
  def text;
  n integer;
begin
  for alvo in
    select * from (values
      ('texto_bloqueado',
       $a$t ~ ('\m' || public.sem_acento(lower(btrim(palavra))) || '\M')$a$,
       $a$public.palavra_bloqueada(t, palavra)$a$),
      ('filtro_moderacao',
       $a$texto ~ ('\m' || public.sem_acento(lower(palavra)) || '\M')$a$,
       $a$public.palavra_bloqueada(texto, palavra)$a$),
      ('radar_propor',
       $a$public.sem_acento(lower(v_msg)) ~ ('\m' || public.sem_acento(lower(palavra)) || '\M')$a$,
       $a$public.palavra_bloqueada(v_msg, palavra)$a$),
      ('enviar_mensagem',
       $a$public.sem_acento(lower(v_texto)) ~ ('\m' || public.sem_acento(lower(palavra)) || '\M')$a$,
       $a$public.palavra_bloqueada(v_texto, palavra)$a$),
      ('exigir_whatsapp_operacao',
       $a$if current_setting('role', true) not in ('authenticated','anon') then return new; end if;$a$,
       $a$if current_setting('role', true) not in ('authenticated','anon') then return new; end if;
   if public.config('whatsapp.exigir_confirmacao', null, 'true'::jsonb) = 'false'::jsonb then return new; end if;$a$)
    ) as v(nome, antigo, novo)
  loop
    select pg_get_functiondef(p.oid) into strict def
      from pg_proc p
      join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = alvo.nome;

    if position(alvo.novo in def) > 0 then
      null; -- já trocada em aplicação anterior
    else
      n := (length(def) - length(replace(def, alvo.antigo, ''))) / length(alvo.antigo);
      if n = 1 then
        execute replace(def, alvo.antigo, alvo.novo);
      else
        raise exception 'Confira a definição de % antes de instalar a trava de palavras e de WhatsApp.', alvo.nome;
      end if;
    end if;
  end loop;
end
$migracao$;

-- Q37 · chave do painel (semente ligada). Sem ON CONFLICT: o índice usa COALESCE na região.
insert into public.configuracoes (chave, microrregiao_id, valor, grupo, descricao, publico)
select 'whatsapp.exigir_confirmacao', null, 'true'::jsonb, 'whatsapp',
       'Exige WhatsApp confirmado para anunciar, pedir no Radar, propor e abrir loja. Desligada, dispensa a confirmação só nesses pontos.', false
 where not exists (
   select 1 from public.configuracoes where chave = 'whatsapp.exigir_confirmacao' and microrregiao_id is null);

-- Q38 · a trava de proposta roda na criação e na mudança de mensagem, preço, foto ou anúncio.
-- Retirar, escolher e moderar mudam só status ou escolha, então não passam mais pela trava de WhatsApp.
-- Se uma função futura mudar outra coluna de conteúdo da proposta, ela precisa entrar nesta lista.
drop trigger if exists exigir_whatsapp_proposta on public.radar_propostas;
create trigger exigir_whatsapp_proposta
  before insert or update of mensagem, preco_centavos, foto_url, anuncio_id on public.radar_propostas
  for each row execute function public.exigir_whatsapp_operacao();

-- S36a · config() não é chamada por quem está logado. O site usa config_publica, que já filtra o que é público.
revoke all on function public.config(text, uuid, jsonb) from public, authenticated;
grant execute on function public.config(text, uuid, jsonb) to service_role;

-- S36b · funções de categoria saem do visitante anônimo. O site só usa categoria_escondida,
-- categorias_do_caminho e contagem_categorias_regiao, que continuam abertas.
revoke all on function
  public.categoria_altura(uuid), public.categoria_caminho(uuid), public.categoria_disponivel(uuid),
  public.categoria_e_descendentes(uuid), public.categoria_nivel(uuid), public.categoria_nome_caminho(uuid),
  public.categoria_raiz(uuid)
  from public, anon;
grant execute on function
  public.categoria_altura(uuid), public.categoria_caminho(uuid), public.categoria_disponivel(uuid),
  public.categoria_e_descendentes(uuid), public.categoria_nivel(uuid), public.categoria_nome_caminho(uuid),
  public.categoria_raiz(uuid)
  to authenticated, service_role;

-- S36c · relatório de receita confere administrador por dentro, como o relatório de período.
create or replace function public.relatorio_receita(p_de date default null::date, p_ate date default null::date, p_regiao uuid default null::uuid)
returns table(mes date, tipo text, quantidade bigint, total_centavos bigint)
language plpgsql
stable security definer
set search_path to 'public', 'extensions'
as $function$
declare
  per record;
begin
  if not public.e_admin() then
    raise exception 'Só a equipe OLAKI vê os relatórios.' using errcode = '42501';
  end if;
  per := public.relatorio_periodo(p_de, p_ate);
  return query
  select date_trunc('month', r.pago_em at time zone 'America/Fortaleza')::date, r.tipo, count(*), sum(r.valor_centavos)
    from public.recebimentos_olaki(per.de, least(per.ate, now()), p_regiao) r
   where r.ambiente = 'producao'
   group by 1, 2
   order by 1, 2;
end
$function$;

-- S36d · o gerente vê só o primeiro nome do dono da loja (mesmo corte de quero_vender).
create or replace function public.responsaveis_das_minhas_lojas()
returns table(loja_id uuid, responsavel text)
language sql
stable security definer
set search_path to ''
as $function$
  select v.id, nullif(left(split_part(btrim(p.nome), ' ', 1), 80), '')::text
    from public.convites_gerente_loja c
    join public.vitrines_lojas v on v.id = c.vitrine_id
    join public.perfis p on p.id = v.dono_id
   where c.aceito_por = public.usuario_id() and c.revogado_em is null
     and v.tipo = 'loja' and v.status = 'ativa' and v.dono_id <> c.aceito_por
$function$;
