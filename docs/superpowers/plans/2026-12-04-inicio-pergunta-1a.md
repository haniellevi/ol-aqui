# Início, parte 1a — a pergunta no topo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** O Início de verdade passa a abrir com a pergunta "O que você procura?" como primeiro e maior elemento, com a busca oficial na largura toda.

**Architecture:** Só a região de cima de `src/app/(publico)/page.tsx` muda. A busca continua sendo o `CampoBusca` oficial apontando para `/busca`, que já mostra o resultado e, quando não acha, o pedido no Radar preenchido (`VazioBusca`). Nenhuma peça nova, nenhuma consulta nova.

**Tech Stack:** Next.js 15 (App Router, componente de servidor), Tailwind 4 com os tokens do `DESIGN.md`, testes em `node --test` com `tests/carregar.cjs`.

**Spec:** [docs/design-novo-frontend/05-direcao-escolhida.md](../../design-novo-frontend/05-direcao-escolhida.md) (direção: variante 4) e [docs/superpowers/specs/2026-12-04-novo-frontend-design.md](../specs/2026-12-04-novo-frontend-design.md).

## Global Constraints

- Sem cor em hexadecimal, sem tamanho à mão, sem letra abaixo de 12 px, sem alvo de toque abaixo de 44 px.
- Um botão laranja por tela; nunca branco sobre laranja; laranja nunca como cor de letra.
- Uma busca só por tela, sempre `<CampoBusca />`. Uma lista de categorias só por tela.
- Sem biblioteca nova, sem animação de entrada, sem modo escuro.
- Regra que muda: primeiro o `DESIGN.md`, depois o código.
- Nada de commit, push, merge ou publicação sem o "sim" do Raniel no chat.
- Ao terminar: `npm run lint`, `npm run typecheck`, `npm run design:conferir`, `npm test`.

## O que o código já faz (por isso não entra neste plano)

- `/busca` (peça `Listagem`) mostra o resultado com filtros, páginas e "busca que entende".
- Sem resultado, `VazioBusca` oferece "Pedir no Radar" com o texto e os filtros já preenchidos.
- O cabeçalho esconde a busca dele quando a página tem busca própria (`globals.css`, linha 250).

Por isso a busca **não** passa a apontar para o próprio Início, como a direção dizia na seção 5: seriam dois endereços para o mesmo resultado e a "busca que entende" teria de ser copiada. A direção é corrigida na Task 1.

## Checklist de uma região (ui-consistency)

Cobre **só a região de cima do Início**. Não contei: grade de anúncios, lojas, lateral, rodapé.

| Posição | Como fica | O que decidiu |
|---|---|---|
| h1 da página | `text-vitrine font-bold text-balance text-beringela` | Regra escrita: `DESIGN.md`, régua de letras, "Vitrine (só o h1 do Início)", peso 700. As outras 7 páginas públicas usam `text-titulo font-semibold text-beringela`; o Início é a exceção prevista |
| Frase de apoio | `text-base text-texto-suave` | Como a página Planos escreve a frase logo abaixo do h1 |
| Busca | `<CampoBusca id="busca-inicio" sugestoes regiao=... placeholder=... />`, rótulo só para leitor de tela | Peça oficial; é a mesma chamada de hoje, só muda o `placeholder` |
| Lupa | fundo `selecao`, pela classe `estilos.busca` que já existe | Continua igual: "Criar anúncio" segue laranja nesta parte |
| Categorias | `<MenuCategoriasInicio />`, sem mudança | Peça já usada; troca pelos atalhos é a parte 1b |
| Anunciar | `<CriarAnuncioInicio />`, sem mudança | A regra do laranja no topo é a parte 1c |
| Título acima dos filtros | `h2 id="titulo-inicio"` com `text-titulo font-semibold text-balance text-beringela` | Mesmas classes de hoje; só deixa de ser h1 (um h1 por página) |

## Feito em 04/12/2026 — e o que a revisão mudou

Tasks 1, 2 e 3 feitas (sem commit). A revisão independente achou um defeito no arranjo que este plano descrevia na Task 2, Step 3: a partir de 768 px o menu "Categorias" aparecia à esquerda da busca por `md:order-first`, mas vinha depois dela no HTML, então o Tab andava numa ordem e a tela mostrava outra.

**Arranjo que ficou valendo** (no código e no `DESIGN.md`): a busca fica sozinha na linha em todas as larguras; "Categorias" (esquerda) e "Criar anúncio" (direita) ficam na linha de baixo. Sem `md:flex-row`, `md:contents` nem `md:order-first`. A ordem na tela é a mesma do teclado.

Conferido depois da correção: `tests/fluxo.test.cjs` 42 de 42; tipos e ESLint sem erro; conferidor 0 erro e 34 avisos antigos; no navegador, em 360, 768 e 1280 px, sem rolagem lateral, nenhuma letra abaixo de 12 px, um laranja só na faixa, menu aberto dentro da tela. `npm test` completo (998 de 998) rodou antes da correção de arranjo, que só trocou classes.

Ficou de fora, anotado pela revisão:

- **Dois laranjas no tablet e no computador** (o "Anunciar" do cabeçalho e o "Criar anúncio" da página). Já era assim antes desta mudança. É a parte 1c.
- **Tamanhos escritos à mão em `menu-categorias-inicio.tsx`** (`md:w-[30rem]` e parecidos). Já existiam; o arquivo não foi mexido. Some quando a parte 1b trocar o menu pelos atalhos.
- **O leitor de tela ouve "O que você procura?" duas vezes** (o h1 e o rótulo da busca). Aceito por enquanto; para tirar, a peça `CampoBusca` precisaria aceitar um título de fora.

## Review Focus

1. Tela de 320 a 359 px: o controle "Categorias" mostra só o ícone; a linha com "Criar anúncio" não pode quebrar nem rolar para o lado.
2. Tablet e computador (768 px ou mais): o menu "Categorias" abre para a direita com 30rem; ele tem de continuar à esquerda da linha, senão vaza da tela.
3. Sem região (`regiao: null`): o título abaixo continua "Anúncios em sua região" e a busca continua funcionando.
4. Sem JavaScript: a busca envia por GET para `/busca` (o teste confere `action="/busca"`).
5. Painel admin: blocos ligados/desligados e textos trocados continuam valendo (testes existentes da linha 124 de `tests/fluxo.test.cjs`).

Os itens 3, 4 e 5 já têm teste; os itens 1 e 2 são conferidos no navegador na Task 3 (são de largura de tela, o teste de HTML não enxerga).

---

### Task 1: Regra primeiro — `DESIGN.md` e a direção

**Files:**
- Modify: `DESIGN.md:375` (item "Barra de busca do Início")
- Modify: `docs/design-novo-frontend/05-direcao-escolhida.md` (seções 5 e 6)

- [ ] **Step 1: Trocar a linha 375 do `DESIGN.md`** pelo texto exato:

```markdown
- **Pergunta do Início:** o h1 é "O que você procura?" em `text-vitrine`, com uma frase de apoio e a busca na largura toda (lupa em `selecao`). O texto de orientação da busca é "Ex.: geladeira, sofá, trator"; o rótulo acessível continua "O que você procura?". No celular, logo abaixo da busca, ficam Categorias à esquerda e "Criar anúncio" em laranja à direita; a partir de 768 px os três ficam na mesma linha, com Categorias à esquerda. Abaixo de 360 px, o controle de categorias mostra só o ícone e mantém o nome acessível.
```

- [ ] **Step 2: Corrigir a seção 5 de `05-direcao-escolhida.md`**: a busca envia para `/busca` (não para o próprio Início) e o "não achou → Radar" já existe; na seção 6, a parte 1a passa a ser "a pergunta no topo do Início, com a busca na largura toda".

### Task 2: A pergunta no topo do Início

**Files:**
- Modify: `src/app/(publico)/page.tsx:131-157` (faixa de cima e título)
- Test: `tests/fluxo.test.cjs` (função `inicio`, testes das linhas 51, 84 e 141)

**Interfaces:**
- Consumes: `CampoBusca` (`placeholder?: string`), `MenuCategoriasInicio`, `CriarAnuncioInicio`, `estilos.busca`. Nenhuma assinatura muda.
- Produces: nada que outra tarefa use.

- [ ] **Step 1: Escrever o teste que falha.** Em `tests/fluxo.test.cjs`:

No substituto do `CampoBusca` dentro de `inicio()`, repassar o `placeholder`:

```js
'@/components/busca/campo-busca': { CampoBusca: ({ id, placeholder }) => React.createElement('form', { role: 'search', action: '/busca', method: 'get' }, React.createElement('input', { id, type: 'search', name: 'q', placeholder })) },
```

Novo teste, antes de `'início apresenta região...'`:

```js
test('início abre com a pergunta: um h1 só, frase de apoio e a busca logo abaixo', async () => {
  const html = await htmlInicio();
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
  assert.match(html, /<h1[^>]*text-vitrine[^>]*>O que você procura\?<\/h1>/);
  assert.match(html, /Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região\./);
  assert.match(html, /placeholder="Ex\.: geladeira, sofá, trator"/);
  assert.ok(html.indexOf('<h1') < html.indexOf('action="/busca"'));
  assert.ok(html.indexOf('action="/busca"') < html.indexOf('aria-label="Categorias de anúncios"'));
});
```

Nos testes existentes, o título da região passa de h1 para h2:

```js
// linha 53
assert.match(html, /<h2 id="titulo-inicio"[^>]*>Anúncios em (<!-- -->)?Corrente e região<\/h2>/);
// linha 86
assert.match(html, /<h2 id="titulo-inicio"[^>]*>Anúncios em (<!-- -->)?Bom Jesus e região<\/h2>/);
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `node --test tests/fluxo.test.cjs`
Expected: FAIL nos três testes mexidos (ainda existe `<h1>Anúncios em…`, não existe a pergunta).

- [ ] **Step 3: Mudar a faixa de cima em `src/app/(publico)/page.tsx`**

A faixa branca (`border-b border-borda bg-cartao`) passa a ter, dentro de `mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-4 md:py-6`:

1. Bloco do título (`flex flex-col gap-1`): `h1` "O que você procura?" com as classes do checklist; `p` com a frase "Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região." em `text-base text-texto-suave`.
2. Linha dos controles (`flex flex-col gap-2 md:flex-row md:items-center md:gap-3`):
   - `div` da busca: `min-w-0 md:flex-1` + `estilos.busca`, com `<CampoBusca id="busca-inicio" placeholder="Ex.: geladeira, sofá, trator" sugestoes regiao={regiao?.slug} />`;
   - `div` `flex items-center justify-between gap-2 md:contents` com `<div className="md:order-first">` em volta do `MenuCategoriasInicio` (mesmas props de hoje) e, depois, `<CriarAnuncioInicio />`.

O título acima dos filtros vira `h2` com o mesmo `id` e as mesmas classes. Atualizar o comentário da linha 34 para dizer que a pergunta abre a página.

- [ ] **Step 4: Rodar e ver passar**

Run: `node --test tests/fluxo.test.cjs`
Expected: PASS em todos (os de ordem das linhas 91 a 107 continuam valendo: busca antes de `/anunciar`, `/anunciar` antes dos filtros).

- [ ] **Step 5: Conferências do projeto**

Run: `npm run -s typecheck` → sem saída de erro.
Run: `node_modules/.bin/eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx "src/app/(publico)/page.tsx"` → sem erro (nesta worktree o `npm run lint` acusa ESLint em dobro; este é o comando equivalente).
Run: `npm run -s design:conferir` → 0 erro; os avisos de dívida antiga não aumentam (hoje: 34).
Run: `npm test` → todos passam.

- [ ] **Step 6: Commit** — só com o "sim" do Raniel. Arquivos: `DESIGN.md`, `src/app/(publico)/page.tsx`, `tests/fluxo.test.cjs`, `docs/`. Não incluir os arquivos soltos da raiz (`.bashrc`, `.gitconfig`, `.idea` etc.), que não são deste trabalho.

### Task 3: Ver na tela e revisão independente

**Files:** nenhum arquivo de produção. Só leitura e, para o retrato, um arquivo em `src/app/demo/`.

- [ ] **Step 1: Retrato da região.** O Início de verdade não abre nesta worktree (o `.env.local` é fictício, sem banco). Criar `src/app/demo/design/inicio-topo/page.tsx` que monta só a faixa de cima com as mesmas peças e classes (`CampoBusca` sem `sugestoes`, `MenuCategoriasInicio` com as categorias de `dadosDemo("cheio")`, `CriarAnuncioInicio`), copiando o JSX da Task 2 sem mudar classe nenhuma. É retrato, não a página.
- [ ] **Step 2: Medir em 320, 360, 768 e 1280 px** em `http://localhost:3210/demo/design/inicio-topo`: sem rolagem lateral; nenhum texto abaixo de 12 px; busca ocupando a largura toda no celular; menu "Categorias" aberto sem vazar da tela em 768 e 1280; um só fundo laranja na região.
- [ ] **Step 3: Revisão por outro agente** (`ui-consistency:verifying`): recebe o checklist deste plano, o diff de `page.tsx` e o `DESIGN.md`; devolve o que diverge. Corrigir o que for real.
- [ ] **Step 4: Dizer ao Raniel o que não deu para ver**: a página inteira com dados de verdade só abre no site publicado ou com banco; aqui foi vista a região de cima em retrato e o HTML da página inteira nos testes.
