# Mercado Premiado Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar números da sorte por ações no site, com indicação, sorteio mensal por região e painel, tudo atrás de um botão que nasce desligado.

**Architecture:** O banco decide tudo: gatilhos dão e cancelam números, e o período é escolhido pela hora, sem depender de rotina para fechar. O site só lê, chama funções e mostra. Uma rota interna, chamada pelo `pg_cron`, busca o resultado na Caixa e envia as notificações do celular.

**Tech Stack:** Next 15.5, React 19, Clerk, Supabase (Postgres 17, `pg_cron`, `pg_net`), Cloudflare Workers (OpenNext), `node --test`. Nenhum pacote novo.

**Spec:** [docs/gestao/MERCADO-PREMIADO.md](../../gestao/MERCADO-PREMIADO.md)

## Global Constraints

- Base: ramo novo `mercado-premiado`, criado de `conserto-config-visitante` (`ca16861f`, que contém o que está no ar, `3be472b2`). Nunca da `main`, que está atrasada.
- Programa desligado (`premiado.ligado = false`): nenhum número, nenhuma tela, nenhum link no site e nenhum aviso.
- Fuso de todas as regras de dia e hora: `America/Fortaleza`.
- Números: texto de 5 dígitos, `00000` a `99999`, aleatórios, sem repetir em (região, período).
- Quantidades sempre lidas de `configuracoes`, nunca fixas no código.
- Gatilho do Premiado nunca derruba a ação principal (publicar, confirmar WhatsApp, vender, pedir).
- Funções novas: `security definer`, `set search_path = public, extensions`, `revoke all ... from public, anon, authenticated` e `grant` só do que a tarefa lista. Tabelas novas com RLS ligada e sem grant de escrita.
- Tela: ler `DESIGN.md` e `docs/USABILIDADE.md` antes. Só tokens, letra ≥ 12 px, toque ≥ 44 px, um botão laranja por tela, peças da seção 9. Regra nova entra primeiro no `DESIGN.md`.
- Textos em português simples. Nunca escrever "Pix", "dinheiro" ou usar imagem de dinheiro.
- Nada de publicar, push, merge, migração remota ou texto legal no ar sem o "sim" do Raniel em cada passo.
- Ao fim de cada tarefa: `npm run typecheck && npm run lint && npm run design:conferir && npm test`. Tarefa com SQL: também `npm run test:db` (precisa de Docker; sem Docker, usar Postgres embutido, como nas etapas anteriores).

## Review Focus

1. **Toque na virada da sexta para o sábado:** 23:59:59 entra no período que fecha; 00:00:00 entra no seguinte. Nunca nos dois, nunca em nenhum. (Tarefa 1)
2. **Dois toques ao mesmo tempo, em duas abas:** um número só, e a segunda aba diz "Você já pegou o número de hoje". (Tarefa 2)
3. **Conta apagada e refeita com o mesmo WhatsApp pelo link de um amigo:** ninguém ganha de novo. (Tarefa 3)
4. **Caixa fora do ar, resultado atrasado ou formato diferente:** nada é gravado, o painel avisa e deixa digitar. Nunca usar extração com data igual ou anterior ao fechamento. (Tarefa 8)
5. **Números acabaram (100 mil no período):** a ação principal funciona, ninguém recebe número repetido e o painel avisa. (Tarefa 1)

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `supabase/migrations/20270102010000_premiado_base.sql` | Configurações, períodos, números, entrega ao acaso |
| `supabase/migrations/20270102020000_premiado_acoes.sql` | Pegar número, anúncio, loja, Radar, vendido, cancelamento |
| `supabase/migrations/20270102030000_premiado_indicacao.sql` | Código, indicação, suspeitos, decisão |
| `supabase/migrations/20270102040000_premiado_regulamento_ajuda.sql` | Tipo de documento `premiado` e dúvidas frequentes |
| `supabase/migrations/20270102050000_premiado_sorteio.sql` | Ganhador, prévia, confirmação, rotina da Caixa |
| `supabase/migrations/20270102060000_premiado_avisos.sql` | Aparelhos inscritos, lembrete, rotina de envio |
| `supabase/migrations/20270102070000_premiado_dados_pessoa.sql` | Dados da pessoa: baixar, apagar a conta, trocar o ID do Clerk, limpar falhas |
| `supabase/testes/940` a `947_premiado_*.sql` | Um teste por migração, e a jornada completa (946) |
| `src/lib/premiado/regras.ts` | Tipos, nomes das ações, datas, "mais próximo" (puro, usado no navegador) |
| `src/lib/premiado/loteria.ts` | Ler e validar o resultado da Caixa |
| `src/lib/premiado/push.ts` | Assinatura VAPID e envio |
| `src/lib/dados/premiado.ts` | Leituras do site |
| `src/app/i/[codigo]/route.ts` | Link de indicação |
| `src/app/(conta)/minha-conta/numeros/` | Meus números |
| `src/app/(publico)/mercado-premiado/` | Página explicativa e regulamento |
| `src/components/premiado/` | `FaixaPremiado`, `AvisoNumeros`, `UltimoSorteio`, `Simulador`, `LinkIndicacao`, `LigarLembrete` |
| `src/app/admin/premiado/` | Painel |
| `src/app/api/interno/premiado/route.ts` | Rotina: resultado e notificações |
| `public/sw.js` | Recebe a notificação no celular |

---

## Parte 1 · Números, indicação e painel

### Task 1: Períodos e números no banco

**Files:** Create `supabase/migrations/20270102010000_premiado_base.sql`, `supabase/testes/940_premiado_base.sql`. Modify `supabase/testes/automatizados.py` (fim da lista), `src/lib/admin/config.ts`, `src/lib/admin/config-visibilidade.ts`.

**Interfaces — Produces:**

```sql
premiado_edicoes(id uuid pk, microrregiao_id uuid, sabado date, abre_em timestamptz, fecha_em timestamptz,
  premio_titulo text, premio_texto text, premio_foto_url text, premio_loja_id uuid null -> vitrines_lojas on delete set null,
  status text in ('aberta','confirmada','sem_ganhador') default 'aberta',
  concurso int, extracao_em date, numero_loteria char(5), numero_ganhador char(5),
  ganhador_id text null -> perfis on delete set null, ganhador_nome text, ganhador_cidade text,
  total_numeros int, total_pessoas int, foto_ganhador_url text, foto_autorizada boolean default false,
  entregue_em timestamptz, confirmado_por text, confirmado_em timestamptz, unique(microrregiao_id, sabado))
premiado_numeros(id uuid pk, edicao_id uuid, numero char(5) check (numero ~ '^[0-9]{5}$'),
  usuario_id text null -> perfis on delete set null,
  acao text in ('captura','indicou','indicado','anuncio','loja','radar','vendido'),
  origem text, ordem int, estado text in ('valendo','em_analise','cancelado') default 'valendo',
  motivo text, visto_em timestamptz, criado_em timestamptz default now(),
  unique(edicao_id, numero), unique(usuario_id, acao, origem, ordem))
premiado_ligado(p_regiao uuid) returns boolean
premiado_edicao_atual(p_regiao uuid, p_quando timestamptz default now()) returns premiado_edicoes   -- cria se faltar
premiado_participa(p_usuario text) returns boolean
premiado_dar_numeros(p_usuario text, p_acao text, p_origem text, p_quantos int, p_estado text default 'valendo', p_quando timestamptz default now()) returns text[]
premiado_resumo(p_regiao uuid) returns jsonb   -- anon; {ligado, fecha_em, premio, ultimo}
```

Configurações (grupo `premiado`, todas `publico = true` menos `premiado.indicacoes_dia_alerta`, que é a régua antifraude e fica só no painel; aceitam exceção por região): `premiado.ligado` false · `premiado.numeros_captura` 1 · `premiado.numeros_indicou` 5 · `premiado.numeros_indicado` 2 · `premiado.numeros_anuncio_primeiro` 5 · `premiado.numeros_anuncio_outros` 1 · `premiado.numeros_loja` 5 · `premiado.loja_anuncios_minimo` 3 · `premiado.numeros_radar` 3 · `premiado.numeros_vendido` 1 · `premiado.vendidos_maximo` 5 · `premiado.anuncio_dias_minimo` 7 · `premiado.dias_captura` [1,5] · `premiado.limite_periodo` 0 (0 = sem limite) · `premiado.exigir_acao_real` false · `premiado.indicacoes_dia_alerta` 10.

Regras fixadas:
- `sabado` = primeiro sábado do mês. `fecha_em` = esse sábado às 00:00 de Fortaleza. O período atual é o de menor `fecha_em > p_quando`. `abre_em` = `fecha_em` do período anterior.
- `premiado_participa`: WhatsApp confirmado, não é `e_admin`, não está ativo em `equipe`, não está em `contas_bloqueadas` nem em `lixeira_contas`. Ler as tabelas direto: `e_admin()` recusa perguntas sobre terceiros.
- `premiado_dar_numeros`: trava com `pg_advisory_xact_lock` por período; sorteia com `gen_random_bytes`; 20 tentativas por número e, se falhar, escolhe ao acaso entre os livres. Sem livres: devolve o que conseguiu e insere um aviso para os administradores via `notificar` (chave `premiado:esgotado:<edicao>`). Desligado, sem participar ou origem repetida: devolve `{}`.

- [ ] **Step 1: Teste.** Criar `940_premiado_base.sql` com `confere` e `recusa` como em `932_denuncias.sql`, `begin` ... `rollback`, e estes casos:

```sql
-- desligado: nada é dado
confere(premiado_dar_numeros('user_prA','captura','t0',1) = '{}', 'desligado não dá número');
-- período pela hora (fevereiro de 2027: primeiro sábado = dia 6)
confere((premiado_edicao_atual(reg,'2027-02-05 23:59:59-03')).sabado = '2027-02-06', 'sexta 23:59:59 fecha em fevereiro');
confere((premiado_edicao_atual(reg,'2027-02-06 00:00:00-03')).sabado = '2027-03-06', 'sábado 00:00 já é março');
confere((premiado_edicao_atual(reg,'2027-04-30 12:00-03')).sabado = '2027-05-01', 'dia 1 no sábado fecha em 30/04');
-- entrega
confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a1',5)) = 5, 'dá cinco');
confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a1',5)) = 0, 'mesma origem não repete');
confere(premiado_dar_numeros('user_prSemZap','captura','t1',1) = '{}', 'sem WhatsApp não participa');
confere(premiado_dar_numeros('user_prEquipe','captura','t1',1) = '{}', 'equipe não participa');
-- limite ligado em 6: quem tem 5 recebe só 1
confere(cardinality(premiado_dar_numeros('user_prA','anuncio','a2',5)) = 1, 'limite corta o excedente');
-- esgotado: inserir 99.999 números por generate_series, pedir 2
confere(cardinality(premiado_dar_numeros('user_prB','captura','t2',2)) = 1, 'entrega só o último livre, sem repetir');
```

Incluir ainda: `authenticated` lê só os próprios números; não insere, não altera; não executa `premiado_dar_numeros` (`42501`).

- [ ] **Step 2:** `npm run test:db`. Esperado: FALHA por função inexistente.
- [ ] **Step 3:** Escrever a migração.
- [ ] **Step 4:** Em `config.ts`: `premiado.dias_captura` = `lista_de_numeros`, `premiado.ligado` e `premiado.exigir_acao_real` = `simnao`, os demais `numero`, com mínimo 0 e máximo 100 em `INTEIROS_DA_CHAVE` (`premiado.limite_periodo`: máximo 100000). Nome do grupo: "Mercado Premiado". Em `config-visibilidade.ts`, tirar `premiado.*` do formulário genérico (edita em `/admin/premiado`).
- [ ] **Step 5:** `npm run test:db`. Esperado: `PASS: Mercado Premiado: períodos, números ao acaso e quem participa`.
- [ ] **Step 6:** Commit `feat(premiado): períodos e números da sorte no banco`.

### Task 2: Ações que dão e tiram números

**Files:** Create `supabase/migrations/20270102020000_premiado_acoes.sql`, `supabase/testes/941_premiado_acoes.sql`, `supabase/testes/premiado_concorrencia.py`. Modify `supabase/testes/automatizados.py`.

**Interfaces — Consumes:** Tarefa 1. **Produces:**

```sql
premiado_capturar() returns table(resultado text, numero text)  -- authenticated
-- resultado: 'pegou' | 'ja_pegou' | 'fora_do_dia' | 'desligado' | 'sem_whatsapp' | 'nao_participa' | 'esgotado'
premiado_meus_numeros() returns jsonb                            -- authenticated
-- {edicao_id, fecha_em, pode_pegar_hoje, ja_pegou_hoje, proximo_dia, numeros:[{numero,acao,estado,criado_em}]}
premiado_marcar_vistos() returns integer                         -- authenticated: marca os próprios como vistos
```

Gatilhos `after`, com nome `zz_premiado_*`. Todos envolvem o trabalho em `begin ... exception when others then raise warning` e seguem.

| Gatilho | Quando | O que faz |
|---|---|---|
| `anuncios` | status vira `ativo` vindo de inserção, `rascunho` ou `em_analise`, e (veio de `rascunho` ou `criado_em >= abre_em` do primeiro período da região) | `anuncio`, origem = id. Quantidade `primeiro` se a pessoa não tem número de `anuncio` não cancelado no período; senão `outros` |
| `anuncios` | mesmo evento | Loja `tipo = 'loja'`, `status = 'ativa'`, com anúncios `ativo` ou `vendido` ≥ mínimo: `loja`, origem = id da loja |
| `anuncios` | status vira `vendido` | `vendido`, origem = id, se a pessoa tem menos que o máximo no período |
| `anuncios` | vira `excluido` vindo de status diferente de `vendido`, com número dado há menos dias que o mínimo | Cancela os números `anuncio` dessa origem, se o período ainda está aberto |
| `anuncios` | sai de `excluido` com o período aberto | Devolve os números cancelados por esse motivo. Se a pessoa já tem outro número de `anuncio` valendo no período, devolve só a quantidade `outros` |
| `anuncios` | vira `congelado` | Cancela, sem olhar os dias, com o período aberto |
| `anuncios` | sai de `congelado` para `ativo`, `pausado` ou `vendido` com o período aberto | Devolve, com a mesma regra da volta do `excluido` |
| `vitrines_lojas` | inserida ou mudada para `tipo = 'loja'` e `status = 'ativa'` | Mesma conferência do mínimo de anúncios; `loja`, origem = id da loja |
| `radar_pedidos` | inserido como `aberto` ou vira `aberto` | `radar`, origem = o `sabado` do período |

"O período" para contar primeiro anúncio, vendidos e Radar é o mesmo `sabado` em qualquer região: trocar de cidade não rende de novo.

Quem recebe é sempre `vitrines_lojas.dono_id` (ou `comprador_id`), mesmo quando o ajudante publica. A região é a do perfil de quem recebe.

- [ ] **Step 1: Teste** `941_premiado_acoes.sql`, um `confere` para cada linha da tabela acima, mais: primeiro anúncio do período dá 5 e o segundo dá 1; pausar e reativar não dá de novo; apagar o primeiro, publicar outro e restaurar o primeiro não dá dois bônus de primeiro; descongelar devolve; quem já tem 3 anúncios e vira loja ganha 5; trocar de região não repete Radar nem primeiro anúncio; anúncio antigo, de antes do programa, que volta do `pausado` não dá; loja com 2 anúncios não dá e com 3 dá 5 uma vez; sexto vendido não dá; apagar no 6º dia tira e no 8º mantém; segundo pedido no Radar não dá; `premiado_capturar` na terça devolve `fora_do_dia`. Para testar dias, extrair `premiado_capturar_em(p_usuario text, p_quando timestamptz)` sem grant e fazer `premiado_capturar()` chamá-la com `now()`.
- [ ] **Step 2: Falha não derruba.** No mesmo teste, trocar `premiado_dar_numeros` por uma versão que dá erro e conferir que o anúncio publica, o pedido entra e o vendido grava.
- [ ] **Step 3: Concorrência.** `premiado_concorrencia.py`, no molde de `autosservico_concorrencia.py`: duas conexões chamam a captura da mesma pessoa no mesmo dia. Esperado: um `pegou`, um `ja_pegou`, uma linha.
- [ ] **Step 4:** `npm run test:db`. Esperado: FALHA.
- [ ] **Step 5:** Escrever a migração.
- [ ] **Step 6:** `npm run test:db`. Esperado: `PASS: Mercado Premiado: ações que dão e tiram números` e `PASS: dois toques juntos dão um número só`.
- [ ] **Step 7:** Commit `feat(premiado): anúncio, loja, Radar, vendido e captura dão números`.

### Task 3: Indicação e suspeitos no banco

**Files:** Create `supabase/migrations/20270102030000_premiado_indicacao.sql`, `supabase/testes/942_premiado_indicacao.sql`. Modify `supabase/testes/automatizados.py`.

**Interfaces — Consumes:** Tarefas 1 e 2. **Produces:**

```sql
premiado_codigos(usuario_id text pk, codigo text unique check (codigo ~ '^[A-HJ-NP-Z2-9]{7}$'), cliques int default 0, aparelho text, ip inet, criado_em)
premiado_indicacoes(id uuid pk, indicador_id text null, indicado_id text null unique, suspeitas text[] default '{}',
  estado text in ('aguardando_whatsapp','aguardando_acao','valendo','em_analise','recusada'),
  motivo text, decidido_por text, decidido_em timestamptz, criado_em, confirmado_em)
premiado_telefones(resumo text pk, visto_em timestamptz, usado_em timestamptz null)  -- sha256 do número; sem FK: sobrevive à conta
-- visto_em = primeira confirmação conhecida do número, em qualquer conta. Desligado em todas as regiões, nada é guardado;
-- ligar em qualquer uma (gatilho em configuracoes) carrega os já confirmados na mesma transação
-- usado_em = quando o número rendeu uma indicação
premiado_meu_codigo() returns text                       -- authenticated; cria na primeira vez; nulo sem aparelho gravado
premiado_marcar_origem(p_usuario text, p_aparelho text, p_ip inet) returns void      -- service_role
premiado_contar_clique(p_codigo text) returns boolean    -- service_role; false = código não existe ou desligado
premiado_registrar_indicacao(p_usuario text, p_codigo text, p_aparelho text, p_ip inet) returns text  -- service_role
-- 'registrada' | 'ja_tinha' | 'conta_antiga' | 'propria' | 'invalida' | 'desligado'
admin_premiado_indicacoes(p_regiao uuid, p_estado text) returns setof jsonb            -- e_admin
admin_premiado_decidir(p_id uuid, p_aprovar boolean, p_motivo text) returns jsonb       -- e_admin
```

Regras fixadas:
- Conta nova = `perfis.criado_em` há menos de 24 horas. Uma indicação por pessoa, para sempre.
- O crédito sai quando `whatsapp_verificado_em` passa a ter valor (gatilho `after insert or update` em `perfis`) **ou** dentro de `premiado_registrar_indicacao`, se o WhatsApp já estava confirmado.
- Suspeitas: `mesmo_aparelho`, `mesma_internet` (`ip` igual a `premiado_codigos.ip` ou a `perfis.criado_ip` de quem indicou), `muitas_no_dia` (acima de `premiado.indicacoes_dia_alerta`). Com suspeita: estado `em_analise` e números dos dois em `em_analise`.
- WhatsApp repetido: `recusada`, sem números. Repetido = `usado_em` preenchido, ou `visto_em` anterior ao `perfis.criado_em` do indicado (o número já era de outra conta).
- Programa desligado na hora de confirmar o WhatsApp: `recusada`, motivo `programa_desligado`.
- `exigir_acao_real` ligado: `aguardando_acao` até o primeiro anúncio ativo, pedido no Radar ou favorito.
- Decidir só com o período dos números aberto. Depois: erro `55000`, "Este período já fechou.".
- Aprovar põe os números em `valendo`. Recusar põe em `cancelado`. Grava em `logs_atividade`, como as outras decisões do painel.

- [ ] **Step 1: Teste** com um caso para cada regra acima, e mais: indicar a si mesmo devolve `propria`; conta de 25 horas devolve `conta_antiga`; confirmar o WhatsApp dá 5 e 2; trocar de WhatsApp depois não dá de novo; conta apagada e refeita com o mesmo número fica `recusada`, tenha ela vindo de indicação ou não; um número passado por três contas criadas antes rende uma vez só; quem confirma o WhatsApp antes de a indicação ser registrada ganha normalmente; falha dentro do gatilho não impede a confirmação do WhatsApp; quem não é administrador recebe `42501` ao decidir.
- [ ] **Step 2:** `npm run test:db`. Esperado: FALHA.
- [ ] **Step 3:** Escrever a migração.
- [ ] **Step 4:** `npm run test:db`. Esperado: `PASS: Mercado Premiado: indicação, suspeitos e decisão`.
- [ ] **Step 5:** Commit `feat(premiado): indicação com análise de suspeitos`.

### Task 4: Link de indicação e cadastro

**Files:** Create `src/app/i/[codigo]/route.ts`, `src/lib/premiado/regras.ts`, `src/lib/premiado/indicacao.ts`, `tests/premiado-indicacao.test.cjs`. Modify `src/app/completar-perfil/page.tsx` (logo após `garantirPerfil()`), `src/app/robots.ts` (bloquear `/i/`).

**Interfaces — Produces:**

```ts
// regras.ts (sem server-only)
export const CODIGO_INDICACAO = /^[A-HJ-NP-Z2-9]{7}$/;
export type AcaoPremiada = "captura" | "indicou" | "indicado" | "anuncio" | "loja" | "radar" | "vendido";
export const NOME_ACAO: Record<AcaoPremiada, string>;
export function maisProximo(numeros: string[], resultado: string): string | null;
// indicacao.ts (server-only)
export const COOKIE_INDICACAO = "mdr_indicacao";   // 30 dias, httpOnly, lax
export const COOKIE_APARELHO = "mdr_aparelho";     // uuid, 1 ano, httpOnly, lax
export async function registrarIndicacao(userId: string): Promise<void>;  // nunca lança
export async function codigoParaCompartilhar(userId: string): Promise<string | null>;  // grava a origem e devolve o código
```

`codigoParaCompartilhar` é **o único jeito de o site obter o código da pessoa**: cria o cookie do aparelho se faltar, chama `premiado_marcar_origem` com aparelho e IP e só então devolve o código. Só roda em Server Action ou rota, porque página não grava cookie. Sem isso, duas das três suspeitas não funcionam: `perfis.criado_ip` guarda o IP do servidor do site, não o da pessoa. Falha ao gravar a origem devolve `null`: sem origem, sem link.

`GET /i/[codigo]`: aceita minúsculas; conta o clique; grava os dois cookies e responde 307 para `/mercado-premiado?convite=1`. Código inválido ou programa desligado: 307 para `/`, sem cookie. Prévia do WhatsApp e outros robôs (`user-agent` com `bot|crawler|spider|preview|WhatsApp|facebookexternalhit`) redirecionam sem contar.

- [ ] **Step 1: Teste** com `carregar.cjs`: cada saída da rota; `registrarIndicacao` sem cookie não chama o banco; com erro do banco não lança; `maisProximo(["00010","00020"],"00015") === "00020"`; `maisProximo(["99999"],"00000") === "99999"`; `maisProximo([],"12345") === null`.
- [ ] **Step 2:** `node --test tests/premiado-indicacao.test.cjs`. Esperado: FALHA.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Mesmo comando. Esperado: PASSA.
- [ ] **Step 5:** Commit `feat(premiado): link de indicação`.

### Task 5: Painel do Mercado Premiado

**Files:** Create `src/app/admin/premiado/page.tsx`, `actions.ts`, `formularios.tsx`, `tests/admin-premiado.test.cjs`. Modify `src/app/admin/configuracoes/page.tsx` (link em "Comercial e catálogo"), `src/lib/admin/hoje.ts` (suspeitos esperando), `supabase/migrations/20270102030000_premiado_indicacao.sql` (função do resumo).

**Interfaces — Consumes:** Tarefas 1 a 3, `exigirAdmin`, `FormConfig`, `Aviso`, `Cartao`, `Numero`, `Titulo`, `useConfirmar`. **Produces:**

```sql
admin_premiado_resumo(p_regiao uuid, p_edicao uuid default null) returns jsonb  -- e_admin
-- {edicao, participantes, numeros, em_analise, cliques, confirmados, por_participante, por_acao:[{acao,numeros,pessoas}]}
```
```ts
export async function salvarPremio(estado: unknown, form: FormData): Promise<{ ok?: string; erro?: string }>;
export async function decidirIndicacao(id: string, aprovar: boolean, motivo: string): Promise<{ ok?: string; erro?: string }>;
```

Abas, nesta ordem: **Período** (região, fechamento, prêmio, loja, foto, os números da seção 6 da spec), **Suspeitos** (nomes, motivo em palavras, aprovar ou recusar), **Regras** (todas as chaves `premiado.*`, com o botão de ligar no topo). Ligar pede confirmação com `useConfirmar`: "Ligar o Mercado Premiado em {região}? Os números começam a valer agora e aparecem no site." Prêmio só muda com o período aberto. Foto do prêmio usa o envio já existente do painel.

- [ ] **Step 1: Teste:** quem não é administrador não abre nem executa as ações; prêmio sem título recusado; decisão com período fechado mostra "Este período já fechou."; a página a 360 px não tem rolagem lateral (molde: `admin-destaques-mobile.test.cjs`).
- [ ] **Step 2:** `node --test tests/admin-premiado.test.cjs`. Esperado: FALHA.
- [ ] **Step 3:** Implementar função, ações e tela.
- [ ] **Step 4:** `npm test && npm run test:db && npm run design:conferir`. Esperado: tudo passa.
- [ ] **Step 5:** Commit `feat(premiado): painel com período, suspeitos e regras`.

---

> **Parte 1 pronta em 01/01/2027**, no ramo local `mercado-premiado`, revisada e com todos os testes passando. Nada publicado. Para as próximas partes:
>
> - **Tarefa 6:** o código do link só sai por `codigoParaCompartilhar`, e é nulo para quem não confirmou o WhatsApp. `numero` da captura pode trazer vários, separados por vírgula.
> - **Tarefa 7 (feita):** `PAGINA_PUBLICA_PRONTA` (`src/lib/premiado/regras.ts`) virou `true`. A trava `SORTEIO_PRONTO`, que impedia ligar sem sorteio, saiu na Tarefa 8. A página abre bem com o programa desligado, porque robôs chegam lá.
> - **Tarefa 8 (feita):** sorteio pronto e sem trava no código: o programa nasce desligado e quem liga é o administrador. `premiado_participa` é conferida na prévia e de novo na confirmação. A rotina busca o resultado a cada 30 minutos, só com lista esperando.
> - **Tarefa 10 (feita, migração `20270102070000`):** limpar `premiado_falhas` (90 dias e conta apagada) e `premiado_codigos` de conta anonimizada. Incluir `premiado_falhas.usuario_id`, `premiado_edicoes.confirmado_por` e `premiado_edicoes.resultado_digitado_por` na troca de ID do Clerk. A política precisa citar os dois cookies, a comparação de aparelho e internet e o resumo do WhatsApp.
> - **Publicação:** cópia do banco terminada, as seis migrações (`20270102010000` a `20270102030000`, `20270102050000`, `20270102060000` e `20270102070000`) na ordem, depois o site e, **só com o site novo no ar**, a `20270102040000` (dúvidas e regulamento): antes disso, a Ajuda antiga mostraria o assunto com links para uma página que não existe. O site novo funciona sem ela. Para voltar o site à versão anterior, ocultar antes o assunto "Mercado Premiado" em `/admin/textos`, aba Ajuda. Até o site novo entrar, e em qualquer volta de versão, não abrir `/admin/configuracoes?grupo=premiado`: o painel antigo liga o programa sem as telas dele. A `20270102050000` não muda o site que está no ar: a rotina só chama a rota nova com lista esperando resultado. Ligar em hora calma.
> - **Decisões do Raniel antes de ligar:** limite contra anúncios repetidos (publicar, vender ou pausar e repetir rende sem teto); números de anúncio recusado pela equipe depois de denúncia; loja apagada e recomeçada no mesmo período rende 1 por anúncio, não 5.

## Parte 2 · Telas do usuário

### Task 6: Meus números, faixa do Início e aviso ao ganhar

**Files:** Modify primeiro `DESIGN.md` (seção 9: `FaixaPremiado`, `AvisoNumeros`). Create `src/lib/dados/premiado.ts`, `src/app/(conta)/minha-conta/numeros/page.tsx` e `actions.ts`, `src/components/premiado/{faixa-premiado,aviso-numeros,ultimo-sorteio,link-indicacao}.tsx`, `tests/premiado-telas.test.cjs`. Modify `src/lib/rotas.ts` (`LINK_NUMEROS`, `LINK_PREMIADO`), `src/app/(conta)/minha-conta/page.tsx` (primeiro item de "Compras e avisos"), `src/app/(publico)/page.tsx` (faixa entre a busca e o título), `src/app/api/notificacoes/resumo/route.ts`, `src/hooks/use-contagem.ts`, `src/components/conta/sino-avisos.tsx`.

**Interfaces — Produces:**

```ts
export type ResumoPremiado = { ligado: boolean; fechaEm: string | null; premio: { titulo: string; texto: string | null; foto: string | null; loja: { nome: string; slug: string } | null } | null;
  ultimo: { numeroLoteria: string; numeroGanhador: string | null; nome: string | null; cidade: string | null; foto: string | null; extracaoEm: string; vizinhos: string[] /* os 10 números mais próximos */ } | null };
export const resumoPremiado: (regiaoId: string) => Promise<ResumoPremiado>;      // erro = { ligado: false, ... }
export const meusNumeros: () => Promise<MeusNumeros | null>;                     // null = falha de leitura
export async function pegarNumero(): Promise<{ ok: true; numero: string } | { ok: false; aviso: string }>;
```

- **Meus números**, de cima para baixo: total e fechamento ("Você tem 12 números · a lista fecha sexta, 5 de fevereiro"), botão laranja "Pegar meu número" (fora do dia: texto "Volte na sexta para pegar outro"), `LinkIndicacao` (botão do sistema de compartilhar, copiar e QR com o pacote `qrcode` já instalado), números agrupados por ação com "Em análise" escrito, `UltimoSorteio`, links para regras e regulamento. Lista vazia usa `Vazio`.
- `LinkIndicacao` recebe o código por uma Server Action que usa `codigoParaCompartilhar`. Nenhuma tela lê `premiado_meu_codigo` direto; um teste procura por isso em `src/`. Código nulo mostra "Confirme seu WhatsApp para indicar amigos" ou "Tente de novo", conforme o caso.
- `pegarNumero` também chama `premiado_marcar_origem`, com o cookie do aparelho e o IP, e cria o cookie se faltar.
- **Faixa:** uma linha, 44 px, fundo `selecao`, sem laranja, inteira tocável. Com conta: "12 números da sorte · fecha em 5 dias". Visitante: "Ganhe números e concorra a {prêmio}" → `/mercado-premiado`. Sem prêmio: "Participe do Mercado Premiado".
- **Aviso ao ganhar:** `/api/notificacoes/resumo` passa a devolver também `numerosNovos` (não vistos). `useContagem` continua validando só `naoLidas`. `AvisoNumeros`, montado junto do sino, usa o Toast do Base UI, diz "Você ganhou {n} número(s) da sorte", com link "Ver", e chama `premiado_marcar_vistos` quando aparece. Depois de publicar, vender, pedir ou pegar número, disparar o evento `olaki:avisos` para não esperar um minuto.

- [ ] **Step 1: Teste:** desligado, não há faixa, item na conta nem página (`notFound`); os sete resultados da captura viram texto em português; falha de leitura mostra "Tentar de novo" e não "0 números"; singular e plural; resposta sem `numerosNovos` não quebra o sino.
- [ ] **Step 2:** `node --test tests/premiado-telas.test.cjs`. Esperado: FALHA.
- [ ] **Step 3:** Mudar o `DESIGN.md` e depois implementar.
- [ ] **Step 4:** `npm test && npm run design:conferir`. Esperado: passa. Conferir as telas a 360 px e a 200% de ampliação.
- [ ] **Step 5:** Commit `feat(premiado): meus números, faixa no Início e aviso ao ganhar`.

### Task 7: Página explicativa, dúvidas e regulamento

**Files:** Create `src/app/(publico)/mercado-premiado/page.tsx`, `regulamento/page.tsx`, `src/components/premiado/simulador.tsx`, `supabase/migrations/20270102040000_premiado_regulamento_ajuda.sql`, `supabase/testes/943_premiado_regulamento.sql`, `docs/preparacao-piloto/regulamento-premiado.md`, `tests/premiado-pagina.test.cjs`. Modify `src/lib/tipos-paginas.ts`, `src/components/paginas/pagina-documento.tsx`, `src/app/admin/textos/page.tsx` e `actions.ts`, `src/app/sitemap.ts`, `src/components/paginas/rodape-inicio.tsx`.

**Interfaces — Consumes:** `maisProximo`, `NOME_ACAO`, `resumoPremiado`, `UltimoSorteio`. **Produces:** `TipoDocumento = "termos" | "privacidade" | "premiado"`.

- **Migração:** aceitar `premiado` no `check` de `documentos_legais` e em `publicar_documento_legal`. **`termos_pendentes()` passa a filtrar `tipo in ('termos','privacidade')`**: sem isso, publicar o regulamento pediria aceite ao site inteiro. Categoria de ajuda `premiado` ("Mercado Premiado") com as perguntas abaixo.
- **Página:** prêmio do período; 3 passos com ícones Lucide ("Faça algo no site", "Junte números", "Confira o resultado"); tabela de ações com os valores do painel, sem as ações com quantidade 0; simulador; último sorteio; dúvidas em `details`; botão laranja "Participar" (com conta: "Ver meus números"). Com `?convite=1` e sem conta: "Seu amigo te convidou. Crie a conta, confirme o WhatsApp e ganhe {n} números."
- **Simulador:** a pessoa digita 5 dígitos (`inputMode="numeric"`) e vê, entre 6 números de exemplo, qual ganharia e a distância. Etiqueta "Exemplo". Com menos de 5 dígitos, não mostra ganhador.
- **Perguntas:** Como ganho números? · Quando posso pegar o número do dia? · Quando a lista fecha? · Como sai o ganhador? · E se dois números ficarem à mesma distância? · Por que meu número está em análise? · Meu amigo entrou e não ganhei. Por quê? · Apaguei um anúncio. Perco os números? · Os números passam para o próximo mês? · Como recebo o prêmio?
- **Regulamento:** rascunho completo no arquivo `.md`, com as regras das seções 2, 3 e 5 da spec. Quem publica é o Raniel, no painel. Sem versão publicada, a página diz "O regulamento será publicado antes do início."

- [ ] **Step 1: Testes.** SQL: com regulamento publicado, `termos_pendentes()` de quem já aceitou os termos continua vazio. Tela: valor 0 some da tabela; o texto muda com a configuração; simulador com `"00015"` e empate mostra o maior; a página não contém "Pix" nem "dinheiro".
- [ ] **Step 2:** Rodar os dois. Esperado: FALHA.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test && npm run test:db && npm run design:conferir`. Esperado: passa.
- [ ] **Step 5:** Commit `feat(premiado): página explicativa, dúvidas e regulamento`.

---

## Parte 3 · Sorteio

### Task 8: Resultado, ganhador e confirmação

**Files:** Create `supabase/migrations/20270102050000_premiado_sorteio.sql`, `supabase/testes/944_premiado_sorteio.sql`, `src/lib/premiado/loteria.ts`, `src/app/api/interno/premiado/route.ts`, `src/app/admin/premiado/sorteio.tsx`, `tests/premiado-loteria.test.cjs`. Modify `src/app/admin/premiado/page.tsx` e `actions.ts`, `src/lib/admin/hoje.ts`.

**Interfaces — Produces:**

```ts
export type Extracao = { concurso: number; data: string /* AAAA-MM-DD */; numero: string /* 5 dígitos */ };
export function lerExtracao(json: unknown): Extracao | null;
export async function primeiraExtracaoDepois(fechamento: string /* data da sexta */, buscar?: typeof fetch): Promise<Extracao | null>;
```
```sql
premiado_esperando_resultado() returns table(edicao_id uuid, sexta date)                     -- service_role
premiado_guardar_resultado(p_edicao uuid, p_concurso int, p_data date, p_numero text) returns boolean -- service_role; não sobrescreve
admin_premiado_digitar_resultado(p_edicao uuid, p_concurso int, p_data date, p_numero text, p_resultado_visto jsonb) returns void -- e_admin; só antes de confirmar, e só se o resultado ainda é o que a pessoa viu
admin_premiado_previa(p_edicao uuid) returns jsonb       -- e_admin: {numero_loteria, ganhador:{numero,nome,cidade}, vizinhos:[10], total_numeros, total_pessoas}
admin_premiado_confirmar(p_edicao uuid, p_numero_visto text, p_resultado_visto jsonb) returns text  -- 'confirmada' | 'sem_ganhador'
admin_premiado_entrega(p_edicao uuid, p_entregue boolean, p_foto text, p_autorizada boolean) returns jsonb
```

Regras fixadas:
- Fonte: `https://servicebus2.caixa.gov.br/portaldeloterias/api/federal` e `/federal/{concurso}`. Formato visto em 01/01/2027: `numero` inteiro, `dataApuracao` `"23/12/2026"`, `listaDezenas[0]` `"033701"` (1º prêmio). Aceitar só `^0\d{5}$` ou `^\d{5}$`; outro formato devolve `null`.
- `primeiraExtracaoDepois`: parte do concurso mais novo e volta, no máximo 12, até a menor data **maior** que a sexta do fechamento. Prazo de 8 s por pedido. Concurso faltando no meio devolve `null`, para não escolher a extração errada.
- Concorrem: `estado = 'valendo'`, `usuario_id` preenchido e `premiado_participa`. Ganhador: `order by abs(numero::int - resultado::int), numero desc limit 1`.
- Confirmar trava o período com `for update`, recalcula e compara com `p_numero_visto`; se mudou, erro `40001`, "O resultado mudou. Confira de novo.". Grava nome (`mensagem_primeiro_nome`), cidade e totais. Depois disso o resultado não muda.
- Ganhador recebe `notificar` ("Você ganhou o Mercado Premiado!"). Os outros participantes recebem "Saiu o resultado".
- Rotina: `pg_cron` `olaki-premiado`, a cada 30 minutos, função `premiado_disparar()` no molde de `categorizacao_ia_disparar` (`20261203032000`: endereço do cofre, trocando `/loja-ia` por `/premiado`), só quando há período esperando ou aviso a enviar. A rota exige `segredoModeracaoConfere`.
- Painel: aba **Sorteio**, com estado, resultado, prévia, os 10 números mais próximos, botão "Confirmar ganhador" com `useConfirmar` e campo para digitar quando a busca falha. Contato do ganhador: link para a ficha em `/admin/usuarios`. Página pública mostra os 10 mais próximos, só os números.

- [ ] **Step 1: Teste da leitura,** com respostas simuladas: formato bom vira `{concurso:6128,data:"2026-12-23",numero:"33701"}`; fechamento `2026-10-30` com extrações em 28/10 e 01/11 escolhe 01/11; fechamento `2026-12-18` escolhe 19/12 (sábado); extração com data igual à do fechamento é ignorada; HTML, prazo estourado e `"133701"` devolvem `null`.
- [ ] **Step 2: Teste do banco:** mais próximo acima e abaixo; empate dá o maior; `em_analise` e `cancelado` não ganham; conta apagada não ganha; zero participantes dá `sem_ganhador`; período aberto não confirma; confirmar duas vezes não muda nada; `premiado_guardar_resultado` não sobrescreve; número visto diferente recusa.
- [ ] **Step 3:** Rodar os dois. Esperado: FALHA.
- [ ] **Step 4:** Implementar e tirar a trava `SORTEIO_PRONTO`. Até aqui o painel recusa ligar o programa.
- [ ] **Step 5:** `npm test && npm run test:db`. Esperado: passa.
- [ ] **Step 6:** Commit `feat(premiado): sorteio pela Loteria Federal com confirmação`.

---

## Parte 4 · Avisos

### Task 9: Lembrete no sino e no celular

**Files:** Create `supabase/migrations/20270102060000_premiado_avisos.sql`, `supabase/testes/945_premiado_avisos.sql`, `public/sw.js`, `src/lib/premiado/push.ts`, `src/components/premiado/ligar-lembrete.tsx`, `src/app/api/premiado/aviso/route.ts`, `tests/premiado-push.test.cjs`. Modify `src/app/api/interno/premiado/route.ts`, `src/app/(conta)/minha-conta/numeros/page.tsx`, `src/lib/dados/radar.ts` (nome do aviso), `docs/runbooks/publicar.md` (chaves novas).

**Interfaces — Produces:**

```sql
premiado_aparelhos(id uuid pk, usuario_id text -> perfis on delete cascade, endpoint text unique, ultimo_envio date, falhas int default 0, criado_em)
premiado_salvar_aparelho(p_endpoint text) returns void     -- authenticated; no máximo 5 por pessoa
premiado_tirar_aparelho(p_endpoint text) returns void      -- authenticated
premiado_lembretes_pegar(p_limite int default 200) returns table(id uuid, endpoint text)   -- service_role; marca ultimo_envio
premiado_lembrete_resultado(p_id uuid, p_ok boolean, p_apagar boolean) returns void        -- service_role
premiado_lembrar_sino() returns integer                                                    -- service_role
```
```ts
export async function enviarPush(endpoint: string, chaves: { publica: string; privada: string; contato: string }): Promise<"ok" | "apagar" | "falha">;
```

Regras fixadas:
- **Sem conteúdo no envio:** só VAPID (ES256 com WebCrypto), sem pacote e sem criptografia de mensagem. Ao receber, `sw.js` busca `/api/premiado/aviso`, público e sem dado pessoal, que devolve `{titulo, texto, link}` do dia. Se a busca falhar, mostra "Mercado Premiado" e "Hoje é dia de pegar seu número da sorte.". Sempre mostrar algo, porque o iPhone cancela a inscrição de quem recebe e não mostra.
- `endpoint` aceito só com `https` e host terminado em `googleapis.com`, `mozilla.com`, `windows.com` ou `push.apple.com`. Sem isso, a rota viraria um meio de chamar qualquer endereço.
- Lembrete só nos dias de `premiado.dias_captura`, das 9h às 11h, uma vez por dia, para quem ainda não pegou. 404 e 410 apagam o aparelho. Cinco falhas seguidas também.
- Sino: tipo `premiado_lembrete`, chave `premiado:lembrete:<data>`, respeitando `preferencias_avisos`. Acrescentar o tipo a `radar.avisos_escolha`.
- `LigarLembrete` pede permissão só depois do toque. No iPhone fora da tela inicial, ensina a instalar em vez de mostrar um botão que não funciona. Permissão negada: explica onde religar.
- Chaves: `PREMIADO_VAPID_PUBLICA`, `PREMIADO_VAPID_PRIVADA`. Sem elas, o botão não aparece e a rotina não envia. O `sw.js` não guarda páginas em cache.

- [ ] **Step 1: Testes:** host fora da lista recusado no banco e na rota; 410 apaga; 500 conta falha; sem chave não envia; terça não lembra; quem já pegou não recebe; segunda chamada no dia não repete; cabeçalho `Authorization` no formato `vapid t=...,k=...` com assinatura conferida pela chave pública.
- [ ] **Step 2:** Rodar. Esperado: FALHA.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test && npm run test:db && npm run design:conferir`. Esperado: passa.
- [ ] **Step 5:** Commit `feat(premiado): lembrete no sino e no celular`.

### Task 10: Dados da pessoa e conferência final

**Files:** Modify `src/app/(conta)/minha-conta/privacidade/baixar/route.ts`, `src/lib/conta-exclusao.ts` (conta anonimizada perde a linha de `premiado_codigos` e o ID em `premiado_falhas`), `tests/exportacao-dados.test.cjs`, `supabase/testes/jornadas.py`. Create `docs/auditoria/mercado-premiado-2027-01.md`, `docs/preparacao-piloto/privacidade-trecho-premiado.md`.

- [ ] **Step 1: Teste:** "baixar meus dados" traz números, código e indicações da pessoa, sem nome nem id de quem foi indicado.
- [ ] **Step 2:** Implementar a exportação. Conta apagada: números do período aberto deixam de concorrer; vencedor já publicado mantém só primeiro nome e cidade.
- [ ] **Step 3: Jornada completa** com dados fictícios: A liga o link → B entra, confirma o WhatsApp → A tem 5 e B tem 2 → B anuncia e ganha 5 → a lista fecha → resultado simulado → prévia → confirmação → A vê o vencedor em Meus números.
- [ ] **Step 4:** Rodar tudo: `npm run typecheck && npm run lint && npm run design:conferir && npm run classes:conferir && npm test && npm run test:db && npm run test:jornadas`. Esperado: zero falhas.
- [ ] **Step 5:** Conferir no navegador, a 360 px, as 6 telas novas e o checklist do fim de `docs/USABILIDADE.md`, com o programa ligado e desligado.
- [ ] **Step 6:** Escrever no relatório o que passou, o que não deu para testar (notificação em celular real, Caixa vista de dentro da Cloudflare) e o trecho novo da política (aparelho, internet e indicação). Commit `docs(premiado): relatório e trecho de privacidade`.
- [ ] **Step 7: Parar.** Publicar pede "sim" em cada passo: cópia do banco, 6 migrações, chaves, envio do ramo, site a 0%, site a 100% e, por último, ligar o programa.
