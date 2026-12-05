# Pedido único das variantes do Início — caminho A, "Uma pergunta só"

Este é o **mesmo pedido** entregue a cada skill. A comparação só é justa se todas partirem daqui.
Leia também, antes de escrever uma linha: `DESIGN.md` (raiz, fonte única do visual), `PRODUCT.md` (raiz) e
[02-bancada.md](02-bancada.md).

## 1. A ideia

O Início do Mercado da Região passa a girar em torno de uma pergunta: **"O que você procura?"**

1. A pessoa chega e vê a marca, a pergunta e um campo grande. Em 5 segundos entende o que o site faz e o que tocar.
2. Ela escreve. Se existe anúncio que combina, os anúncios aparecem **na mesma tela**.
3. Se não existe, **a mesma tela vira um pedido no Radar**, com o que ela escreveu já preenchido — sem redigitar.
   (Princípio 2 do `PRODUCT.md`: "buscar e pedir são um só caminho".)

Promessa do produto (pode usar, inteira ou encurtada, sem mudar o sentido):
"Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região."

Quem usa: comprador de Corrente-PI e região, 16 a 70 anos, celular Android de entrada, internet fraca, lê pouco.
Teste de referência: a dona Maria, 62 anos, com o celular do neto, tem que saber o que fazer.

## 2. O que a tela precisa ter

Obrigatório:

- A pergunta e o campo, como o primeiro e mais forte elemento da tela.
- Atalhos de categoria logo abaixo (as categorias com mais anúncios; no cenário vazio, uma escolha fixa e curta).
- Resultado na mesma tela ao escrever: os anúncios que combinam, com `CardAnuncio` / `GradeAnuncios`.
- Sem resultado: o pedido no Radar na mesma tela, com o texto digitado já no campo do pedido, e um botão "Pedir no Radar".
  Ao enviar, mostrar um estado de confirmação que deixe claro que é exemplo (nada é enviado).
- Sem nada digitado e com anúncios: uma amostra do que há por perto (anúncios recentes), abaixo da pergunta.
- Lojas da região e pedidos do Radar podem aparecer, desde que não disputem com a pergunta.
- Navegação principal com os cinco destinos de hoje: Início, Buscar, Anunciar, Radar, Conta.

Proibido:

- Inventar anúncio, loja, número, depoimento ou "X pessoas online". Todo número sai de `dados`.
- Botão de microfone, de foto ou qualquer controle que não funcione de verdade.
- Dois botões laranja na mesma tela. Duas buscas. Duas listas de categorias. Dois blocos de lojas.

## 3. Os dois cenários (os dois têm que funcionar)

- **cheio:** 20 anúncios, 6 lojas, 3 pedidos.
- **vazio:** nenhum anúncio, 1 loja, nenhum pedido. É como o site está hoje.
  A tela **não pode** virar um aviso de vazio: a pergunta continua sendo o centro, e o pedido no Radar é a saída natural.

## 4. As três telas (exigências comuns)

Vêm das skills `responsive-design`, `navigation-patterns` e `visual-hierarchy`, ajustadas ao `DESIGN.md`.
Cada tamanho tem **arranjo próprio**; nenhum é o outro esticado.

| Tela | Largura da moldura | Navegação | Arranjo |
|---|---|---|---|
| Celular | 360 px | Barra fixa embaixo, 5 destinos, ícone com nome | Uma coluna; pergunta no alcance do polegar; anúncios em 2 colunas |
| Tablet | 768 px (`md`) | **Sai de baixo** e vai para a lateral ou para o topo; continua com ícone e nome | Usa a largura: 3 colunas de anúncios; nada de coluna estreita com sobra dos lados |
| Computador | 1280 px (`lg`/`xl`) | Lateral ou topo, sempre visível, nunca menu escondido | Lista e detalhe lado a lado: tocar num anúncio abre o detalhe ao lado, sem perder a lista |

Hierarquia (igual para todas):

1. Primeiro: a pergunta e o campo.
2. Segundo: os atalhos e o resultado.
3. Terceiro: lojas, pedidos, o que é de apoio.
4. Quarto: rodapé e letras miúdas.

Teste do olho apertado: desfocando a tela, a pergunta ainda tem que ser a primeira coisa.
Item ativo da navegação marcado por mais que cor (peso, sublinhado ou traço). Foco de teclado visível.

## 5. Regras da casa (do `DESIGN.md` — não negociáveis)

- Só tokens do tema e peças oficiais. **Nenhuma cor em hexadecimal, `rgb(` ou `hsl(`; nenhum `text-[..px]`, `h-[..px]`, `min-h-[..px]`.**
  (A pasta `src/components/demo/` é exceção no conferidor para essas duas regras, mas **as variantes não podem usar a exceção**: serão conferidas à mão.)
- Um botão laranja (`Botao` variante `primario`) por tela, com texto beringela. Nunca branco sobre laranja; nunca `text-laranja`.
- Letra: família única (Figtree, já carregada), pesos 400, 600 e 700. Nada abaixo de `text-legenda` (12 px).
- Toque: mínimo 44 px (`min-h-toque`, `size-toque`); ação principal 48 px (`min-h-acao`, `Botao tamanho="acao"`).
- Ícone só de `lucide-react`, sempre com palavra ao lado (exceções: lupa, coração, X, voltar).
- Movimento: só resposta ao toque (`olaki-acao` no botão, `olaki-toque` no card) e transição de cor. **Sem animação de entrada, sem movimento contínuo.**
- Só modo claro. Sem classes `dark:`.
- **Nenhuma biblioteca nova.** Nada de `framer-motion`, `motion`, `@radix-ui/*`, pacote de ícones etc. (o ESLint barra).
- Preço sempre visível; sem valor, "a combinar". "Patrocinado" escrito em item pago. "Loja verificada" escrito.
- Texto em português simples, frases curtas, sem inglês. Termos: "Entrar", "Anunciar", "Chamar no WhatsApp", "Pedir no Radar".

Peças para reutilizar (leia o arquivo antes de usar):

- `src/components/anuncio/card-anuncio.tsx` (`CardAnuncio`, aceita `semLink`) e `src/components/anuncio/grade-anuncios.tsx` (`GradeAnuncios`)
- `src/components/ui/botao.tsx`, `chip.tsx`, `vazio.tsx`, `badge.tsx`, `input.tsx`, `campo.tsx`, `textarea.tsx`, `icone-categoria.tsx`
- `src/components/ui/barra-inferior.tsx` (a barra de baixo de hoje; some a partir de `md`)
- Logo: `/logo/mercado-da-regiao-marca.svg` (nome) e `/logo/mercado-da-regiao-simbolo.svg` (símbolo), com `next/image`
- Formatação: `src/lib/formato.ts` (`preco`, `cidadeUf`, `quandoCard`)

## 6. Contrato técnico

- Dados: só `dadosDemo` de `src/components/demo/design/dados.ts`. A variante recebe `{ dados }: { dados: DadosDemo }`.
  **Não altere `dados.ts`.**
- Arquivo de entrada: `src/components/demo/design/variantes/<slug>.tsx`, exportando o componente combinado.
  Arquivos de apoio (partes com `"use client"`, CSS module) só dentro de `src/components/demo/design/variantes/<slug>/`.
- **Não toque em nenhum outro arquivo**: nem `variantes.tsx`, nem peças de `src/components/ui`, nem `globals.css`, nem as outras variantes.
- A busca é local: filtra `dados.anuncios` pelo texto (título, categoria, cidade), sem servidor. Ignore acentos e maiúsculas.
- Links para o resto do site (`/anunciar`, `/radar`, `/minha-conta`) podem existir, mas o caminho principal
  (perguntar → ver resultado → abrir detalhe / pedir no Radar) acontece na própria tela, com estado.
  Use `CardAnuncio` com `semLink` quando o toque abrir o detalhe ao lado.
- Componente do servidor por padrão; `"use client"` só na parte que precisa de estado.

## 7. Antes de entregar

1. `npx tsc --noEmit` sem erro nos seus arquivos.
2. `node_modules/.bin/eslint --no-eslintrc -c .eslintrc.json --ext .ts,.tsx src/components/demo/design/variantes` sem erro nos seus arquivos.
3. `npm run -s design:conferir` com 0 erro.
4. Busca manual nos seus arquivos por `#[0-9a-fA-F]{3,6}`, `rgb(`, `hsl(` e `-\[\d+px\]`: nenhuma ocorrência.
5. Conferir nos dois cenários.

Relate, no fim: o conceito em duas frases, as três decisões de desenho mais importantes e por quê, o que a skill pediu
e você **não** fez por bater nas regras da casa, e o que ficou incompleto.
