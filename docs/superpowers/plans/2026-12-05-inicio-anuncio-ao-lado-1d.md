# Início, parte 1d — o anúncio abre ao lado da lista — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No Início, em tela de 1024 px ou mais, clicar num card abre um painel de resumo do anúncio à direita, sem tirar a lista do lugar.

**Architecture:** O estado "qual anúncio está escolhido" mora numa peça de cliente que envolve o `<main>` do Início. `CardAnuncio` e `GradeAnuncios` continuam peças do servidor: a grade só põe uma casca de cliente em volta de cada card. Os dados do anúncio clicado vêm de uma ação do servidor que reaproveita `anuncioPublico`. O painel é montado com as peças oficiais da página do anúncio (`Galeria`, `CartaoVendedor`, `BarraContato`, `DescricaoAnuncio`).

**Tech Stack:** Next.js 15.5 (App Router), React 19, Tailwind 4 com os tokens do `DESIGN.md`, testes em `node --test` com `tests/carregar.cjs`.

**Spec:** [docs/superpowers/specs/2026-12-05-inicio-anuncio-ao-lado-1d-design.md](../specs/2026-12-05-inicio-anuncio-ao-lado-1d-design.md). Aprovado pelo Raniel no chat em 05/12/2026 ("Sim, caminho B" e "Sim, siga").

## O que mudou durante a construção (05/12/2026)

- **Dois arquivos de cliente, não um.** A escolha e a casca do card ficaram em `src/components/anuncio/escolha-anuncio.tsx` (`EscolhaAnuncio`, `CardEscolhivel`, `ehCliqueDeEscolha`, `useEscolha`); o desenho ficou em `painel-anuncio.tsx` (`PainelAnuncio`). Motivo: `GradeAnuncios` importa a casca, e assim não carrega junto a galeria, a barra de contato e as ações do anúncio em toda tela que usa a grade.
- **`RespostaResumo` mora em `src/lib/resumo-anuncio.ts`**, não no arquivo da ação.
- **`chave` do Início é o próprio `voltarHref`** (filtros + página).
- **A visualização é contada no `PainelAnuncio`** (um efeito por número de pedido), não no `EscolhaAnuncio`.
- **Contorno do card escolhido só de 1024 px para cima** (`lg:ring-2`), junto com o painel; ao escolher, o card rola para continuar à vista (a grade perde colunas).
- **Clicar de novo no card já aberto** não busca outra vez: só devolve o foco ao painel.
- **O foco, ao abrir, vai para o painel inteiro** (`<aside tabIndex={-1}>`), não para o título: enquanto busca, o título ainda não existe. O leitor de tela anuncia "Anúncio escolhido".
- **Janela com menos de 1024 px:** além de sumir pelo CSS, a escolha é desfeita (ouvinte de largura); alargar de novo não traz o painel de volta. **Esta parte não pôde ser vista funcionando:** no navegador de teste, que fica em segundo plano, o aviso de mudança de largura não dispara. O que foi visto: abaixo de 1024 px o painel e o contorno somem pelo CSS e a grade volta ao normal. Falta ver num navegador comum.
- **Esc** não fecha o painel quando a tecla é dada num campo (a busca) nem com janela ou menu aberto por cima.
- **Depois da revisão independente:** o "Fechar" usa as classes do botão oficial (`ghost`, `icon-lg`); o "entrar" do painel leva o endereço do card (com a volta para a lista); a página de exemplo não conta visualização (`PainelAnuncio exemplo`); a regra do `DESIGN.md` passou a dizer "sem botão laranja" (os links de texto seguem na cor de link).
- **Ficou sem teste automático** (conferido no navegador, na página de exemplo): o clique que abre o painel, a troca rápida de card, a contagem única, Esc, "Fechar" e o fechamento ao mudar a lista. O projeto não tem biblioteca de navegador simulado, e instalar uma pede o "sim" do Raniel.
- **Peso no celular (não medido):** o Início passa a carregar o código do painel (galeria, contato, descrição) para todo visitante, mesmo no celular, onde ele não aparece. Dá para carregar só quando abrir; ficou como melhoria possível.
- **No retrato, o "Chamar no WhatsApp" não tem número** (para o exemplo não chamar ninguém), e quatro cards respondem de propósito com demora, erro, fora do ar e "anúncio seu".
- **Achado fora desta parte (não mexi):** em `GradeAnuncios`, a classe `xl:grid-cols-4` que o Início passa não vence o `xl:grid-cols-5` padrão (as classes só são coladas, sem `cn`). Medido no retrato: 5 colunas em 1280 px com o painel fechado. Com o painel aberto as colunas saem certas (2 e 3).

## Global Constraints

- Só no Início e só de 1024 px para cima (`lg`). Celular e tablet: nada muda.
- O card continua um link de verdade: sem JavaScript, com Ctrl/Cmd/Shift/Alt + clique ou botão do meio, abre `/anuncio/...` como hoje.
- `CardAnuncio` não vira peça de cliente nem ganha estado. A página `/anuncio/...` não muda de comportamento.
- Um laranja por tela; uma chamada de WhatsApp por tela. O painel não tem botão laranja.
- Nada de cor em hexadecimal, tamanho à mão (`text-[13px]`, `h-[42px]`), animação de entrada, modo escuro, biblioteca nova, "Carregando…" solto (usar `Skeleton`).
- Estilo de botão só pelas peças de `src/components/ui/` (`Botao`, `classesBotao`).
- Alvo de toque de 44 px; WhatsApp de 48 px (é o que `BarraContato` já faz).
- Regra que muda: primeiro o `DESIGN.md`, depois o código.
- Sem banco, sem variável nova. Nada de commit, push, merge ou publicação sem o pedido do Raniel no chat.
- Comandos do projeto: `npm run -s typecheck`; `node_modules/.bin/eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx <arquivos>`; `npm run -s design:conferir` (esperado: 0 erro, 34 avisos antigos); `npm test`.
- Não usar `git add` nos arquivos soltos da raiz (`.bashrc`, `.gitconfig`, `.idea`, `.vscode`, `.claude/*` etc.).

## Checklist da região (ui-consistency)

Cobre **só** o painel novo, a casca do card e as duas grades do Início. O resto da página não foi contado.

| Posição | Como fica | O que decidiu |
|---|---|---|
| Contêiner do Início | o `<main>` vira a peça `EscolhaAnuncio`, com as mesmas classes de hoje mais a terceira coluna quando aberto | Desenho, seção 6 |
| Coluna do painel | `<aside aria-label="Anúncio escolhido">`, `hidden lg:flex`, `lg:sticky lg:top-20` (igual à coluna da esquerda, `page.tsx:280`), cartão `rounded-card border border-borda bg-cartao` | Padrão da própria página |
| Fechar | `<button aria-label="Fechar anúncio">` com `X` do Lucide, `grid size-toque place-items-center text-beringela` | Padrão já usado (`balao-aki.tsx:499`) |
| Fotos | `Galeria` com a opção nova `proporcao="4:3"` | Peça oficial; desenho, seção 6 |
| Título | `<h2>` `text-titulo font-semibold text-beringela` | Igual ao h1 da página do anúncio, um nível abaixo |
| Preço | `text-3xl font-bold text-beringela tabular-nums` | Igual à página do anúncio |
| Selo pago | `Badge variant="featured"` "Patrocinado" | Peça oficial |
| Lugar, tempo, troca | mesma linha da página (`MapPin`, `Clock`, `Repeat`, `text-sm text-texto-suave`) | Igual à página do anúncio |
| Vendedor | `CartaoVendedor` | Peça oficial |
| Contato | `BarraContato` com `podeFavoritar={false}`, sem `compartilhar` | Peça oficial; desenho, seção 3 |
| Descrição | `DescricaoAnuncio` | Peça oficial |
| Aviso de segurança | `Alert variant="warning"` com o mesmo texto da página | Igual à página do anúncio |
| Ver anúncio completo | `Botao` secundário, tamanho `toque`, largura total, `href` do anúncio | Peça oficial |
| Esqueleto | `Skeleton` no formato foto + três linhas + botão | `DESIGN.md`, "Carregando" |
| Card escolhido | casca com `rounded-card ring-2 ring-beringela`; link com `aria-current="true"` | Variante 4 da bancada; desenho, seção 6 |
| Grade com painel aberto | 2 colunas em `lg`, 3 em `xl` | Desenho, seção 6 |

## File Structure

| Arquivo | Responsabilidade |
|---|---|
| `DESIGN.md` | Regra do painel (seção 9) |
| `src/lib/resumo-anuncio.ts` (novo) | Tipo `ResumoAnuncio` e função pura `montarResumo` |
| `src/app/(publico)/actions.ts` (novo, `"use server"`) | Ação `resumoDoAnuncio` |
| `src/components/anuncio/painel-anuncio.tsx` (novo, `"use client"`) | `EscolhaAnuncio`, `CardEscolhivel`, `PainelAnuncio` |
| `src/components/anuncio/grade-anuncios.tsx` | Opção `escolhivel` |
| `src/app/(anuncio-publico)/anuncio/[idslug]/galeria.tsx` | Opção `proporcao` |
| `src/app/(publico)/page.tsx` | Liga tudo no Início |
| `src/components/demo/design/acoes-demo.ts` (novo, `"use server"`) | Resumo de exemplo para o retrato |
| `src/app/demo/design/inicio-painel/page.tsx` (novo) | Retrato para conferir no navegador |
| `tests/painel-anuncio.test.cjs` (novo), `tests/fluxo.test.cjs` | Testes |
| `docs/design-novo-frontend/02-bancada.md` | Uma seção sobre o retrato novo |

## Review Focus

1. **Clique que não é do card:** o coração (`CoracaoCard`, botão ou link para `/entrar`) dentro do card escolhível tem de continuar funcionando sozinho; só o link `/anuncio/...` abre o painel.
2. **Resposta atrasada:** clicar no card A e logo no B não pode deixar o painel mostrando A quando a resposta de A chegar depois.
3. **Dono e telefone inválido:** o resumo nunca traz link de WhatsApp para o dono do anúncio nem para telefone que não passa em `ehTelefoneGuardado`.
4. **Anúncio que saiu do ar:** vendido, pausado, expirado ou inexistente devolve "fora do ar", nunca os dados.
5. **Janela estreita:** abaixo de 1024 px o clique navega normalmente e nada do painel aparece, mesmo que ele tenha ficado aberto antes de a janela encolher.

Os itens 3 e 4 têm teste na Task 2; o item 1 tem teste na Task 3 (a casca só reage ao link do anúncio: função pura `ehCliqueDeEscolha`); os itens 2 e 5 são conferidos no navegador na Task 5 (o item 2 também pelo desenho do estado: cada pedido leva um número e só o último vale).

---

### Task 1: Regra primeiro — `DESIGN.md`

**Files:**
- Modify: `DESIGN.md` (seção 9)

- [ ] **Step 1:** Na tabela "Peças do negócio", depois da linha de `GradeAnuncios`, acrescentar:

```markdown
| Painel do anúncio (Início, computador) | `PainelAnuncio` | `src/components/anuncio/painel-anuncio.tsx` |
```

- [ ] **Step 2:** Em "Como cada peça do negócio deve ser", depois do item "Pergunta do Início", acrescentar:

```markdown
- **Painel do anúncio (`PainelAnuncio`):** só no Início e só de 1024 px para cima. Clicar num card de "Mais recentes" ou dos destaques abre, à direita, um resumo do anúncio: "Fechar", fotos em 4:3, título, preço, lugar, vendedor, "Chamar no WhatsApp" (48 px), começo da descrição, aviso de segurança e "Ver anúncio completo" (secundário). A lista não sai do lugar; o card escolhido ganha contorno beringela; a grade fica com 2 colunas (1024 px) ou 3 (1280 px ou mais) enquanto o painel está aberto. Sem coração, sem laranja e sem segundo WhatsApp no painel. O card continua sendo link: sem JavaScript, com Ctrl + clique, no celular e no tablet ele abre a página do anúncio. O painel fecha no "Fechar", na tecla Esc e quando a lista muda (filtro ou página).
```

### Task 2: O resumo do anúncio (função pura + ação do servidor)

**Files:**
- Create: `src/lib/resumo-anuncio.ts`
- Create: `src/app/(publico)/actions.ts`
- Test: `tests/painel-anuncio.test.cjs`

**Interfaces:**
- Consumes: `anuncioPublico(id)` (`@/lib/dados/anuncios`), `completarCards([{ id }])` (`@/lib/dados/cards-extra`), `conversasLigadas()` (`@/lib/dados/conversas`), `auth()` (`@clerk/nextjs/server`), `ehUuid`, `linkAnuncio`, `linkWhatsApp`, `urlAbsoluta` (`@/lib/formato`), `ehTelefoneGuardado` (`@/lib/telefone`), `formatarNome` (`@/lib/formatar-nome`), `primeiroNome` (`@/components/vitrine/util`), tipos `AnuncioPublico` (`@/lib/tipos`) e `AnuncioVisto` (`@/lib/vistos`).
- Produces:

```ts
// src/lib/resumo-anuncio.ts
export type ResumoAnuncio = {
  id: string;
  caminho: string;            // linkAnuncio(a.id, a.titulo, a.slug)
  titulo: string;             // formatarNome(a.titulo) || "Anúncio sem título"
  preco_centavos: number | null;
  fotos: string[];
  cidade: string | null;
  bairro: string | null;
  criado_em: string;
  aceita_troca: boolean;
  destaque: boolean;
  descricao: string;          // já com trim()
  e_dono: boolean;
  whatsappHref: string | null;
  vendedor: Pick<AnuncioPublico, "vitrine_id" | "vitrine_slug" | "vitrine_nome" | "vitrine_tipo" | "vitrine_logo_url" | "vitrine_selo" | "vitrine_desde" | "vendedor_certificado">;
  visto: AnuncioVisto;        // mesmo conteúdo que conteudo-anuncio.tsx:84-89 monta
};
export function montarResumo(
  a: AnuncioPublico | null,
  extra?: { preco_antes_centavos?: number | null; uf?: string | null },
): ResumoAnuncio | null;      // null quando a é null ou a.status !== "ativo"

// src/app/(publico)/actions.ts
export type RespostaResumo =
  | { ok: true; resumo: ResumoAnuncio; logado: boolean; conversas: boolean }
  | { ok: false; motivo: "fora_do_ar" | "erro" };
export async function resumoDoAnuncio(id: string): Promise<RespostaResumo>;
```

Regra do `whatsappHref` (a mesma de `conteudo-anuncio.tsx:48-49`): `ehTelefoneGuardado(a.whatsapp) && a.whatsapp && !a.e_dono ? linkWhatsApp(a.whatsapp, titulo, urlAbsoluta(caminho)) : null`. O número solto nunca entra no resumo.

`resumoDoAnuncio`: id que não passa em `ehUuid` → `fora_do_ar`; `anuncioPublico` lançou erro → `erro`; `montarResumo` devolveu `null` → `fora_do_ar`. `completarCards` e `conversasLigadas` não podem derrubar a resposta (falhou → sem extra / `conversas: false`). Nunca lança.

- [ ] **Step 1: Escrever os testes que falham** em `tests/painel-anuncio.test.cjs`, usando `tests/fixtures/anuncio.cjs` como base (mesmo jeito de `tests/anuncio.test.cjs`):

```js
test('resumo de anúncio ativo traz o link do WhatsApp pronto e nunca o número solto', () => {
  const r = montarResumo({ ...anuncio, status: 'ativo', e_dono: false });
  assert.equal(new URL(r.whatsappHref).hostname, 'wa.me');
  assert.equal(r.caminho, linkAnuncio(anuncio.id, anuncio.titulo, anuncio.slug ?? null));
  assert.ok(!Object.hasOwn(r, 'whatsapp'));
  assert.doesNotMatch(JSON.stringify({ ...r, whatsappHref: null }), /5589999990000/);
  assert.equal(r.visto.id, anuncio.id);
  assert.equal(r.visto.capa, anuncio.fotos[0] ?? null);
});
test('resumo não entrega WhatsApp ao dono nem com telefone inválido', () => {
  assert.equal(montarResumo({ ...anuncio, status: 'ativo', e_dono: true }).whatsappHref, null);
  for (const whatsapp of [null, '', 'abc', '551', 'https://outro.local'])
    assert.equal(montarResumo({ ...anuncio, status: 'ativo', e_dono: false, whatsapp }).whatsappHref, null);
});
test('só anúncio ativo vira resumo', () => {
  assert.equal(montarResumo(null), null);
  for (const status of ['vendido', 'pausado', 'expirado', 'rascunho', 'em_analise', 'congelado'])
    assert.equal(montarResumo({ ...anuncio, status }), null);
});
test('pessoa física aparece em "Vistos há pouco" só com o primeiro nome', () => {
  const r = montarResumo({ ...anuncio, status: 'ativo', vitrine_tipo: 'pf', vitrine_nome: 'Vendedor Fictício' });
  assert.equal(r.visto.vitrine_nome, 'Vendedor');
});
test('ação: id inválido e anúncio fora do ar respondem fora_do_ar; falha de leitura responde erro', async () => {
  // acoes(mocks) = carregar('src/app/(publico)/actions.ts', { '@clerk/nextjs/server', '@/lib/dados/anuncios', '@/lib/dados/cards-extra', '@/lib/dados/conversas' })
  assert.deepEqual(await acoes({ anuncioPublico: async () => null }).resumoDoAnuncio('nao-e-uuid'), { ok: false, motivo: 'fora_do_ar' });
  assert.deepEqual(await acoes({ anuncioPublico: async () => ({ ...anuncio, status: 'vendido' }) }).resumoDoAnuncio(anuncio.id), { ok: false, motivo: 'fora_do_ar' });
  assert.deepEqual(await acoes({ anuncioPublico: async () => { throw new Error('x'); } }).resumoDoAnuncio(anuncio.id), { ok: false, motivo: 'erro' });
});
test('ação: anúncio ativo responde o resumo mesmo se os dados extras e as conversas falharem', async () => {
  const r = await acoes({ anuncioPublico: async () => ({ ...anuncio, status: 'ativo' }), completarCards: async () => { throw new Error('x'); }, conversasLigadas: async () => { throw new Error('x'); } }).resumoDoAnuncio(anuncio.id);
  assert.equal(r.ok, true); assert.equal(r.conversas, false); assert.equal(r.logado, false);
});
```

Se o fixture não tiver algum campo usado acima (`slug`, `status`, `fotos`), completar no próprio teste, sem mudar o fixture.

- [ ] **Step 2: Rodar e ver falhar** — `node --test tests/painel-anuncio.test.cjs` → FAIL (arquivos não existem).
- [ ] **Step 3: Implementar** `montarResumo` e `resumoDoAnuncio` com as assinaturas acima.
- [ ] **Step 4: Rodar e ver passar** — `node --test tests/painel-anuncio.test.cjs` → PASS.
- [ ] **Step 5:** `npm run -s typecheck` e lint nos dois arquivos novos → sem erro.

### Task 3: As peças de cliente, a grade e a galeria

**Files:**
- Create: `src/components/anuncio/painel-anuncio.tsx`
- Modify: `src/components/anuncio/grade-anuncios.tsx`
- Modify: `src/app/(anuncio-publico)/anuncio/[idslug]/galeria.tsx`
- Test: `tests/painel-anuncio.test.cjs`

**Interfaces:**
- Consumes: `ResumoAnuncio`, `RespostaResumo` (Task 2); `registrarEvento` (`@/app/(anuncio-publico)/anuncio/[idslug]/actions`); `guardarVisto` (`@/lib/vistos`); `Galeria`, `BarraContato`, `DescricaoAnuncio` (pasta da página do anúncio); `CartaoVendedor`; `Botao`; `Badge`; `Alert`; `Skeleton`.
- Produces:

```tsx
// src/components/anuncio/painel-anuncio.tsx ("use client")
export const LARGURA_PAINEL = "(min-width: 1024px)";
/** true = clique simples (botão 0, sem Ctrl/Cmd/Shift/Alt) num link cujo href começa com "/anuncio/". */
export function ehCliqueDeEscolha(e: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }, href: string | null | undefined): boolean;

/** Substitui o <main> do Início. Guarda o anúncio escolhido; fecha quando `chave` muda. */
export function EscolhaAnuncio(props: {
  carregar: (id: string) => Promise<RespostaResumo>;
  chave: string;
  className?: string;
  children: React.ReactNode;
}): JSX.Element; // <main data-painel={aberto ? "aberto" : undefined} className={cn("group/escolha", className)}>

/** Casca em volta de um CardAnuncio já desenhado. Fora de EscolhaAnuncio não faz nada. */
export function CardEscolhivel(props: { id: string; children: React.ReactNode }): JSX.Element;

/** O painel. Fechado (ou fora de EscolhaAnuncio) devolve null. */
export function PainelAnuncio(props: { className?: string }): JSX.Element | null;
```

```tsx
// grade-anuncios.tsx: prop nova
/** Início no computador: o clique no card abre o painel ao lado (precisa estar dentro de EscolhaAnuncio). */
escolhivel?: boolean;
// galeria.tsx: prop nova
/** "4:3" mantém 4:3 também do tablet para cima (painel do Início). Padrão: quadrada do tablet para cima, como hoje. */
proporcao?: "quadrada" | "4:3";
```

Decisões que a assinatura não mostra:

- **`CardEscolhivel`** desenha `<div data-escolhivel className="flex w-full flex-col rounded-card [&>article]:flex-1 …">` (as classes que hoje estão no `<div>` interno de `GradeAnuncios`) e acrescenta `ring-2 ring-beringela` quando o `id` é o escolhido. `onClickCapture`: acha `event.target.closest("a[href]")`; se `ehCliqueDeEscolha(event, a.getAttribute("href"))` e `window.matchMedia(LARGURA_PAINEL).matches`, chama `preventDefault()` e escolhe o anúncio. Um efeito põe ou tira `aria-current="true"` no link `a[href^="/anuncio/"]` de dentro da casca.
- **`GradeAnuncios`** com `escolhivel`: troca o `<div>` interno por `<CardEscolhivel id={a.id}>`; sem a opção, o HTML fica idêntico ao de hoje.
- **Estado em `EscolhaAnuncio`:** `{ id, estado: "buscando" | "pronto" | "fora_do_ar" | "erro", resposta? }`. Cada pedido leva um número crescente guardado em `useRef`; resposta de pedido que não é o último é descartada. Erro lançado por `carregar` vira `estado: "erro"`.
- **Visualização:** quando um pedido termina em `pronto`, uma vez por abertura: `void registrarEvento(id, "visualizacao", null).catch(() => undefined)` e `guardarVisto(resumo.visto)`; só se `!resumo.e_dono`.
- **Fechar:** botão "Fechar anúncio", tecla Esc (ouvinte em `document`, só com o painel aberto e sem `<dialog open>` na página, para não fechar junto com a tela cheia da `Galeria`) e mudança de `chave`. Ao fechar, o foco volta ao link do card que abriu.
- **Foco ao abrir:** vai para o contêiner do painel (`tabIndex={-1}`), que tem `aria-busy` enquanto busca.
- **`PainelAnuncio`:** `<aside aria-label="Anúncio escolhido" className={cn("hidden min-w-0 lg:flex lg:flex-col lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto rounded-card border border-borda bg-cartao", className)}>`, conteúdo na ordem do checklist. `entrarHref` da `BarraContato`: `/entrar?redirect_url=${encodeURIComponent(resumo.caminho)}`. Dono: no lugar do contato, `Botao` secundário "Este anúncio é seu: ver Meus anúncios" para `/minha-conta/anuncios`.
- **Textos:** erro → "Não foi possível abrir este anúncio." + `Botao` secundário "Tentar de novo" + `Botao` texto "Ver anúncio completo" (o `href` do card que abriu); fora do ar → "Este anúncio saiu do ar." + "Fechar anúncio".
- **`Galeria`:** com `proporcao="4:3"` a lista usa `aspect-[4/3] max-h-60 md:max-h-none` (sem `md:aspect-square`); sem a opção, as classes de hoje.

- [ ] **Step 1: Escrever os testes que falham** (acrescentar em `tests/painel-anuncio.test.cjs`):

```js
test('só o clique simples no link do anúncio escolhe o card', () => {
  const simples = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  assert.equal(ehCliqueDeEscolha(simples, '/anuncio/mesa-1'), true);
  assert.equal(ehCliqueDeEscolha(simples, '/anuncio/mesa-1?voltar=%2F'), true);
  for (const href of ['/entrar?redirect_url=%2F', '/loja/x', null, undefined, 'https://outro.local/anuncio/x'])
    assert.equal(ehCliqueDeEscolha(simples, href), false);
  for (const tecla of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey'])
    assert.equal(ehCliqueDeEscolha({ ...simples, [tecla]: true }, '/anuncio/mesa-1'), false);
  assert.equal(ehCliqueDeEscolha({ ...simples, button: 1 }, '/anuncio/mesa-1'), false);
});
test('grade escolhível põe uma casca por card e mantém um link por card; sem a opção nada muda', () => {
  // render(GradeAnuncios) com 2 anúncios do fixture de card, CardAnuncio real
  assert.equal((comOpcao.match(/data-escolhivel/g) ?? []).length, 2);
  assert.equal((comOpcao.match(/<a\b[^>]*href="\/anuncio\//g) ?? []).length, 2);
  assert.doesNotMatch(semOpcao, /data-escolhivel/);
  assert.doesNotMatch(comOpcao, /aria-current|ring-beringela/); // nada escolhido no HTML inicial
});
test('painel fechado não desenha nada, dentro ou fora de EscolhaAnuncio', () => {
  assert.equal(render(React.createElement(PainelAnuncio)), '');
  const html = render(React.createElement(EscolhaAnuncio, { carregar: async () => ({ ok: false, motivo: 'erro' }), chave: 'a', className: 'grid' }, React.createElement(PainelAnuncio)));
  assert.match(html, /^<main class="[^"]*group\/escolha[^"]*grid[^"]*">/);
  assert.doesNotMatch(html, /data-painel|<aside/);
});
test('galeria em 4:3 não fica quadrada do tablet para cima; o padrão continua quadrado', () => {
  assert.doesNotMatch(render(React.createElement(Galeria, { fotos: ['/a.jpg', '/b.jpg'], titulo: 'Mesa', proporcao: '4:3' })), /md:aspect-square/);
  assert.match(render(React.createElement(Galeria, { fotos: ['/a.jpg', '/b.jpg'], titulo: 'Mesa' })), /md:aspect-square/);
});
```

- [ ] **Step 2: Rodar e ver falhar** — `node --test tests/painel-anuncio.test.cjs`.
- [ ] **Step 3: Implementar** as três peças, a opção da grade e a opção da galeria.
- [ ] **Step 4: Rodar e ver passar** — `node --test tests/painel-anuncio.test.cjs tests/anuncio.test.cjs tests/card-anuncio.test.cjs` → PASS.
- [ ] **Step 5:** `npm run -s typecheck`, lint nos arquivos mexidos, `npm run -s design:conferir` → 0 erro, 34 avisos.

### Task 4: Ligar no Início e criar o retrato

**Files:**
- Modify: `src/app/(publico)/page.tsx`
- Create: `src/components/demo/design/acoes-demo.ts`
- Create: `src/app/demo/design/inicio-painel/page.tsx`
- Modify: `docs/design-novo-frontend/02-bancada.md`
- Test: `tests/fluxo.test.cjs`

**Interfaces:**
- Consumes: `EscolhaAnuncio`, `PainelAnuncio`, opção `escolhivel` (Task 3); `resumoDoAnuncio` (Task 2); `dadosDemo("cheio")` (`@/components/demo/design/dados`).
- Produces: `resumoDeExemplo(id: string): Promise<RespostaResumo>` em `acoes-demo.ts` (`"use server"`), montado só com `dadosDemo` (descrição de exemplo, `fotos: capa ? [capa] : []`, `whatsappHref: "https://wa.me/5589999990000"` — o número fictício dos testes —, `logado: false`, `conversas: false`; id desconhecido → `fora_do_ar`).

No `page.tsx`:

- o `<main …>` vira `<EscolhaAnuncio carregar={resumoDoAnuncio} chave={`${base}|${pagina}`} className="…">` com as classes de hoje mais `lg:data-[painel=aberto]:grid-cols-[14rem_minmax(0,1fr)_22rem]`;
- as duas `GradeAnuncios` (destaques e recentes) recebem `escolhivel`; a de recentes troca `className="xl:grid-cols-4"` por `className="xl:grid-cols-4 lg:group-data-[painel=aberto]/escolha:grid-cols-2 xl:group-data-[painel=aberto]/escolha:grid-cols-3"`;
- `<PainelAnuncio className="lg:col-start-3 lg:row-start-1 lg:row-span-3" />` entra como último filho do contêiner, depois do rodapé;
- nada mais muda (`VistosRecentemente` fica como está).

No `fluxo.test.cjs`, a função `inicio()` ganha o mock `'./actions': { resumoDoAnuncio: async () => ({ ok: false, motivo: 'erro' }) }` (a página passa a importar a ação).

O retrato `/demo/design/inicio-painel` (`robots: { index: false, follow: false }`): título "Exemplo: painel do anúncio no Início", o mesmo esqueleto de três colunas do Início (`data-comprador data-inicio`, coluna da esquerda só com um bloco "Para você" de enfeite, `GradeAnuncios escolhivel` com os anúncios de `dadosDemo("cheio")` e as mesmas classes de coluna, `PainelAnuncio` com as mesmas classes de posição), usando `carregar={resumoDeExemplo}`. Em `02-bancada.md`, uma seção curta "Retrato do painel do anúncio (parte 1d)" dizendo o endereço, que os dados são de exemplo e que, se o Início mudar, o retrato muda junto.

- [ ] **Step 1: Escrever o teste que falha** em `tests/fluxo.test.cjs`:

```js
test('início no computador: os cards de recentes e destaques são escolhíveis e o painel começa fechado', async () => {
  const html = await htmlInicio({ anuncios: [{ id: 'a1', titulo: 'Mesa da região' }, { id: 'a2', titulo: 'Bicicleta da região' }], destaques: [{ id: 'd1', titulo: 'Destaque da região' }] });
  assert.equal((html.match(/data-escolhivel/g) ?? []).length, 3);
  assert.match(html, /<main class="[^"]*group\/escolha[^"]*lg:data-\[painel=aberto\]:grid-cols-\[14rem_minmax\(0,1fr\)_22rem\]/);
  assert.match(html, /lg:group-data-\[painel=aberto\]\/escolha:grid-cols-2/);
  assert.doesNotMatch(html, /<aside aria-label="Anúncio escolhido"|data-painel/);
  assert.equal((html.match(/<main/g) ?? []).length, 1);
});
```

- [ ] **Step 2: Rodar e ver falhar** — `node --test tests/fluxo.test.cjs`.
- [ ] **Step 3: Implementar** as mudanças do `page.tsx`, a ação de exemplo, o retrato e a seção do `02-bancada.md`.
- [ ] **Step 4: Rodar e ver passar** — `node --test tests/fluxo.test.cjs tests/painel-anuncio.test.cjs` → PASS.
- [ ] **Step 5: Conferências do projeto** — `npm run -s typecheck`; lint nos arquivos mexidos; `npm run -s design:conferir` (0 erro, 34 avisos); `npm test` (todos passam).

### Task 5: Ver na tela e revisão independente

- [ ] **Step 1:** No retrato `/demo/design/inicio-painel` (servidor `bancada-design`, porta 3210), medir em 1024, 1280 e 1440 px: clique abre o painel sem trocar de endereço; colunas da grade (2 em 1024, 3 em 1280 e 1440); painel de 352 px, preso ao rolar; "Chamar no WhatsApp" visível sem rolar numa janela de 768 px de altura; contorno e `aria-current` no card escolhido; clicar em A e logo em B termina mostrando B; Esc e "Fechar" fecham e devolvem o foco ao card; sem rolagem lateral; nenhum laranja no painel. Em 360 e 768 px: o clique navega para `/anuncio/...` e nada do painel aparece. Com o painel aberto em 1280, encolher para 768: o painel some e a grade volta ao normal.
- [ ] **Step 2:** Revisão por outro agente (`ui-consistency:verifying`) com o checklist acima e os cinco itens do Review Focus.
