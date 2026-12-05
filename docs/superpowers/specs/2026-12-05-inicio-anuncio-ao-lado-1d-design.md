# Início, parte 1d — o anúncio abre ao lado da lista (computador)

Escrito em 05/12/2026. Situação: **desenho aprovado pelo Raniel no chat em 05/12/2026 ("Sim, siga")**. Plano de construção: [2026-12-05-inicio-anuncio-ao-lado-1d.md](../plans/2026-12-05-inicio-anuncio-ao-lado-1d.md).
Direção de onde vem: [05-direcao-escolhida.md](../../design-novo-frontend/05-direcao-escolhida.md), seção 6, parte 1d.
Partes anteriores (1a, 1b, 1c): PR 211.

## 1. O que é e por quê

Hoje, tocar num card abre a página inteira do anúncio. Para olhar outro, a pessoa volta para a lista.
No computador sobra tela: dá para mostrar o anúncio ao lado e deixar a lista no lugar. Assim a pessoa compara vários anúncios sem ir e voltar. É o que a variante 4 (escolhida pelo Raniel) mostrava na bancada.

## 2. Objetivos

- No Início, em tela de 1024 px ou mais, clicar num card abre um **painel de resumo** à direita. A lista não sai do lugar nem perde a posição.
- O painel traz o que a pessoa precisa para decidir e chamar o vendedor: fotos, título, preço, lugar, vendedor, começo da descrição e "Chamar no WhatsApp".
- Sempre há saída para a página inteira ("Ver anúncio completo") e um "Fechar".

## 3. O que não entra (de propósito)

- **Celular e tablet:** nada muda. O card continua abrindo a página inteira.
- **Busca e categoria:** ficam para depois. Só o Início ganha o painel.
- **Endereço:** não muda ao abrir o painel, e o "voltar" do navegador não fecha o painel (limite do caminho B, aceito pelo Raniel).
- **Favoritar dentro do painel:** fica de fora. O coração do card continua visível ao lado; dois corações do mesmo anúncio poderiam discordar. *(Decisão minha; no resumo que mostrei ao Raniel o favoritar estava no painel.)*
- **Detalhes da categoria, parecidos, denunciar, compartilhar:** continuam só na página inteira.

## 4. O que não pode acontecer

- O card deixar de ser um link de verdade. Sem JavaScript, com Ctrl/Cmd/Shift + clique ou com o botão do meio, ele abre a página do anúncio como hoje. Os buscadores continuam vendo o link.
- Um segundo botão laranja ou um segundo "Chamar no WhatsApp" na tela.
- Buscar os dados completos de todos os cards de antemão. Só o anúncio clicado é buscado.
- A mesma abertura contar duas visualizações.
- Mexer na página do anúncio (`/anuncio/...`) ou no comportamento dela.
- "Carregando…" solto, animação de entrada, biblioteca nova, cor ou tamanho escritos à mão.

## 5. Caminhos considerados

| Caminho | Como seria | Por que sim / por que não |
|---|---|---|
| A. Rota interceptada do Next | O endereço muda para o do anúncio e a página abre num painel; "voltar" fecha | Mexe na estrutura das rotas públicas; a página do anúncio fica num grupo separado de propósito (para responder "não encontrado" direito). Risco maior |
| **B. Painel de resumo (escolhido)** | Estado na própria tela; os dados do anúncio clicado vêm por uma ação do servidor | É o que a variante 4 mostrava; não toca na página do anúncio. Limite: endereço não muda e "voltar" não fecha |
| C. Não fazer painel | Página inteira, só cuidando da posição ao voltar | Abandona o que foi aprovado na bancada |

Escolha do Raniel no chat em 05/12/2026: **"Sim, caminho B"**. O GPT Sol recomendou o mesmo.

## 6. Como fica na tela (1024 px ou mais)

**Fechado (como hoje):** coluna da esquerda (Radar, "Para você") + coluna principal com as lojas e os anúncios.

**Aberto:** entra uma terceira coluna à direita, de 22rem (352 px), presa ao topo enquanto a página rola (`sticky`, abaixo do cabeçalho) e com rolagem própria se o conteúdo for mais alto que a tela. A grade "Mais recentes" passa a 2 colunas (1024 px) ou 3 colunas (1280 px ou mais) enquanto o painel está aberto; fechado, volta ao que é hoje. O trilho dos destaques pagos continua rolando de lado, como hoje.

**Quais cards abrem o painel:** os de "Mais recentes" e os de "Destaques" (patrocinados). Os de "Vistos há pouco" continuam abrindo a página inteira. *(Decisão minha.)*

**Card escolhido:** ganha contorno beringela e `aria-current="true"`.

**Dentro do painel, de cima para baixo:**

1. Linha de cima: "Fechar" (botão de 44 px com X e nome acessível).
2. Fotos: a peça oficial `Galeria`, em 4:3 (264 px de altura) em vez do quadrado da página. Quadrada, a foto teria 352 px e empurraria o WhatsApp para fora da tela num notebook de 768 px de altura. A proporção entra como opção da própria `Galeria`; na página do anúncio nada muda. *(Decisão minha.)*
3. Título (h2), preço, selo "Patrocinado" quando for pago, lugar, "há quanto tempo", "Aceita troca".
4. Vendedor: a peça oficial `CartaoVendedor`.
5. Contato: a peça oficial `BarraContato`, com o WhatsApp de 48 px (e "Conversar", se as conversas estiverem ligadas no painel admin). Sem coração e sem compartilhar.
6. Descrição: a peça `DescricaoAnuncio` (cortada, com "Ver descrição completa").
7. O aviso de segurança que a página já mostra ("Nunca pague nada antes de ver o produto").
8. "Ver anúncio completo": botão secundário que leva à página do anúncio.

**Estados:**

| Estado | O que aparece |
|---|---|
| Buscando os dados | Esqueleto (`Skeleton`) no formato do painel; o "Fechar" já funciona |
| Deu erro | Frase curta, "Tentar de novo" e "Ver anúncio completo" (o link do card) |
| Anúncio saiu do ar entre a lista e o clique | "Este anúncio saiu do ar." e "Fechar" |
| A pessoa clica em outro card | O painel troca de anúncio; a resposta atrasada do anterior é ignorada |
| A lista muda (filtro rápido, "Ver mais anúncios", "Anterior", "Limpar filtros") | O painel fecha. *(Decisão minha: o anúncio escolhido pode nem estar mais na lista nova.)* |
| A janela encolhe para menos de 1024 px | O painel some e a grade volta ao normal (só CSS); o card volta a abrir a página |
| O anúncio é da própria pessoa | Sem WhatsApp; aparece "Este anúncio é seu: ver Meus anúncios", como na página |

**Teclado e leitor de tela:** ao abrir, o foco vai para o título do painel; "Fechar" e a tecla Esc fecham e devolvem o foco ao card; o painel é um `<aside aria-label="Anúncio escolhido">` e avisa quando está buscando (`aria-busy`).

## 7. Como funciona por baixo

- **Clique:** `CardAnuncio` e `GradeAnuncios` continuam sendo peças do servidor, e o link do card não muda. `GradeAnuncios` ganha uma opção ("escolhível") que põe, em volta de cada card já desenhado, uma casca de cliente. Em tela de 1024 px ou mais e em clique simples no link do card, a casca segura a navegação e escolhe o anúncio; o coração continua funcionando sozinho. A casca desenha o contorno do card escolhido e marca o link dele com `aria-current="true"`. `CardAnuncio` não ganha estado nem vira peça de cliente.
- **Colunas da grade:** o contêiner do Início recebe um atributo quando o painel abre, e as classes do Tailwind da grade leem esse atributo (sem estilo escrito à mão).
- **Dados:** uma ação do servidor recebe o id e devolve o que o painel mostra, mais o que "Vistos há pouco" guarda (endereço curto, capa, data, patrocinado, nome do vendedor já tratado, preço de antes e UF; os dois últimos vêm de `completarCards`, como na página). Ela reaproveita a leitura que a página já usa (`anuncioPublico`) e a mesma regra do link do WhatsApp (anúncio ativo, telefone válido, não é o dono). Só anúncio ativo é devolvido; qualquer outro caso vira "saiu do ar". O número do WhatsApp não vai solto: vai só o link pronto, como a página já entrega.
- **Visualização:** abrir o painel conta uma visualização chamando `registrarEvento` direto, uma vez por abertura e sem palavra de busca, e guarda o card em "Vistos há pouco" (`guardarVisto`). **Não** se reaproveita a peça `RegistrarVisita`: ela lê a marca de busca e o endereço de origem, o que poderia grudar uma palavra de busca nesta contagem. O banco já ignora repetição do mesmo visitante.
- **Clique no WhatsApp:** contado pela própria `BarraContato`, como na página.
- **Onde mora:** peça nova de negócio em `src/components/anuncio/` (o painel e a casca que escolhe o card). Nenhum estilo novo fora das peças do `src/components/ui/`.

## 8. Regras e documentos que mudam

- **`DESIGN.md` primeiro:** a seção 9 ganha a peça "Painel do anúncio" na tabela de peças do negócio e um item em "Como cada peça do negócio deve ser", com o resumo das seções 6 e 4 deste documento.
- Depois o código.

## 9. Como será conferido

- Testes novos (`node --test`): a ação do servidor (devolve o resumo de um anúncio ativo; devolve "saiu do ar" para os outros; não devolve WhatsApp para o dono nem com telefone inválido); o Início continua com um link por card e marca as duas grades como escolhíveis; nada de painel no HTML inicial.
- `npm run typecheck`, lint nos arquivos mexidos, `npm run design:conferir`, `npm test`.
- **Na tela:** esta worktree não abre o Início (falta o banco). Entra um retrato novo em `/demo/design/` com anúncios de exemplo e uma busca de exemplo no lugar da ação do servidor, para medir no navegador em 1024, 1280 e 1440 px (painel, colunas, foco, Esc) e em 360 e 768 px (nada muda).
- Na prévia da Vercel: Corrente está sem anúncios hoje; só dá para ver o painel de verdade numa região que tenha anúncio.
- Revisão por um segundo agente (`ui-consistency:verifying`) antes de abrir o PR.

## 10. Entrega

- PR separado do 211, num ramo que parte do ramo atual. *(Decisão minha: esta parte é maior e não deve segurar as partes 1a a 1c.)*
- Sem banco, sem variável nova, sem biblioteca nova.
- O retrato novo fica em `/demo/design/`, que não tem bloqueio: se for para a main, abre para quem souber o endereço (mesma pendência da bancada, a decidir na hora do merge).
- Nada vai para a main nem para o site no ar sem o "sim" do Raniel.

## 11. Fica para quem constrói decidir

- Nomes dos arquivos e das peças novas, e como dividir a casca do card e o painel.
- Como a grade fica sabendo que o painel está aberto (atributo no contêiner + classes do Tailwind, sem estilo à mão).
- O formato exato do esqueleto.
