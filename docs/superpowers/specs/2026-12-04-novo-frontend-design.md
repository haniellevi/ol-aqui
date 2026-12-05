# Novo frontend do Mercado da Região — proposta de design

Data: 04/12/2026 · Situação: **caminho A escolhido pelo Raniel em 04/12/2026**; bancada de teste pronta ([02-bancada.md](../../design-novo-frontend/02-bancada.md)); quatro variantes do Início feitas (Impeccable, frontend-design, Tastemaker, UI/UX Pro Max) e uma quinta, a Combinada, pedida pelo Raniel; medidas em [04-notas-das-variantes.md](../../design-novo-frontend/04-notas-das-variantes.md). **Variante escolhida pelo Raniel em 04/12/2026: a 4 (UI/UX Pro Max)**; direção escrita em [05-direcao-escolhida.md](../../design-novo-frontend/05-direcao-escolhida.md). Falta: o "sim" do Raniel para a direção e, depois, o plano de construção do Início (etapa 5).

Base: [docs/design-novo-frontend/01-pesquisa-e-analise.md](../../design-novo-frontend/01-pesquisa-e-analise.md)

---

## 1. O que foi pedido e por quê

Pedido do Raniel (04/12/2026): analisar o projeto inteiro e melhorar o design. Minimalista, conceitual, inovador, usabilidade impecável e intuitiva, incrível no celular, no tablet e no computador. Usar as skills de design, comparar o resultado de cada uma, e fazer tudo numa worktree separada.

O porquê ainda não foi dito por ele. Minha leitura (é hipótese minha): o site funciona, mas não impressiona nem explica o que é, e isso atrapalha vender o plano para as lojas.

## 2. Metas e limites

**Metas**
- Quem abre o site entende em 5 segundos o que ele faz e o que tocar.
- Cada tela tem uma ação principal só.
- Celular, tablet e computador têm, cada um, um arranjo próprio — não a mesma tela esticada.
- Menos coisas na tela: menos caixas, menos botões, menos texto.

**Fora do escopo**
- Painel admin (é a onda 5 já prevista no `DESIGN.md`).
- Banco de dados, regras de negócio, cobrança.
- Produção: nada é publicado sem o "sim" do Raniel.

**O que seria um fracasso mesmo "ficando bonito"**
- Ficar pesado no celular de entrada ou na internet fraca.
- A dona Maria (62 anos, celular do neto) não saber o que fazer.
- Parecer startup ou site de fora, e não o comércio da cidade.
- Enfeite no lugar de clareza (animação de entrada, efeito de vidro, degradê).

## 3. Um conflito que precisa da sua decisão

"Conceitual e inovador" pode bater em três regras que você mesmo confirmou em 14/11/2026 no `DESIGN.md`:

| Regra atual | Onde bate |
|---|---|
| Sem animação de entrada, sem movimento contínuo | Skills como a Taste Skill pedem entrada animada |
| "Nunca refazer o site inteiro" — ondas pequenas | "Novo frontend" soa como refazer tudo |
| Sem biblioteca nova de interface sem o seu "sim" | Skills costumam sugerir bibliotecas de animação e de peças |

Minha proposta: **a inovação fica na ideia, não no enfeite.** As três regras continuam valendo. O que muda é a estrutura das telas.

## 4. Três caminhos

### A — "Uma pergunta só" (recomendado)

O site inteiro gira em torno de uma pergunta: **"O que você procura?"**

- O Início vira: marca, a pergunta, um campo grande e três atalhos. Mais nada acima da dobra.
- A pessoa escreve (ou fala). Se existe anúncio, aparece. Se não existe, **a mesma tela vira um pedido no Radar**, sem redigitar. Isso já é o princípio 2 do `PRODUCT.md` ("buscar e pedir são um só caminho"), só que hoje ele não aparece no desenho.
- Resolve o problema mais grave: o Início vazio. Uma pergunta nunca fica vazia, tenha o site 3 anúncios ou 3 mil.
- Mantém cores, letra, botões e peças atuais. Muda o arranjo.

Como fica em cada tela:

```
CELULAR (360)            TABLET (768)                   COMPUTADOR (1280+)
┌──────────────┐   ┌──┬─────────────────────┐   ┌──┬───────────────┬──────────────┐
│ M   Corrente │   │M │                     │   │M │ O que você    │              │
│              │   │  │  O que você         │   │  │ procura?      │  anúncio ou  │
│ O que você   │   │⌂ │  procura?           │   │⌂ │ [__________]  │  pedido      │
│ procura?     │   │⌕ │  [______________]   │   │⌕ │               │  aberto      │
│ [__________] │   │+ │                     │   │+ │ resultado     │  ao lado     │
│              │   │◎ │  Carros  Casas  Agro│   │◎ │ resultado     │              │
│ Carros Casas │   │☺ │                     │   │☺ │ resultado     │              │
│ Agro         │   │  │  perto de você      │   │  │ resultado     │              │
│              │   │  │  ▢ ▢ ▢              │   │  │               │              │
│ perto de você│   └──┴─────────────────────┘   └──┴───────────────┴──────────────┘
│ ▢ ▢          │   menu vai para a lateral       lista à esquerda, detalhe à direita
├──────────────┤   3 colunas de anúncios         (como e-mail): não perde a lista
│⌂  ⌕  +  ◎  ☺ │
└──────────────┘
```

Custo: médio. Mexe na estrutura do Início, da busca, da categoria e do Radar. Risco: mudar o Início muda o hábito de quem já usa (hoje é pouca gente, então o risco é baixo).

### B — Polir o que existe

Mantém a estrutura e passa tela por tela cortando excesso: um laranja por tela, menos caixas, tablet e computador com arranjo próprio.

Custo: baixo. Risco: baixo. **Limite:** não resolve o Início vazio nem fica "conceitual". É o que as ondas 0 a 4 já vinham fazendo.

### C — Identidade nova

Letra, cores, movimento e peças novas.

Custo: alto. Risco: alto. Joga fora decisões de três semanas atrás, sem pesquisa com usuário que justifique. **Não recomendo.**

### Minha escolha

**A, com a higiene do B por dentro.** O A entrega o "conceitual e inovador" sem custar peso nem confundir a dona Maria. O B entra como acabamento de cada tela migrada.

## 5. Como testar as skills e ver a diferença

Para a comparação ser justa: **mesma tela, mesmo pedido, mesmos dados, mesma régua.**

### 5.1 Bancada de teste (construir primeiro)

- Rota só de demonstração `/demo/design/<variante>`, no mesmo molde de `/demo/radar`. Não depende de login nem de banco.
- Dados fictícios fixos e marcados como "Exemplo": 20 anúncios, 6 lojas, 3 pedidos do Radar.
- Dois cenários por variante: **site cheio** e **site vazio** (o caso real de hoje).
- Página `/demo/design` que mostra cada variante em 360, 768 e 1280 px lado a lado.

### 5.2 A tela do teste

O **Início**. É a tela mais vista e a que tem o problema mais grave.

### 5.3 Uma variante por skill

| # | Skill | Papel no teste | Como uso |
|---|---|---|---|
| 1 | Impeccable | Gera a variante 1 | `shape` (planeja) → constrói → `distill` (enxuga) → `adapt` (três telas) → `polish` |
| 2 | frontend-design (Anthropic) | Gera a variante 2 | Pedido direto, sem etapas. É a linha de base |
| 3 | Tastemaker | Gera a variante 3 | Estuda 3 referências que você aprovar e aplica |
| 4 | Taste Skill | Gera a variante 4 | Só na página **Planos** (é feita para página de venda), com a entrada animada desligada |
| 5 | UI/UX Pro Max | Gera a variante 5 | **Só se você instalar.** Peço o sistema para "Marketplace P2P" e comparo com o `DESIGN.md` |
| 6 | Designer Skills | Não gera tela | `navigation-patterns`, `responsive-design` e `visual-hierarchy` viram a lista de exigências que todas as variantes recebem |
| 7 | Web Interface Guidelines | Juiz | Confere cada variante contra a lista de boas práticas |
| 8 | Impeccable `critique` + `audit` | Juiz | Dá nota de usabilidade e aponta falhas técnicas |
| 9 | ui-consistency | Trava | Só entra depois, quando a variante escolhida for para as telas de verdade |

### 5.4 A régua (igual para todas)

| Critério | Como mede |
|---|---|
| Entende em 5 segundos | Você olha cada variante por 5 segundos e diz o que o site faz |
| Uma ação principal | Contagem de botões laranja e de chamadas na primeira tela |
| Três telas | Captura em 360, 768 e 1280 px; sem rolagem lateral; arranjo próprio em cada uma |
| Toque e leitura | Alvos menores que 44 px e textos menores que 13 px (hoje: 3 e 7 no Início) |
| Regras da casa | `npm run design:conferir` sem dívida nova |
| Peso | Tamanho do que o celular baixa na primeira visita, comparado ao Início de hoje |
| Site vazio | A tela continua fazendo sentido sem nenhum anúncio |

Resultado: uma tabela com a nota de cada variante e as capturas lado a lado. **Quem escolhe é você.**

## 6. Etapas

| Etapa | O que sai | Precisa de você |
|---|---|---|
| 0. Pesquisa e análise | Feito em 04/12/2026 | — |
| 1. Escolha do caminho | A, B ou C | **Sim** |
| 2. Bancada de teste | `/demo/design` com dados fictícios e as três telas lado a lado | Não |
| 3. Variantes | Uma por skill, com a nota de cada uma | Instalar a Pro Max, se quiser a variante 5 |
| 4. Escolha da variante | Direção final escrita; proposta de mudança no `DESIGN.md` | **Sim** |
| 5. Telas de verdade | Uma onda por vez: Início → busca e categoria → anúncio → Radar → loja → Planos → conta | "Sim" para cada publicação |

Cada onda da etapa 5 é um PR pequeno, com o conferidor e a `ui-consistency` passando, como nas ondas 0 a 4.

## 7. O que fica para quem for construir

- Nome das peças novas e onde ficam.
- Largura exata em que o menu troca de baixo para a lateral (proposta: 768 px) e em que entra o painel duplo (proposta: 1024 px).
- Texto exato da pergunta do Início e dos três atalhos.

## 8. Escolhas que eu fiz sozinho (confira)

- Testar no **Início** e não em outra tela.
- Manter cores, letra e peças atuais em todas as variantes.
- Deixar o painel admin de fora.
- Não instalar a Bencium (pouco usada).
- Usar dados fictícios marcados como "Exemplo", nunca dados reais.
