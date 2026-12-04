# Início, parte 1b — atalhos de categoria — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No Início, o menu "Categorias" dá lugar à fileira de atalhos de categoria logo abaixo da busca.

**Architecture:** A fileira é a peça oficial `FaixaCategorias` (existe desde a onda 2 e nunca foi usada). Recebe a mesma árvore de categorias que o menu recebia. "Criar anúncio" sai da faixa da pergunta e vai para a linha do título "Anúncios em {lugar}". Nenhuma peça nova, nenhuma consulta nova.

**Tech Stack:** Next.js 15 (componente de servidor), Tailwind 4 com os tokens do `DESIGN.md`, testes em `node --test` com `tests/carregar.cjs`.

**Spec:** [docs/design-novo-frontend/05-direcao-escolhida.md](../../design-novo-frontend/05-direcao-escolhida.md), seção 6, parte 1b. Parte anterior: [2026-12-04-inicio-pergunta-1a.md](2026-12-04-inicio-pergunta-1a.md).

## Global Constraints

As mesmas da parte 1a. As que pesam aqui:

- Uma lista de categorias só por tela, e sempre `<FaixaCategorias />`.
- Um botão laranja por tela (a regra do laranja no tablet e no computador é a parte 1c; esta parte não aumenta nem diminui o número de laranjas).
- A ordem na tela é a mesma do teclado.
- Regra que muda: primeiro o `DESIGN.md`, depois o código.
- Nada de commit, push, merge ou publicação sem o pedido do Raniel no chat.

## Decisões desta parte

| Assunto | Decisão | Por quê |
|---|---|---|
| Peça de categorias | `FaixaCategorias`, e não os `Chip` da variante 4 | É a regra do projeto (`AGENTS.md`). A peça já rola para o lado, tem ícone com nome e a saída "Todas" |
| Lugar de "Criar anúncio" | Na linha do título "Anúncios em {lugar}", à direita | Sem o menu, o botão ficaria sozinho numa linha logo abaixo da busca e pareceria o botão de buscar. A faixa da pergunta fica só com pergunta, busca e atalhos, como na variante 4 |
| Radar na lateral | **Fica onde está** | A direção dizia "sai da lateral", mas a chamada do Radar no Início é um bloco que o painel admin liga, desliga e escreve. Tirar mataria esse bloco. Não é troca de desenho, é decisão de negócio do Raniel |
| Arquivo `menu-categorias-inicio.tsx` | Fica no projeto, sem uso | Apagar arquivo pede o "sim" do Raniel |

## Checklist de uma região (ui-consistency)

Cobre **a faixa da pergunta e a linha do título dos anúncios**. Não contei o resto da página.

| Posição | Como fica | O que decidiu |
|---|---|---|
| Lista de categorias | `<FaixaCategorias arvore={categorias} soComAnuncios={!!totais} />`, direto abaixo da busca | Peça oficial; não existe outra no projeto para essa posição (o menu era a única usada, e só no Início) |
| Linha do título dos anúncios | `flex items-start justify-between gap-3`; à esquerda (`min-w-0 flex-1`) o `h2` e a contagem; à direita `<CriarAnuncioInicio />` | Peça já usada; o `h2` e a contagem mantêm as classes de hoje |
| Contagem de anúncios | `text-legenda text-texto-suave`, abaixo do `h2` | Mesmas classes de hoje; só muda de lado |

## Review Focus

1. Nenhuma categoria (banco fora do ar): a `FaixaCategorias` devolve nada; a faixa da pergunta não pode ficar com espaço sobrando nem quebrar.
2. Cidade de nome comprido em 320 a 360 px: o título quebra em duas linhas e "Criar anúncio" continua à direita, sem rolagem lateral.
3. Região sem anúncio: a contagem some; o botão continua alinhado.
4. A folha "Todas" abre e mostra as categorias (peça `TodasCategorias`, nunca usada no Início até hoje).
5. Painel admin: blocos e textos continuam valendo (testes existentes).

Os itens 1, 3 e 5 ganham ou já têm teste na Task 2; os itens 2 e 4 são conferidos no navegador na Task 3.

---

### Task 1: Regra primeiro — `DESIGN.md`

**Files:**
- Modify: `DESIGN.md` (seção 9, item "Pergunta do Início")

- [ ] **Step 1:** No item "Pergunta do Início", trocar a frase que começa em "Logo abaixo da busca, em todas as larguras" e a frase seguinte (a do controle de categorias abaixo de 360 px) por:

```markdown
Logo abaixo da busca fica a `FaixaCategorias`, a única lista de categorias da tela. "Criar anúncio" em laranja fica à direita do título "Anúncios em {lugar}".
```

### Task 2: Atalhos no lugar do menu

**Files:**
- Modify: `src/app/(publico)/page.tsx` (import, faixa da pergunta, linha do título)
- Test: `tests/fluxo.test.cjs`

**Interfaces:**
- Consumes: `FaixaCategorias({ arvore: CategoriaLeve[], soComAnuncios: boolean, className?: string })`; `CriarAnuncioInicio()`.
- Produces: nada que outra tarefa use.

- [ ] **Step 1: Escrever os testes que falham.** Em `tests/fluxo.test.cjs`:

No teste "início abre com a pergunta…", a última linha passa a ser:

```js
assert.ok(html.indexOf('action="/busca"') < html.indexOf('<nav aria-label="Categorias"'));
assert.ok(html.indexOf('<nav aria-label="Categorias"') < html.indexOf('id="titulo-inicio"'));
```

No teste "início apresenta região, busca GET acessível e destinos das categorias", a linha do `<details…` sai e entram:

```js
assert.equal((html.match(/<nav aria-label="Categorias"/g) ?? []).length, 1);
assert.doesNotMatch(html, /aria-label="Categorias de anúncios"/);
for (const href of ['/c/veiculos', '/c/pet']) assert.ok(html.includes(`href="${href}"`));
assert.match(html, />Todas</);
```

(A linha que conferia `'/c/veiculos', '/c/pet', '/categorias'` sai: `/categorias` deixava de ser link e vira a folha "Todas".)

A função `inicio()` do teste ganha a opção `categorias = CATEGORIAS`, usada em `listarCategorias`. Novo teste, logo depois:

```js
test('início sem categorias não mostra a fileira e mantém pergunta e busca', async () => {
  const html = await htmlInicio({ categorias: [] });
  assert.doesNotMatch(html, /<nav aria-label="Categorias"/);
  assert.match(html, /<h1[^>]*>O que você procura\?<\/h1>/);
  assert.match(html, /<form[^>]*role="search"[^>]*action="\/busca"/);
});
```

No teste "início mantém Criar anúncio na barra…", acrescentar que o botão fica na linha do título:

```js
assert.ok(html.indexOf('id="titulo-inicio"') < html.indexOf('href="/anunciar"'));
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/fluxo.test.cjs`
Expected: FAIL nos testes mexidos (ainda existe o menu `details`; `/anunciar` vem antes de `titulo-inicio`).

- [ ] **Step 3: Mudar `src/app/(publico)/page.tsx`**

- Trocar o import de `MenuCategoriasInicio` pelo de `FaixaCategorias` (`@/components/categorias/faixa-categorias`).
- Na faixa da pergunta, o bloco `flex flex-col gap-2` passa a ter a busca e, abaixo, `<FaixaCategorias arvore={categorias} soComAnuncios={!!totais} />`. A linha com o menu e "Criar anúncio" sai.
- A linha do título vira `flex items-start justify-between gap-3`: à esquerda um `div` `min-w-0 flex-1` com o `h2` (igual) e a contagem logo abaixo; à direita `<CriarAnuncioInicio />`.

- [ ] **Step 4: Rodar e ver passar**

Run: `node --test tests/fluxo.test.cjs`
Expected: PASS em todos.

- [ ] **Step 5: Conferências do projeto**

Run: `npm run -s typecheck` → sem erro.
Run: `node_modules/.bin/eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx "src/app/(publico)/page.tsx" "src/app/demo/design/inicio-topo/page.tsx"` → sem erro.
Run: `npm run -s design:conferir` → 0 erro; avisos antigos não aumentam (34).
Run: `npm test` → todos passam.

### Task 3: Ver na tela e revisão independente

- [ ] **Step 1:** Atualizar o retrato `src/app/demo/design/inicio-topo/page.tsx` com a mesma faixa e a linha do título (dados de exemplo).
- [ ] **Step 2:** Medir em 320, 360, 768 e 1280 px: sem rolagem lateral da página (a fileira rola por dentro); nenhuma letra abaixo de 12 px; alvos de 44 px; um laranja; ordem do teclado igual à da tela; folha "Todas" abre.
- [ ] **Step 3:** Revisão por outro agente (`ui-consistency:verifying`) com o checklist acima.

---

## Feito em 04/12/2026 — e o que a revisão mudou

As três tarefas foram feitas. **Nada foi salvo no Git ainda** (sem commit); nada foi publicado.

O que a tela e a revisão independente mostraram, e o que mudou por causa disso:

| Achado | O que foi feito |
|---|---|
| Na fileira, nome comprido quebrava no meio da palavra ("Eletrodom/ésticos") | Em `faixa-categorias.tsx`: sai `hyphens-auto break-words`; o item cresce com o nome até 96 px (`max-w-24`) e nunca fica menor que a palavra mais comprida (`min-w-min`). O piso de 72 px passou para o `li` |
| Nomes de três palavras do banco ("Celulares e telefonia", "Animais de estimação", "TV, áudio e foto") eram cortados com 72 px | Mesmo ajuste acima. Conferido com esses nomes em 320, 360, 768 e 1280 px: todos em até duas linhas, nenhum cortado |
| Passar o mouse num atalho não mudava nada (`hover:bg-cartao` sobre fundo já branco) | Trocado por `hover:bg-fundo` |
| Campo de busca da folha "Todas" tinha 40 px de altura (`h-10`; o mínimo é 44) | Em `todas-categorias.tsx`: `h-toque!`, igual à busca de categorias do "Anunciar" (`escolha-categoria.tsx`). Só tirar o `h-10` não bastava (ficou com 24 px); medido depois: 44 px, letra de 16 px |
| Título com cidade de nome muito comprido podia empurrar "Criar anúncio" para fora | `[overflow-wrap:anywhere]` no `h2` (página e retrato) |
| O teste só conferia que `/anunciar` vinha depois do título, em qualquer lugar | O teste agora exige que "Criar anúncio" seja o vizinho logo depois do bloco do título |

Conferências finais: `node --test tests/fluxo.test.cjs` 43 de 43; `npm test` 999 de 999; `typecheck` e lint dos arquivos mexidos sem erro; `design:conferir` com 0 erro e os mesmos 34 avisos antigos. Na tela (retrato `/demo/design/inicio-topo`): sem rolagem lateral em 320, 360, 768 e 1280 px; "Criar anúncio" com 44 px de altura; folha "Todas" abre com 14 categorias.

O que **não** foi conferido: o Início de verdade com o banco e com o cabeçalho (esta cópia não tem banco nem chaves). O retrato copia só a região de cima.

Ficou para depois:

- `src/components/categorias/menu-categorias-inicio.tsx` não é mais usado por ninguém. Apagar pede o "sim" do Raniel.
- A regra do laranja no tablet e no computador (cabeçalho "Anunciar" + "Criar anúncio" = dois laranjas) e em `/busca` é a parte 1c.
- A revisão também apontou o texto das linhas 376 e 396 do `DESIGN.md` (histórico e nota do estado ativo). Não mexi: não muda a tela.
