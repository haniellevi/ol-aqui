# Direção escolhida para o Início — 04/12/2026

**Escolha do Raniel: variante 4 · UI/UX Pro Max** (respondeu "4" no chat em 04/12/2026).
Situação: direção escrita, **esperando o "sim" do Raniel** para virar plano de construção. Nada foi construído na tela de verdade.

Comparação das cinco: [04-notas-das-variantes.md](04-notas-das-variantes.md). Para ver a 4: `http://localhost:3210/demo/design?variante=pro-max`.

## 1. O que a escolha já decide

| Assunto | Fica assim | Muda o `DESIGN.md`? |
|---|---|---|
| O laranja | Só no "Anunciar". "Pedir no Radar" é botão branco (secundário) | Não. É o que o `DESIGN.md` já diz |
| Menu no celular | A barra de baixo oficial (`BarraInferior`), sem mexer | Não |
| Menu no tablet e no computador | No topo, com ícone e nome. Sem menu lateral | Não |
| Faixa beringela | Fora | Não |
| Fundo | Frio, com cartões brancos | Não |

Ou seja: a variante 4 é a que **menos mexe nas regras**. As duas dúvidas que eu tinha deixado para você (o laranja e a faixa) ficam resolvidas por ela.

*Corrigido em 04/12/2026:* uma linha do `DESIGN.md` mudou, sim. É o item que descrevia a barra de busca do Início (seção 9); ele agora descreve a pergunta no topo. Cores, letras, botões e as regras com nome continuam iguais.

## 2. Como a tela fica

De cima para baixo, igual nas três telas (o que muda é a largura e o número de colunas):

1. **Cabeçalho**: marca; no tablet e no computador, os cinco destinos (Início, Buscar, Anunciar, Radar, Conta).
2. **A pergunta**: "O que você procura?", uma frase de promessa e o campo de busca.
3. **Atalhos de categoria**: uma fileira que rola no celular e quebra em linhas no computador.
4. **Resultado na mesma tela**: 2 colunas no celular, 3 no tablet e no computador.
5. **Não achou**: bloco "Peça no Radar" com o texto já preenchido.
6. **Apoio**: lojas da região e pedidos no Radar, embaixo, sem disputar com a pergunta.
7. **No computador**: o anúncio tocado abre ao lado da lista.

## 3. Consertos que entram junto (a variante 4 tinha, medido)

| Defeito na bancada | Conserto na tela de verdade |
|---|---|
| No site vazio, "Pedir no Radar" aparece apagado sem dizer por quê | Botão sempre aceso; se o pedido estiver vazio, aparece "Escreva o que você procura." |
| A fileira de atalhos mostra a barra de rolagem no celular | Esconder, como a `FaixaCategorias` oficial faz |
| O campo foi montado à mão | Usar a peça oficial `CampoBusca` (regra do projeto) |
| Dois botões de anunciar na mesma tela | Decidir na parte 1c (ver abaixo) |

*Corrigido em 04/12/2026, ao ler o código:* eu tinha escrito que hoje o celular mostra dois laranjas no Início. Não mostra. O site já resolve isso: no Início e na busca, pelo celular, o "+ Anunciar" da barra de baixo perde o laranja, e o laranja fica com o "Criar anúncio" do topo (no Início) ou com o "Pedir no Radar" (na busca sem resultado). No tablet e no computador, sim, aparecem dois laranjas no Início: o "Anunciar" do cabeçalho e o "Criar anúncio" da página. Isso fica para a parte 1c, que é a que mexe no cabeçalho.

## 4. O que o Início de hoje tem e a bancada não mostrou

A bancada é um Início simplificado. O de verdade ([page.tsx](../../src/app/(publico)/page.tsx)) tem mais coisa, e **nada disso pode sumir**:

| Peça de hoje | Para onde vai |
|---|---|
| Destaques pagos ("Patrocinado") | Continua, logo abaixo dos atalhos, antes dos recém-chegados. É receita |
| Lojas da região (pagas primeiro) | Continua, no bloco de apoio |
| Coração de favoritos nos cards | Continua |
| Filtros rápidos (só na cidade, até R$ 100, menor preço) | Continuam, junto do título do resultado |
| "Ver mais anúncios" (páginas) | Continua |
| Vistos há pouco, assistente, rodapé | Continuam |
| Textos e blocos ligados/desligados pelo painel admin | Continuam vindo do painel. A pergunta e a promessa entram como texto padrão que o painel pode trocar |
| Menu "Categorias" | Sai: os atalhos tomam o lugar (uma lista de categorias só por tela) |
| Chamada do Radar na lateral | Sai da lateral: o Radar passa a aparecer quando a busca não acha |

## 5. Como funciona por baixo (em palavras simples)

- **Busca**: o `CampoBusca` oficial manda a pessoa para a página de busca que já existe (`/busca`), com o que ela escreveu no endereço. Funciona com internet fraca e sem JavaScript, e o endereço pode ser compartilhado.
  - *Corrigido em 04/12/2026, ao ler o código:* eu tinha escrito que a busca mandaria para o próprio Início. Não vale a pena: a página de busca já tem filtros, páginas e a "busca que entende"; repetir isso no Início criaria dois endereços para o mesmo resultado. Para quem usa, a diferença não aparece: o campo continua no topo e o resultado vem embaixo.
- **Atalho de categoria**: é um link para a página da categoria.
- **Pedir no Radar**: **já existe.** Quando a busca não acha, a página de busca oferece "Pedir no Radar" com o texto e os filtros já preenchidos (peça `VazioBusca`). Não foi preciso construir.
  - *Atenção:* ali o site de hoje faz o contrário da variante 4: "Pedir no Radar" é o botão laranja e o "+ Anunciar" da barra fica sem laranja. Não mexi. Fica para você decidir na parte 1c.
- **Detalhe ao lado no computador**: é peça nova (a página do anúncio aberta ao lado da lista). É a parte mais trabalhosa.

## 6. Ordem de construção (cada parte é um PR pequeno)

| Parte | O que entra | Risco |
|---|---|---|
| 1a | A pergunta no topo do Início, com a busca oficial na largura toda. Plano: [2026-12-04-inicio-pergunta-1a.md](../superpowers/plans/2026-12-04-inicio-pergunta-1a.md) | Baixo |
| 1b | Atalhos de categoria (peça oficial `FaixaCategorias`) no lugar do menu "Categorias"; "Criar anúncio" vai para a linha do título dos anúncios. **O Radar fica onde está**: a chamada dele no Início é um bloco que o painel admin liga e escreve; tirar é decisão de negócio, não de desenho. Plano: [2026-12-04-inicio-atalhos-1b.md](../superpowers/plans/2026-12-04-inicio-atalhos-1b.md) | Baixo |
| 1c | Um laranja no Início do tablet para cima: fica o atalho do cabeçalho; "Criar anúncio" vira botão branco (decisão do Raniel em 04/12/2026: "Só o do cabeçalho"). O cabeçalho não mudou: lendo o código, ele já tem logo (Início), busca, Radar, Anunciar e Conta de 768 px para cima, e o "Anunciar" do topo já some no celular. Plano: [2026-12-04-inicio-um-laranja-1c.md](../superpowers/plans/2026-12-04-inicio-um-laranja-1c.md) | Baixo |
| 1d | Detalhe do anúncio ao lado, só no computador | Médio |

Cada parte passa por `npm run lint`, `npm run typecheck`, `npm run design:conferir`, pela revisão de um segundo agente (`ui-consistency:verifying`) e pelo checklist de 360 px. Nada vai para o site no ar sem o seu "sim" em cada publicação.

## 7. O que continua em aberto

- **Categoria: qual peça.** A regra manda usar `FaixaCategorias`; ela existe mas nunca foi usada, e a variante 4 usou `Chip`. No plano eu comparo as duas no código e escolho a que já faz o serviço. Se precisar mudar regra, eu paro e pergunto.
- **Altura do campo.** Na 4 ele tem 44 px (igual aos outros campos). Na Combinada tinha 48 px. Fica 44, que é o da peça oficial, a não ser que você peça maior.
- **Peso da página**: só dá para medir depois da parte 1a, com `next build`.
- **Teste dos 5 segundos**: é seu, na bancada.

## 8. O que não foi feito

- Nenhum código da tela de verdade foi escrito.
- Nada foi salvo no Git (sem commit), nada foi publicado.
- As outras telas (busca, categoria, anúncio, Radar, loja, Planos, conta) vêm depois do Início, uma onda por vez.
