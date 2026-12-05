# Bancada de design — como funciona e como usar

Feita em 04/12/2026, depois que o Raniel escolheu o **caminho A ("Uma pergunta só")**.
Plano geral: [docs/superpowers/specs/2026-12-04-novo-frontend-design.md](../superpowers/specs/2026-12-04-novo-frontend-design.md).

## O que é

Uma página só para comparar desenhos: mostra **a mesma variante em celular (360 px), tablet (768 px) e computador (1280 px), lado a lado**, com dados de exemplo. Nada nela é real e ela não vai para produção sem "sim".

- Endereço: `/demo/design`
- Uma variante sozinha, em tela cheia: `/demo/design/<variante>?cenario=cheio` (ou `vazio`)

## Como abrir

Nesta worktree, o servidor chama `bancada-design` (porta 3210, em `.claude/launch.json`).
No terminal, dentro da pasta da worktree:

```bash
npm run dev -- --port 3210
```

Depois abra `http://localhost:3210/demo/design`.

O arquivo `.env.local` daqui tem **só valores fictícios** (endereços `.invalid`, que não existem). Por isso:

- o resto do site (Início, busca, conta) **não abre** nesta worktree — falta o banco de verdade;
- o console mostra erro do Clerk ("failed to load script") e o Next mostra um selo "Issues". É esperado e não afeta a bancada.

## Os três controles

| Controle | Opções | Para quê |
|---|---|---|
| Variante | Atual, Base, 1 a 5 | Escolhe o desenho |
| Cenário | Site cheio, Site vazio | Cheio = 20 anúncios, 6 lojas, 3 pedidos. Vazio = como o site está hoje (nenhum anúncio, 1 loja) |
| Tamanho | 50%, 75%, Tamanho real | Encolhe as molduras para caberem na tela. A largura de dentro continua 360/768/1280 |

## Variantes que já existem

| Variante | O que é |
|---|---|
| **Atual** | O site no ar (`mercadodaregiao.com.br`) dentro das molduras. É a comparação. Não tem cenário de exemplo |
| **Base** | A matéria-prima sem desenho: os mesmos dados que toda variante recebe, com as peças oficiais (`GradeAnuncios`, `CardAnuncio`, `Vazio`, `Botao`, `Badge`) |
| **1 · Impeccable** | "Uma pergunta só" desenhada com a skill Impeccable |
| **2 · frontend-design** | A mesma tela com a skill oficial da Anthropic (tem a faixa beringela) |
| **3 · Tastemaker** | A mesma tela com a Tastemaker |
| **4 · UI/UX Pro Max** | A mesma tela com a UI/UX Pro Max |
| **5 · Combinada** | O melhor das quatro juntas. É a que a bancada abre primeiro |

O pedido único dado às skills está em [03-pedido-das-variantes.md](03-pedido-das-variantes.md); as medidas e a comparação, em [04-notas-das-variantes.md](04-notas-das-variantes.md).

## Retrato do topo do Início (partes 1a, 1b e 1c)

`/demo/design/inicio-topo` mostra só a região de cima do Início de verdade (a pergunta, a busca, os atalhos de categoria, o assistente de primeiros passos e a linha do título com "Criar anúncio"), com as mesmas peças. Serve para ver a mudança nesta worktree, onde o Início não abre. Não tem cabeçalho nem sugestões de busca (as duas coisas pedem o banco). Se a faixa do Início mudar, o retrato precisa mudar junto.

## Retrato do painel do anúncio (parte 1d)

`/demo/design/inicio-painel` mostra o miolo do Início de verdade (as três colunas, os destaques e "Mais recentes") com o painel do anúncio, usando as mesmas peças (`EscolhaAnuncio`, `GradeAnuncios`, `PainelAnuncio`). Os anúncios são de exemplo e o resumo vem de `src/components/demo/design/acoes-demo.ts`, que não lê o banco. De 1024 px para cima, clicar num card abre o resumo ao lado. Alguns cards respondem de propósito de outro jeito, para ver cada estado: a geladeira demora, o conserto de ar-condicionado dá erro, o carrinho de bebê saiu do ar e os vestidos de festa são "seu anúncio". O "Chamar no WhatsApp" do exemplo não tem número. Se o miolo do Início mudar, o retrato precisa mudar junto.

## Arquivos

| Arquivo | Papel |
|---|---|
| `src/app/demo/design/page.tsx` | A bancada (molduras e controles) |
| `src/app/demo/design/[variante]/page.tsx` | Uma variante em tela cheia |
| `src/components/demo/design/dados.ts` | Dados de exemplo: `dadosDemo("cheio" \| "vazio")` |
| `src/components/demo/design/variantes.tsx` | Lista das variantes e das três telas |
| `src/components/demo/design/variantes/base.tsx` | A variante Base |

## Como entra uma variante nova

1. Criar `src/components/demo/design/variantes/<nome>.tsx`, recebendo `{ dados }`.
2. Acrescentar uma linha em `VARIANTES` (`variantes.tsx`) com nome, origem (a skill) e uma frase.
3. Conferir nos dois cenários e nas três telas.

Regras para toda variante (para a comparação ser justa):

- usar só os dados de `dadosDemo`; não inventar anúncio, loja nem número;
- usar as peças oficiais e os tokens do `DESIGN.md`; nada de cor em hexadecimal nem tamanho à mão. **Exceção, aprovada pelo Raniel em 05/12/2026:** a busca e os atalhos de categoria podem ser montados na própria variante, fora de `CampoBusca` e de `FaixaCategorias`, porque é justamente esse formato que a bancada compara (`DESIGN.md`, seção 9, "Exceção da bancada"). Vale só para `src/components/demo/design/variantes/`;
- sem animação de entrada, sem modo escuro, sem biblioteca nova;
- fazer sentido no cenário vazio.

**Atenção:** a pasta `src/components/demo/` é exceção em duas regras do conferidor ("cor solta" e "tamanho à mão"). Então, para as variantes, essas duas regras precisam ser conferidas à mão antes de dar a nota.

## Conferido em 04/12/2026

- `npx tsc --noEmit`: sem erro.
- ESLint nos arquivos novos: sem erro nem aviso.
- `npm run design:conferir`: 0 erro (34 avisos de dívida antiga, nenhum novo).
- Ordem das classes: os arquivos novos estão em ordem.
- No navegador: as três molduras medem 360, 768 e 1280 px por dentro, sem rolagem lateral; cenários cheio e vazio trocam; a variante Atual carrega o site no ar.

**Não foi feito:** revisão por um segundo agente (`ui-consistency:verifying`). A bancada é ferramenta interna; essa revisão entra quando as variantes forem para telas de verdade.

## Limites conhecidos

- A variante Atual depende de internet e do site no ar aceitar ser mostrado dentro de moldura (hoje aceita).
- As fotos dos anúncios são quadros lisos com o nome do item e a palavra "Exemplo". Não há foto de verdade.
- O peso da página não dá para medir aqui (`next dev` não é a versão publicada). Para medir, é preciso `next build`.
