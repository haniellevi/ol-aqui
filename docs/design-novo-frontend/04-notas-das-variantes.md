# Notas das variantes do Início — 04/12/2026

Cinco desenhos do mesmo pedido ([03-pedido-das-variantes.md](03-pedido-das-variantes.md)): um por skill e um quinto, a **Combinada**, juntando o melhor de cada.
Para ver: `http://localhost:3210/demo/design` (como abrir: [02-bancada.md](02-bancada.md)).

**Quem escolhe é o Raniel.** Aqui estão só os fatos medidos e o que eu vi.

## 1. Como foi medido

- Cada variante aberta nas três molduras (360, 768 e 1280 px), nos cenários cheio e vazio.
- Contado por script dentro de cada moldura: rolagem lateral, letras abaixo de 12 px, alvos de toque abaixo de 44 px, fundos laranja visíveis.
- Caminho testado em cada uma: escrever "geladeira" (e "GELADEÍRA", com acento e maiúscula) → ver anúncios; escrever "trator azul" → a tela virar pedido no Radar com o texto já preenchido → apertar "Pedir no Radar" → ver o aviso de exemplo; no computador, tocar num anúncio → abrir o detalhe ao lado.
- Testes automáticos: `npx tsc --noEmit`, ESLint e `npm run design:conferir` (0 erro; 34 avisos de dívida antiga, nenhum novo). Busca manual por cor solta e tamanho à mão: nada.

Uma ressalva da medida: o navegador de teste usa mouse. As peças oficiais (`Chip`, `Input`, `Botao`) baixam de 44 para 36 px com mouse, de propósito (`DESIGN.md`, seção 4). Esses casos **não** foram contados como falha. Num tablet de verdade (toque) elas ficam com 44 px.

## 2. A tabela

| Critério | 1 · Impeccable | 2 · frontend-design | 3 · Tastemaker | 4 · UI/UX Pro Max | 5 · Combinada |
|---|---|---|---|---|---|
| Rolagem lateral (3 telas) | Não | Não | Não | Não | Não |
| Letras abaixo de 12 px | 0 | 0 | 0 | 0 | 0 |
| Alvos abaixo de 44 px no celular | 1 (logo, 32 px) | 0 | 1 (logo, 32 px) | 0 | 0 |
| Alvos abaixo de 44 px no tablet (da própria variante) | 1 (logo) | 1 (logo) | 6 (logo + os 5 itens do menu, 37 px) | 0 | 0 |
| Altura do campo da pergunta | 44 px | 48 px | 48 px | 44 px | 48 px |
| Botões laranja na tela inicial (site cheio) | 0 | 0 | 0 | 1 ("+ Anunciar") | 0 |
| Botões laranja quando não acha | 1 ("Pedir no Radar") | 1 ("Pedir no Radar") | 1 ("Pedir no Radar") | 1 ("+ Anunciar"; "Pedir no Radar" fica branco) | 1 ("Pedir no Radar") |
| Site vazio: o que a pessoa vê | Pedido no Radar já aberto | Só atalhos e 1 loja | "Tem algo para vender?" e 1 loja | Pedido no Radar aberto, botão apagado | Pedido no Radar aberto + saída para quem vende |
| Menu no tablet | No topo | No topo | No topo | No topo | No topo |
| Menu no computador | Na lateral | Na lateral | Na lateral | No topo | Na lateral |
| Tablet: colunas de anúncios | 3 | 3 | 3 | 3 | 3 |
| Computador: detalhe ao lado | Sim, com "Chamar no WhatsApp" | Sim, sem botão de contato | Sim, sem botão de contato | Sim, com "Chamar no WhatsApp" | Sim, com "Chamar no WhatsApp" |
| Acha com acento e maiúscula | Sim | Sim | Sim | Sim | Sim |
| Sem resultado → pedido já preenchido | Sim | Sim | Sim | Sim | Sim |
| Aviso de "exemplo, nada foi enviado" | Sim | Sim | Sim | Sim | Sim |
| Foge do `DESIGN.md` | Não | Sim: faixa beringela com borda recortada; traço grosso ao lado do item ativo | Não | Não | Não |
| Tamanho do código (linhas) | 485 | 506 | 437 | 492 | 568 |

Não medido:

- **Entende em 5 segundos:** é o teste do Raniel (olhar 5 segundos e dizer o que o site faz).
- **Peso da página:** `next dev` não é a versão publicada. Para medir, é preciso `next build`.

## 3. O que cada uma tem de melhor e de pior

**1 · Impeccable** — a mais completa. Melhor site vazio (o pedido no Radar já aparece), melhor computador (menu na lateral, lista e detalhe lado a lado, botão do WhatsApp). Pior: o campo ficou com 44 px, igual a qualquer outro campo, e o logo tem área de toque de 32 px.

**2 · frontend-design** — a de mais personalidade. A faixa beringela faz a pergunta ser a primeira coisa que o olho vê, e o atalho escreve na própria pergunta (um mecanismo só). Pior: a faixa contraria o `DESIGN.md` ("fundo frio com cartões brancos"); no site vazio o Radar não aparece até a pessoa escrever; o detalhe não tem botão de contato.

**3 · Tastemaker** — os melhores detalhes: "Limpar" escrito em vez de um X, ícone e número em cada atalho, a cidade no topo. Pior: no site vazio fala com quem vende e não com quem procura; o menu do tablet tem 37 px de altura; a lupa ficou colada no texto.

**4 · UI/UX Pro Max** — a que mais reaproveita peça oficial (usa a `BarraInferior` de hoje) e tem os textos mais claros ("Você não precisa digitar de novo"). Pior: por manter o "+ Anunciar" laranja, o "Pedir no Radar" virou botão branco — a saída principal da tela perde força; no computador o menu fica no topo; no site vazio o botão aparece apagado sem dizer por quê. A recomendação genérica da skill (roxo, verde, outra letra, carrossel de depoimentos) foi descartada por bater no `DESIGN.md`.

## 4. A Combinada (o que veio de onde)

| Parte | De onde veio | Por quê |
|---|---|---|
| Estrutura: resultado e pedido no mesmo lugar; menu embaixo / no topo / na lateral; lista e detalhe lado a lado | Impeccable | Foi a única sem falha de arranjo nas três telas |
| Pedido no Radar já aberto no site vazio | Impeccable | É a situação real de hoje: a tela nunca fica sem saída |
| Botão "Chamar no WhatsApp" no detalhe, com aviso de exemplo | Impeccable | Detalhe sem contato não serve para nada |
| Campo de 48 px com a lupa como botão | frontend-design | A pergunta precisa ser o maior controle da tela |
| Atalho que escreve na pergunta (não é um filtro separado) | frontend-design | Um mecanismo só para aprender, em vez de dois |
| Título que repete o que a pessoa escreveu ("Ainda não tem “trator azul” por aqui") | frontend-design | Confirma que o site entendeu |
| "Limpar" escrito; ícone e número em cada atalho; item ativo com fundo lilás e letra forte | Tastemaker | Palavra é mais clara que X; o número mostra que tem coisa ali |
| Cidade acima da pergunta ("Corrente e região") | Tastemaker | Diz logo que o site é daqui |
| Saída "Tem algo para vender? Anunciar" no site vazio, como botão secundário | Tastemaker | Site vazio também precisa chamar quem vende, sem disputar com o Radar |
| "Pode mudar o texto antes de pedir"; selo "Patrocinado" no detalhe | UI/UX Pro Max | Texto que tira a dúvida; regra da casa para item pago |

O que eu acrescentei por conta própria (confira):

- Logo com área de toque de 44 px (três das quatro tinham 32 px).
- Se a pessoa aperta "Pedir no Radar" com o pedido vazio, aparece "Escreva o que você procura." (em vez do botão apagado).
- A fileira de atalhos no celular não mostra a barra de rolagem (igual à `FaixaCategorias` oficial).
- Escrever o nome exato de uma categoria mostra a categoria inteira, para o número do atalho bater com o resultado.
- Tirei a frase "Se não achar, o seu pedido vai para o Radar": a promessa logo acima já diz isso. Menos texto.

Medida da Combinada: nenhuma rolagem lateral, nenhuma letra abaixo de 12 px, **nenhum alvo abaixo de 44 px nas três telas**, 0 laranja na tela inicial e 1 quando o pedido no Radar é a saída.

## 5. Decisões que são do Raniel

> **Decidido em 04/12/2026: o Raniel escolheu a variante 4 (UI/UX Pro Max).** Com ela, o laranja fica no "Anunciar" e a faixa beringela fica de fora. O que isso muda está em [05-direcao-escolhida.md](05-direcao-escolhida.md). O texto abaixo fica como registro de como estava a dúvida.

1. **O laranja.** O `DESIGN.md` diz duas coisas que se chocam nesta tela: "um botão laranja por tela" e "+ Anunciar" laranja na barra de baixo. Três skills (e a Combinada) deixaram o laranja só para "Pedir no Radar" e tiraram do "+ Anunciar". A Pro Max fez o contrário. Para ir para a tela de verdade, o `DESIGN.md` tem que escolher um dos dois.
2. **A faixa beringela** da frontend-design. É a mais marcante, mas muda a regra "fundo frio com cartões brancos". A Combinada ficou sem ela. Se quiser, dá para pôr a faixa na Combinada.
3. **Qual variante segue.** Minha recomendação é a Combinada.

## 6. O que não está pronto

- **Busca e categorias oficiais.** As regras do projeto mandam usar `CampoBusca` e `FaixaCategorias`. O pedido que eu escrevi para as skills não citou essas duas peças (falha minha), e nenhuma variante usa. A Combinada monta o campo com as mesmas classes do `CampoBusca`, mas não é a peça. Na tela de verdade, o caminho é o `CampoBusca` apontando para o próprio Início (formulário simples, funciona com internet fraca e sem JavaScript) e a `FaixaCategorias` adaptada.
- **A busca é literal.** "carro" não acha "Fiat Strada". Na tela de verdade entra a busca que já existe no site.
- **Lojas e pedidos não são tocáveis** na bancada (os endereços de verdade não abrem nesta worktree).
- **Revisão por um segundo agente** (`ui-consistency:verifying`) não foi feita. Entra quando a variante escolhida for para a tela de verdade.
- **Variante da página Planos** com a Taste Skill e os juízes (`web-design-guidelines`, crítica da Impeccable) do plano original: não feitos.
- Nada foi salvo no Git (sem commit), nada foi publicado.
