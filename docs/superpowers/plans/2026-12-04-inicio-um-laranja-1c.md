# Início, parte 1c — um laranja no tablet e no computador — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No Início, do tablet para cima, só o atalho do cabeçalho fica laranja; "Criar anúncio" vira botão branco (secundário).

**Architecture:** A peça `CriarAnuncioInicio` passa a desenhar dois botões oficiais para o mesmo destino: o principal (laranja), que só aparece abaixo de 768 px, e o secundário, que só aparece de 768 px para cima. Nenhum estilo de botão é escrito à mão: cada largura usa uma variante que já existe em `button-variants.ts`.

**Tech Stack:** Next.js 15, Tailwind 4 com os tokens do `DESIGN.md`, testes em `node --test` com `tests/carregar.cjs`.

**Spec:** [docs/design-novo-frontend/05-direcao-escolhida.md](../../design-novo-frontend/05-direcao-escolhida.md), seção 6, parte 1c. Decisão do Raniel no chat em 04/12/2026: **"Só o do cabeçalho"**. Parte anterior: [2026-12-04-inicio-atalhos-1b.md](2026-12-04-inicio-atalhos-1b.md).

## Global Constraints

- Um botão laranja por tela (`DESIGN.md`, "Um Laranja").
- Estilo de botão mora em `src/components/ui/button-variants.ts`; nada de cor escrita à mão na peça da página.
- Alvo de toque de 44 px nas duas larguras.
- Regra que muda: primeiro o `DESIGN.md`, depois o código.
- Nada de commit, push, merge ou publicação sem o pedido do Raniel no chat.

## O que a parte 1c era e o que sobrou dela

A direção dizia: "menu de cinco destinos no topo, no tablet e no computador; 'Anunciar' do topo some no celular". Lendo `src/components/ui/cabecalho-publico.tsx`:

| Item da direção | Como o site já está | Decisão |
|---|---|---|
| "Anunciar" do topo some no celular | Já some: o `nav` do cabeçalho é `hidden md:flex` | Nada a fazer |
| Radar, Anunciar e Conta no topo | Já estão, de 768 px para cima | Nada a fazer |
| "Início" no topo | É o logo (link para `/`, com nome acessível "página inicial") | Não acrescentei link escrito "Início": repetiria o logo e apertaria o cabeçalho em 768 px |
| "Buscar" no topo | É o campo de busca do cabeçalho (some quando a página tem busca própria) | Não acrescentei link "Buscar": o campo já é a busca |
| Um laranja só | No Início, de 768 px para cima, há dois: atalho do cabeçalho e "Criar anúncio" | **É o que esta parte faz** |

Fora desta parte, e dito ao Raniel: o cabeçalho não marca "você está aqui" (por exemplo, Radar em destaque quando se está no Radar), e outras telas públicas com botão laranja próprio (a busca sem resultado, com "Pedir no Radar") também ficam com dois laranjas de 768 px para cima. Não contei quantas são.

## Decisões desta parte

| Assunto | Decisão | Por quê |
|---|---|---|
| Qual fica laranja de 768 px para cima | O atalho do cabeçalho | Decisão do Raniel. Ele aparece em todas as telas públicas |
| Celular | Não muda: "Criar anúncio" continua laranja | Ali o "+ Anunciar" da barra de baixo já perde o laranja nas telas de comprador (`globals.css`) |
| Como trocar a cor por largura | Dois `Botao` (principal `md:hidden`, secundário `hidden md:inline-flex`) | A outra saída era sobrescrever as cores do principal com classes `md:` na peça da página, copiando à mão o estilo do secundário. O projeto proíbe estilo de botão fora de `button-variants.ts` |
| Quem tem loja | O atalho do cabeçalho vira "Minha loja" (laranja) e "Criar anúncio" continua na página, branco | Não muda o que o cabeçalho já faz |

## Checklist de uma região (ui-consistency)

Cobre **só o botão "Criar anúncio" da linha do título do Início**. Não contei o resto da página nem as outras telas.

| Posição | Como fica | O que decidiu |
|---|---|---|
| "Criar anúncio", abaixo de 768 px | `Botao` principal, tamanho `toque`, `md:hidden` | Como já era |
| "Criar anúncio", de 768 px para cima | `Botao` secundário, tamanho `toque`, `hidden md:inline-flex` | Decisão do Raniel; variante oficial |

## Review Focus

1. Só um dos dois botões aparece e recebe foco em cada largura (o outro fica com `display: none`).
2. Exatamente em 768 px: aparece o secundário, e o cabeçalho mostra o atalho laranja.
3. Em 320 px: o botão laranja continua cabendo ao lado do título, sem rolagem lateral.
4. Leitor de tela: um só "Criar anúncio" anunciado por largura.
5. A ordem dos links continua: busca, categorias, título, "Criar anúncio", filtros.

Os itens 1 e 5 têm teste na Task 2; os itens 2, 3 e 4 são medidos no navegador na Task 3.

---

### Task 1: Regra primeiro — `DESIGN.md`

**Files:**
- Modify: `DESIGN.md` (seção 9, item "Pergunta do Início")

- [ ] **Step 1:** Trocar a frase `"Criar anúncio" em laranja fica à direita do título "Anúncios em {lugar}".` por:

```markdown
"Criar anúncio" fica à direita do título "Anúncios em {lugar}": laranja no celular (ali o "+ Anunciar" da barra de baixo fica sem laranja) e secundário do tablet para cima, onde o laranja da tela é o atalho do cabeçalho.
```

### Task 2: Um laranja de 768 px para cima

**Files:**
- Modify: `src/components/paginas/acoes-inicio.tsx` (`CriarAnuncioInicio`)
- Test: `tests/fluxo.test.cjs`

**Interfaces:**
- Consumes: `Botao({ href, variante, tamanho, className })`.
- Produces: `CriarAnuncioInicio()` com a mesma assinatura (a página e o retrato não mudam).

- [ ] **Step 1: Escrever o teste que falha.** Em `tests/fluxo.test.cjs`, dentro do `for` do teste "início mantém Criar anúncio na barra…", depois da linha do irmão do título:

```js
// Um laranja por tela: no celular é este botão; do tablet para cima ele é secundário (o laranja é o atalho do cabeçalho).
const criar = html.match(/<a[^>]*href="\/anunciar"[^>]*>(?=(?:(?!<\/a>).)*Criar anúncio)/g) ?? [];
assert.equal(criar.length, 2);
assert.match(criar[0], /bg-laranja/);
assert.match(criar[0], /md:hidden/);
assert.doesNotMatch(criar[1], /bg-laranja/);
assert.match(criar[1], /border-beringela/);
assert.match(criar[1], /(^|[\s"])hidden[\s"]/);
assert.match(criar[1], /md:inline-flex/);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/fluxo.test.cjs`
Expected: FAIL nesse teste (hoje há um só link "Criar anúncio").

- [ ] **Step 3: Mudar `CriarAnuncioInicio`** para devolver os dois botões, na ordem principal e secundário, os dois com `href="/anunciar"`, `tamanho="toque"` e o texto "Criar anúncio". O principal mantém as classes de hoje mais `md:hidden`; o secundário usa `variante="secundario"` com `hidden shrink-0 whitespace-nowrap md:inline-flex`.

- [ ] **Step 4: Rodar e ver passar**

Run: `node --test tests/fluxo.test.cjs`
Expected: PASS em todos.

- [ ] **Step 5: Conferências do projeto**

Run: `npm run -s typecheck` → sem erro.
Run: `node_modules/.bin/eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx src/components/paginas/acoes-inicio.tsx` → sem erro.
Run: `npm run -s design:conferir` → 0 erro; avisos antigos não aumentam (34).
Run: `npm test` → todos passam.

### Task 3: Ver na tela e revisão independente

- [ ] **Step 1:** No retrato `/demo/design/inicio-topo`, medir em 320, 360, 767, 768 e 1280 px: qual dos dois botões aparece, a cor de fundo dele, 44 px de altura, sem rolagem lateral, e que o escondido não entra na ordem do teclado.
- [ ] **Step 2:** Revisão por outro agente (`ui-consistency:verifying`) com o checklist acima.

---

## Feito em 04/12/2026 — e o que a revisão mudou

As três tarefas foram feitas. **Nada foi salvo no Git ainda** (sem commit); nada foi publicado.

Medido no retrato `/demo/design/inicio-topo`:

| Largura | Botão que aparece | Fundo | Tamanho | Rolagem lateral |
|---|---|---|---|---|
| 320 px | principal | laranja | 102 × 44 | não |
| 360 px | principal | laranja | 102 × 44 | não |
| 767 px | principal | laranja | 142 × 44 | não |
| 768 px | secundário | branco, borda beringela | 142 × 44 | não |
| 1280 px | secundário | branco, borda beringela | 142 × 44 | não |

Em todas, o outro botão fica com `display: none` (fora da tela, do teclado e do leitor de tela).

Conferências (rodada final, já com o "Continuar"): `npm test` 1000 de 1000 (um teste novo). Antes dela: `node --test tests/fluxo.test.cjs` 43 de 43; `npm test` 999 de 999; `typecheck` e lint de `acoes-inicio.tsx` sem erro; `design:conferir` com 0 erro e os mesmos 34 avisos antigos. Na primeira rodada completa, o teste "Gemini: demora demais → desiste em ~3 s" (`tests/radar-ia.test.cjs`) falhou por tempo (3,97 s contra o limite de 3,5 s), com a máquina ocupada pelo servidor de prévia e pelo revisor ao mesmo tempo. Ele não toca nesta mudança; sozinho e na segunda rodada completa, passou.

O que a revisão independente achou:

| Achado | O que foi feito |
|---|---|
| **Real, já existia:** o botão "Continuar" do assistente (`src/components/assistente/entrada.tsx`) é laranja e aparece no Início para quem deixou os primeiros passos pela metade. Nesse caso o Início ficava com dois laranjas em qualquer largura | **Corrigido depois da decisão do Raniel no chat ("Vira branco").** `EntradaAssistente` ganhou a opção `destacarContinuar` (padrão: laranja); o Início passa `destacarContinuar={false}` e o botão vira secundário. Em `/assistente` nada muda. A regra entrou no `DESIGN.md` (item "Pergunta do Início"). Testes novos em `tests/assistente.test.cjs` (a peça) e `tests/fluxo.test.cjs` (o Início pede sem destaque). No retrato, com progresso de teste salvo: "Continuar" branco com borda beringela, 97 × 44; em 360 px o único laranja da página é "Criar anúncio"; em 1280 px a página não tem laranja (o do cabeçalho não aparece no retrato) |
| O teste supunha que `href` vem antes de `class` na tag | O teste agora pega todo link "Criar anúncio" e depois filtra pelo destino |
| O "+" some abaixo de 640 px no principal e aparece sempre no secundário | Sem mudança: o secundário só existe de 768 px para cima, onde o principal também mostraria o "+" |

O que **não** foi conferido: o Início de verdade com cabeçalho, login e loja (esta cópia não tem banco nem chaves); a contagem de laranjas com o cabeçalho foi feita lendo o código, não na tela. As outras telas públicas com botão laranja próprio (por exemplo a busca sem resultado) não foram contadas.
