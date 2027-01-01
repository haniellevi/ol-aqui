---
name: Mercado da Região
description: Shopping digital e classificados regionais, com o Radar de Negócios. "aqui o seu anúncio aparece."
colors:
  beringela: "#4b1248"
  laranja: "#ff6a13"
  laranja-escuro: "#b84010"
  verde: "#12a150"
  verde-escuro: "#0e7a3d"
  fundo: "#f7f8fa"
  cartao: "#ffffff"
  texto: "#342b3b"
  texto-suave: "#5e5266"
  borda: "#e6e0e9"
  borda-campo: "#968b9e"
  selecao: "#f0eaf5"
  perigo: "#b91c1c"
  perigo-fundo: "#fef2f2"
  aviso: "#b45309"
  aviso-fundo: "#fffbeb"
  sucesso-fundo: "#ecf8f1"
  patrocinado-fundo: "#ffe4d1"
  coracao: "#e11d48"
typography:
  vitrine:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "clamp(1.375rem, 1.1rem + 1.6vw, 2rem)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.02em"
  preco-anuncio:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.02em"
  titulo:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  secao:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  preco-card:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
    lineHeight: 1.25
  titulo-card:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.35
  corpo:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  botao:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: 1.45
  rotulo:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 600
    lineHeight: 1.45
  legenda:
    fontFamily: "Figtree, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  campo: "10px"
  card: "14px"
  folha: "20px"
  cheio: "9999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "20px"
  "6": "24px"
  "8": "32px"
  toque: "44px"
  acao-principal: "48px"
  controle-mouse: "36px"
components:
  button-primary:
    backgroundColor: "{colors.laranja}"
    textColor: "{colors.beringela}"
    typography: "{typography.botao}"
    rounded: "{rounded.campo}"
    padding: "0 16px"
    height: "48px"
  button-secondary:
    backgroundColor: "{colors.cartao}"
    textColor: "{colors.beringela}"
    typography: "{typography.botao}"
    rounded: "{rounded.campo}"
    padding: "0 16px"
    height: "44px"
  button-whatsapp:
    backgroundColor: "{colors.verde-escuro}"
    textColor: "{colors.cartao}"
    typography: "{typography.botao}"
    rounded: "{rounded.campo}"
    padding: "0 16px"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.cartao}"
    textColor: "{colors.perigo}"
    typography: "{typography.botao}"
    rounded: "{rounded.campo}"
    padding: "0 16px"
    height: "44px"
  button-text:
    textColor: "{colors.laranja-escuro}"
    typography: "{typography.botao}"
    height: "44px"
  input:
    backgroundColor: "{colors.cartao}"
    textColor: "{colors.texto}"
    typography: "{typography.corpo}"
    rounded: "{rounded.campo}"
    padding: "0 12px"
    height: "44px"
  chip:
    backgroundColor: "{colors.cartao}"
    textColor: "{colors.beringela}"
    typography: "{typography.botao}"
    rounded: "{rounded.cheio}"
    padding: "0 12px"
    height: "44px"
  chip-active:
    backgroundColor: "{colors.selecao}"
    textColor: "{colors.beringela}"
  card-anuncio:
    backgroundColor: "{colors.cartao}"
    rounded: "{rounded.card}"
    padding: "10px"
  nav-bottom:
    backgroundColor: "{colors.cartao}"
    textColor: "{colors.texto-suave}"
    typography: "{typography.legenda}"
    height: "56px"
  nav-bottom-active:
    textColor: "{colors.beringela}"
  header:
    backgroundColor: "{colors.cartao}"
    height: "52px"
---

# Design System: Mercado da Região

> **Este é o único documento que manda no visual.** Versão 2 de 14/12/2026.
> Marca e tom de voz: [docs/MARCA.md](docs/MARCA.md). Regras de uso para gente leiga: [docs/USABILIDADE.md](docs/USABILIDADE.md). Produto e público: [PRODUCT.md](PRODUCT.md).
> Se outro documento disser um número diferente (tamanho, cor, altura), **vale o que está aqui**.
> As pesquisas que sustentam cada decisão estão em [docs/design-system/pesquisa/](docs/design-system/pesquisa/). As versões antigas estão em [docs/design-system/historico/](docs/design-system/historico/).

## 0. Sistema visual 2 · A feira da cidade

A pessoa precisa identificar a região, comparar preços e falar com o vendedor mesmo com a conexão lenta. Estes padrões se aplicam às peças compartilhadas e ao caminho de compra.

| Momento | Hierarquia e comportamento |
|---|---|
| Escolher onde comprar | Marca e cidade na mesma linha. Cidade em superfície de seleção. No celular a barra inferior marca a página atual por forma e por texto. |
| Procurar | Caixa de busca branca com contorno interno e lupa em superfície de seleção. Campo e botão têm 44 px úteis de altura. A lista de sugestões só consulta enquanto a pessoa interage. De 768 a 1023 px, a busca do cabeçalho usa uma segunda linha. |
| Comparar | Título da vitrine em beringela, filtros arredondados com marca de seleção. Uma faixa horizontal de patrocinados, com controles de avanço e retorno e a etiqueta na base da foto, deixa os recentes ao alcance. |
| Ver resultados | Em lista, foto lateral, título de 14 px, preço de 16 px e cidade. Em grade, foto 4:3 e o mesmo preço. Filtros ativos podem ser retirados um a um. |
| Decidir | No anúncio, preço atual de 24 px, preço anterior somente se válido, cidade, foto inteira, vendedor e contato. A foto ampliada e as recomendações podem esperar. |
| Voltar | O anúncio preserva o endereço da busca. O atalho de histórico só aparece quando há itens vistos. |

As três propostas em [docs/marca/propostas](docs/marca/propostas/) são estudos independentes. A marca aplicada continua sendo a da seção 6.

### Histórico da aplicação

As decisões foram tomadas pelo Raniel em 14/11/2026. **A base já está no código (onda 0):** fonte Figtree, régua de letras, `laranja-escuro` novo, alturas de 44/48 px, logo novo, botão único (`Botao` como casca do `Button`), preço do card em 16 px e o conferidor (`npm run design:conferir`).

As ondas 1 a 4 (casca, Início, anúncio e área logada) já estão no código. Na onda 5 foram unificados os seletores do painel e a tabela da vitrine. Em 14/12/2026, a lista do conferidor ficou vazia e o lint passou a exigir zero avisos. As verificações automáticas não substituem a revisão de cada tela em 360 px.

**Tela nova ou tela mexida segue este documento.** Ao mexer numa tela, leve a tela inteira para a regra nova.

## 1. Para quem e com que cara

**Público que decide o visual:** o comprador da região no celular. Android de entrada, tela de 360 a 412 px, internet fraca, muitas vezes no sol, de 16 a 70 anos, vive no WhatsApp. Teste de referência: a dona Maria, 62 anos, com o celular do neto. Lojista e painel admin seguem as mesmas regras, com densidade maior só onde este documento permite.

**Tom: vizinho de confiança.** Caloroso, simples e sério, como o comércio conhecido da cidade. Sem cara de startup, sem cara de encarte de promoção.

**Norte criativo: "A feira da cidade".** Cada anúncio é uma barraca organizada: foto de verdade, preço à vista e o vendedor a um toque, no WhatsApp.

**Só modo claro.** Não criar valores de modo escuro.

Características:
- Beringela para marca, títulos e texto de ação; laranja para o único botão principal e para o pin do logo.
- Fundo frio `fundo` com cartões brancos.
- Uma família de letra (Figtree), três pesos.
- Hierarquia por tamanho, peso e espaço, nunca por enfeite.
- Peças do shadcn/ui (sobre Base UI) ligadas aos tokens da marca.

## 2. Cores

Os tokens da interface ficam em `src/app/globals.css` (`@theme`). Nunca escreva cor em hexadecimal num componente.
Para foto, capa, banner e QR, que precisam de valores de cor fora do CSS, use `src/lib/cores-arte.json`. A beringela e o branco correspondem a `beringela` e `cartao` do tema, com teste de sincronização. Os tons exclusivos da ilustração da capa não entram na paleta de controles. A cor escolhida pela loja continua vindo dos dados.

| Token | Valor | Uso |
|---|---|---|
| `beringela` | `#4b1248` | Marca, nome do logo, títulos, texto sobre laranja, ícones, navegação ativa |
| `laranja` | `#ff6a13` | Fundo do botão principal, pin do logo, "+ Anunciar". **Nunca como cor de texto** |
| `laranja-escuro` | `#b84010` | Links, botão de texto, anel de foco, cursor dos campos |
| `verde-escuro` | `#0e7a3d` | Só o botão "Chamar no WhatsApp" e mensagens de sucesso, com texto branco |
| `verde` | `#12a150` | Só ícones e selos; nunca fundo de texto |
| `fundo` | `#f7f8fa` | Fundo das telas |
| `cartao` | `#ffffff` | Cartões, folhas, formulários |
| `texto` | `#342b3b` | Corpo de texto |
| `texto-suave` | `#5e5266` | Cidade, data, legendas, item inativo |
| `borda` | `#e6e0e9` | Bordas de cartão e divisórias |
| `borda-campo` | `#968b9e` | Contorno de campos, chips e controles |
| `selecao` | `#f0eaf5` | Chip selecionado, navegação ativa, círculo de ícone de categoria |
| `perigo` / `perigo-fundo` | `#b91c1c` / `#fef2f2` | Erros, apagar, denunciar |
| `aviso` / `aviso-fundo` | `#b45309` / `#fffbeb` | "Em análise", plano vencendo |
| `sucesso-fundo` | `#ecf8f1` | Caixa de sucesso, com texto `verde-escuro` |
| `patrocinado-fundo` | `#ffe4d1` | Etiqueta "Patrocinado", com texto beringela |
| `coracao` | `#e11d48` | Coração de favorito salvo |

### Contraste conferido (mínimo 4,5:1 para texto)

| Par | Contraste | Pode? |
|---|---|---|
| Beringela sobre laranja | 4,95 | Sim |
| Branco sobre laranja | 2,87 | **Não** |
| Laranja como texto sobre branco | 2,87 | **Não** |
| Laranja-escuro sobre branco | 5,56 | Sim |
| Laranja-escuro sobre `fundo` | 5,23 | Sim |
| Laranja-escuro sobre `selecao` | 4,71 | Sim |
| Branco sobre verde-escuro | 5,43 | Sim |
| Branco sobre verde | 3,37 | Só ícone |
| Texto-suave sobre branco | 7,31 | Sim |

### Regras com nome
- **Laranja Calado.** Sobre laranja, o texto é beringela. Branco sobre laranja é proibido.
- **Laranja não escreve.** O laranja `#ff6a13` nunca é cor de letra. Texto laranja é sempre `laranja-escuro`.
- **Um Laranja.** Um botão laranja por tela. A caixa de busca não é laranja.
- **Verde é do WhatsApp.** Verde não vira cor de preço nem de promoção. O assistente de primeiros passos também pode usar o fundo verde-claro `sucesso-fundo`, com ações em beringela.
- Proibido: roxo violeta vivo, bege, `laranja-claro` como superfície.

## 3. Letras

**Família única: Figtree** (Google Fonts, gratuita), carregada por `next/font/google` com os pesos 400, 600 e 700 e `display: "swap"`. Motivos (pesquisa 04): é mais estreita que a Poppins, tem números alinhados para preço, o arquivo é pequeno e o desenho é caloroso.

```ts
import { Figtree } from "next/font/google";
const figtree = Figtree({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-figtree", display: "swap" });
```

### Régua de tamanhos (celular e computador)

| Papel | Tamanho | Peso | Classe |
|---|---|---|---|
| Vitrine (só o h1 do Início) | 22 a 32 px | 700 | `text-vitrine` |
| Preço na página do anúncio | 20 px no celular, 24 px no computador | 700 | `text-2xl md:text-3xl` |
| Título da tela | 16 px (20 px a partir de 768 px) | 600 | `text-titulo` |
| Título de seção | 14 px em grupos repetidos no celular, demais 16 px | 600 | `text-lg font-semibold` |
| Preço no card | 16 px | 700 | `text-lg font-bold` |
| Título no card (até 2 linhas) | 13 px na grade móvel, 14 px na lista e no computador | 400 | `text-rotulo`, `text-base` |
| Texto normal | 14 px | 400 | `text-base` |
| Botão | 14 px | 600 | `text-base font-semibold` |
| Rótulo e texto de apoio | 13 px | 600 / 400 | `text-sm`, `text-rotulo` |
| Legenda (cidade, data, barra de baixo) | 12 px | 400 | `text-legenda` |
| Letra dentro de campo | 16 px no toque, 14 px com mouse | 400 | automático no `globals.css` |

### Regras com nome
- **Piso 12.** Nenhuma letra abaixo de 12 px, em lugar nenhum.
- **Preço manda.** O preço é sempre o texto mais forte do card: peso 700, beringela, nunca menor que o título. Use `tabular-nums` em todo preço e número em coluna.
- **Três Pesos.** Só 400, 600 e 700. O 700 é do preço, da vitrine e do logo.
- **Régua.** Nada de tamanho escrito à mão (`text-[13px]`, `h-12`). Use os nomes da régua.
- **Zoom Livre.** Tamanhos em rem e zoom nunca travado. Com menos de 19 rem disponíveis, usar o símbolo no cabeçalho, separar a busca das categorias, empilhar os cartões e distribuir a navegação por linhas com rótulos completos.
- **Modo fácil do Radar** continua com corpo de 18 px e título de 24 px.

### Densidade no celular

Em Minha conta e Meus anúncios, reservar espaço para a Lia no topo, inclusive na lixeira. Em Dados de acesso, usar 14 px no menu Conta e 16 px no título da seção (Perfil e e-mail ou Segurança). O aviso de verificação para quem gerencia a loja usa 16 px e dispensa a moldura do formulário. Na galeria do painel, usar subtítulos de 14 px e permitir que o texto dos botões ocupe mais de uma linha.

Na gestão da loja e na comparação de planos, a Lia ocupa espaço próprio na página, sem balão nem convite sobre o conteúdo. Manter o acesso à conversa quando estiver habilitada. No desempenho da loja, mostrar os indicadores em 16 px, com a explicação completa em “Como ler os números”. Em Produtos, manter uma introdução curta e a explicação disponível por expansão.

No painel móvel, usar subtítulos de 14 px em 600 nas seções repetidas, inclusive em Visitas. O resumo das avaliações da Lia usa 16 px. Filtros, abas e controles precisam de 44 px de toque, com a rolagem horizontal restrita à faixa de opções.

Na galeria do painel, quando faltar largura com a letra ampliada, colocar uma aba por linha e mostrar os dados de cada mês com seus rótulos. Quebrar o texto entre palavras e manter a moeda junto do valor.

Na conta, nas listas de trabalho, nos planos e no painel, usar títulos de tela de 16 px, seções repetidas de 14 px em 600 e 8 px entre blocos relacionados. Cartões repetidos podem usar 8 px internos. Conversas, atendimento e avisos podem usar 4 px acima e abaixo do texto dentro da linha tocável de pelo menos 44 px. Reservar o seminegrito para mensagens novas. Na barra inferior, usar peso 400 nos destinos inativos. Cobranças individuais do painel podem usar 14 px em 700. Totais e indicadores de relatórios mantêm 16 px ou mais. Quando a fonte aumentar, reorganizar perfil, navegação e colunas de valores pelo espaço disponível em relação à letra.

No Início, busca e anúncio, priorizar a leitura em uma tela de 360 px. Usar margens de 12 px e intervalos de 8 px, título da página entre 16 e 18 px, título do cartão com 13 px e metadados com 12 px. Manter o preço do cartão em 16 px e o do anúncio em 20 px. O texto longo continua em 14 px e os campos de digitação em 16 px. Os controles podem parecer menores, mantendo a área de toque da seção 4. A galeria mostra uma prévia de até 192 px de altura com ampliação disponível. Com zoom e palavras longas, deixar o texto quebrar e os controles se reorganizarem.

## 4. Toque e alturas

| Peça | Altura | Observação |
|---|---|---|
| Qualquer coisa tocável | mínimo 44 × 44 px | Vale para ícone, chip, link de lista, coração, fechar |
| Ação principal da tela e WhatsApp | 48 px | Uma por tela |
| Botão, campo, chip, seletor | 44 px | 36 px só com mouse, a partir de 768 px |
| Ação pequena em card, lista ou tabela | 36 px de altura visível | A área tocável continua com 44 px (`Botao tamanho="pequeno"` já faz isso) |
| Barra de busca | 44 px | |
| Cabeçalho | 52 px (56 px a partir de 768 px) | |
| Barra de baixo | 56 px + área segura | |
| Espaço entre dois alvos de toque | mínimo 8 px | |

Rótulo longo quebra linha e o botão cresce; nunca cortar o texto para caber.

## 5. Espaço, cantos e sombra

- Espaçamento em múltiplos de 4: 4, 8, 12, 16, 20, 24, 32. Margem lateral da tela: 16. Entre blocos da página: 20 (`gap-5`). Dentro de card: 10 a 12 no celular, 16 no computador.
- Larguras de página: `max-w-md` (entrar, uma ação), `max-w-xl` (formulário e leitura), `max-w-6xl` (vitrines e listas).
- Botão de largura total só no celular; do tablet para cima para em 320 px.
- Cantos: 10 px (campos e botões), 14 px (cards), 20 px (topo das folhas), cheio (chips, selos, avatar, seletor de cidade).
- **Borda Antes.** Separe com `borda` ou com fundo/cartão. Sombra só em: card público (`shadow-1`), folhas, menus e o "+ Anunciar" (`shadow-2`). Sombra sempre tingida de beringela.
- Cabeçalho, barra de baixo e barra de contato usam `.olaki-material` (translúcido). Viram sólidos com `prefers-reduced-transparency` ou `prefers-contrast`.

## 6. Logo

- **Símbolo Feira, opção 01 escolhida em 14/12/2026.** O toldo da loja envolve o pin laranja. A referência vetorial fica em `docs/marca/propostas/feira-logo.svg`.
- **Nome escrito:** "Mercado da Região" em **uma linha, tudo beringela**, Figtree Bold. Em fundo escuro, tudo branco. O laranja fica só no pin.
- No cabeçalho abaixo de 640 px: símbolo com 32 px, preservando cidade, entrada/conta e avisos legíveis; o link mantém o nome acessível completo. A partir de 640 px: logo com 32 px de altura (símbolo com cerca de 24 px e nome com cerca de 15 px; com 30/17 px o logo passaria de 180 px e a cidade não caberia em 360 px). Com a conta aberta (conversas, avisos e conta à direita), só o símbolo.
- Abaixo de 24 px de altura, só o símbolo.
- Não esticar, inclinar, recolorir, sombrear nem tirar o pin.
- Demais regras (área livre, franquia por cidade, grafia): [docs/MARCA.md](docs/MARCA.md).

## 7. Ícones e imagens

- **Lucide** (`lucide-react`), traço 2. Único pacote de ícones.
- Ícone sempre com palavra. Sozinho só: lupa, coração, X, voltar e o botão de informação do Radar no Início. O botão de informação tem nome acessível.
- Categorias: círculo `selecao` com ícone beringela. Faltando ícone no Lucide (animais), desenhar no mesmo traço; não trazer outro pacote.
- Foto de anúncio: 4:3, cortada no centro, sempre real. Nada de banco de imagens na home.
- Quadro ilustrativo leva a etiqueta "Exemplo".

## 8. Bibliotecas

| Camada | Escolha | Regra |
|---|---|---|
| Estilo | Tailwind CSS 4 (`@theme` no `globals.css`) | Sem `tailwind.config` |
| Peças base | shadcn/ui, estilo `base-nova`, sobre Base UI | Peça nova: `npx shadcn@latest add <nome>`, depois ajustar altura, letra e cor à régua |
| Ícones | Lucide | Um pacote só |
| Carrossel e galeria | CSS `scroll-snap` | Sem Embla |
| Aviso rápido (toast) | Toast do Base UI | Sem pacote novo |
| Folha que sobe | `Drawer` (Base UI), pela casca `Folha` | Sem Vaul |
| Animação | CSS e `tw-animate-css` | Sem biblioteca de movimento |
| Formulário | Peças `Field`/`Input` e validação no servidor | React Hook Form + Zod só se um formulário ficar complexo |

**Não entram:** Radix, DaisyUI, Flowbite, MUI, Ant Design, Chakra, Headless UI, React Aria, Embla, Sonner, framer-motion, bibliotecas de aplicativo nativo. Qualquer dependência nova de interface precisa do "sim" do Raniel.

## 9. Peças oficiais

**Regra: a peça do shadcn é a oficial.** A peça com nome em português continua existindo como **casca fina** em volta dela (mesma API, zero estilo próprio), para não reescrever centenas de arquivos de uma vez. Estilo novo entra na peça do shadcn, nunca na casca.

### Peças base (`src/components/ui/`)

| Função | Oficial (shadcn) | Casca em português | Não fazer |
|---|---|---|---|
| Botão | `button.tsx` (estilos em `button-variants.ts`) | `botao.tsx` (`Botao`) | `<button className="...">` com estilo à mão |
| Campo de texto | `field.tsx` + `input.tsx` + `textarea.tsx` | `campo.tsx` (`Campo`) | Borda e foco próprios num `<input>` |
| Lista de escolha | `native-select.tsx` | `Seletor` (`src/components/conta/seletor.tsx`) | `select.tsx` em tela pública (o nativo abre a lista do celular) |
| Selo e etiqueta | `badge.tsx` | `vitrine/selos.tsx` (`SeloLoja`) | `<span className="rounded-full bg-...">` |
| Chip de filtro | `toggle.tsx` / `toggle-group.tsx` (estilos em `toggle-variants.ts`) | `chip.tsx` (`Chip`) | Estado só por cor: selecionado leva ✓ |
| Cartão | `card.tsx` | `Cartao` do admin | `<div>` com borda e sombra à mão |
| Carregando | `skeleton.tsx` | `carregando.tsx` (`CarregandoGrade`, `CarregandoLista`) | Texto "Carregando…" |
| Tela vazia | `empty.tsx` | `vazio.tsx` (`Vazio`) | Tela vazia sem saída |
| Aviso | `alert.tsx` | `Aviso` do admin | Caixa colorida à mão |
| Janela | `dialog.tsx` | — | Janela sem `DialogTitle` |
| Confirmação | `alert-dialog.tsx` | `confirmar.tsx` (`useConfirmar`) | `window.confirm` |
| Folha que sobe | `drawer.tsx` | `folha.tsx` (`Folha`) | `sheet.tsx` em tela nova |
| Menu "Mais" | `dropdown-menu.tsx` | — | Mais de duas ações à vista num card |
| Abas, tabela, divisória, dica | `tabs`, `table`, `separator`, `tooltip` | — | `<table>` ou `<hr>` à mão |

### Peças do negócio (uma por função, sempre reutilizar)

| Função | Peça | Arquivo |
|---|---|---|
| Card de anúncio | `CardAnuncio` | `src/components/anuncio/card-anuncio.tsx` |
| Grade de anúncios | `GradeAnuncios` | `src/components/anuncio/grade-anuncios.tsx` |
| Busca | `CampoBusca` | `src/components/busca/campo-busca.tsx` |
| Faixa de categorias | `FaixaCategorias` | `src/components/categorias/faixa-categorias.tsx` |
| Lojas em destaque | `LojasDaRegiao` | `src/components/vitrine/lojas-da-regiao.tsx` |
| Cartão do vendedor | `CartaoVendedor` | `src/components/vitrine/cartao-vendedor.tsx` |
| Galeria de fotos | `Galeria` | `src/app/(anuncio-publico)/anuncio/[idslug]/galeria.tsx` |
| Barra de contato (WhatsApp) | `BarraContato` | `src/app/(anuncio-publico)/anuncio/[idslug]/barra-contato.tsx` |
| Cabeçalho | `CabecalhoPublico` | `src/components/ui/cabecalho-publico.tsx` |
| Barra de baixo | `BarraInferior` | `src/components/ui/barra-inferior.tsx` |
| Rodapé | `RodapeInicio` | `src/components/paginas/rodape-inicio.tsx` |
| Faixa do Mercado Premiado | `FaixaPremiado` | `src/components/premiado/faixa-premiado.tsx` |
| Aviso de número ganho | `AvisoNumeros` | `src/components/premiado/aviso-numeros.tsx` |
| Lembrete do número do dia, no aparelho | `LigarLembrete` | `src/components/premiado/ligar-lembrete.tsx` |
| Simulador do sorteio (números de exemplo, só na página do Mercado Premiado) | `Simulador` | `src/components/premiado/simulador.tsx` |

Página para ver as peças: `/admin/pecas`.

### Como cada peça do negócio deve ser

- **`CardAnuncio`:** foto 4:3; coração no canto da foto (alvo de 44 px); **preço 16 px em 700**; título 13 px no celular e 14 px no computador em até 2 linhas; cidade e data em 12 px `texto-suave`; no máximo um selo; "Patrocinado" escrito; card inteiro tocável. Duas colunas no celular, 4 a 5 no computador.
- **`CampoBusca`:** uma só por tela, 44 px, texto "O que você procura?". Fundo branco com `borda-campo`; não é laranja. O botão de buscar é a lupa à direita (44 px). Página com `CampoBusca` próprio esconde a busca do cabeçalho (`globals.css`).
- **Barra de busca do Início:** Categorias à esquerda e busca flexível. No computador, "Criar anúncio" à direita substitui o atalho repetido do cabeçalho. No celular, o botão principal de anunciar fica na navegação inferior. Se a loja ocupa esse atalho, preservar a opção de criar anúncio na barra de busca. A orientação da busca é "Buscar"; o rótulo acessível continua "O que você procura?". Abaixo de 360 px, o controle de categorias mostra só o ícone e mantém o nome acessível.
- **`FaixaCategorias`:** uma só lista de categorias por tela, rolável na horizontal com `scroll-snap`, ícone com nome, estado ativo em `selecao` com texto beringela.
- **Filtros rápidos:** uma linha rolável de `Chip` logo abaixo da busca.
- **`LojasDaRegiao`:** um só bloco de lojas por tela, com logo redondo, nome, selo "Loja verificada" **com a palavra escrita**, quantidade de anúncios e acesso à vitrine.
- **Destaques da Região no Início:** logo inteiro em área própria, com o nome em uma faixa abaixo.
- **Radar no Início:** botão de pedido e ícone de informação. Na lateral do computador, incluir a chamada do painel para explicar o Radar. O ícone abre a explicação no próprio Início.
- **`BarraContato`:** fixa no rodapé da página do anúncio, **um** botão "Chamar no WhatsApp" de 48 px. Uma chamada de WhatsApp por tela.
- **`BarraInferior`:** Início · Buscar · [+ Anunciar] · Radar · Conta. Ícone com nome em 12 px. Some a partir de 768 px.
- **`FaixaPremiado`:** só no Início, entre a busca e o título. Altura de 44 px, com o texto em uma linha (duas se não couber); cresce se a letra for ampliada, fundo `selecao`, texto beringela, ícone com palavras, inteira tocável e **sem laranja** (o botão principal da tela é outro). Com conta: quantos números e quando a lista fecha. Visitante: o prêmio do período. Desligado, com falha de leitura ou em conta que não participa, não aparece nem deixa espaço.
- **`AvisoNumeros`:** aviso rápido (Toast do Base UI) ao lado do sino: "Você ganhou 5 números da sorte" com o link "Ver". Acima da barra de baixo no celular e no rodapé no computador. Aparece uma vez por ganho, em qualquer tela menos em Meus números: lá a própria tela se atualiza e mostra o número.
- **`LigarLembrete`:** só em Meus números, logo abaixo de pegar o número. Uma linha com a frase e o botão, sem cartão, sem título e **sem laranja**. Enquanto confere o aparelho, o convite ocupa o lugar dele, invisível, para nada pular. Onde o navegador não recebe notificação, fica sem texto nem botão, com 44 px vazios.
- **Tela vazia:** `Vazio` com uma frase e uma saída ("Pedir no Radar", "Anunciar").
- **Carregando:** esqueleto no formato final da tela.

## 10. Movimento

Só resposta ao toque: o botão encolhe para 97% em 100 ms (`olaki-acao`), o card para 98% (`olaki-toque`). Cores transitam em 150 ms. Sem animação de entrada, sem movimento contínuo, sem vídeo tocando sozinho. Tudo desligado com `prefers-reduced-motion`.

## 11. Ordem da migração

Cada onda é uma tarefa própria, pequena e testável. Nunca "refazer o site inteiro".

0. **Base (feita em 14/11/2026):** fonte Figtree, tokens do `globals.css` (régua nova, `laranja-escuro`, toque 44/48), `Botao` como casca do `Button` (estilos em `src/components/ui/button-variants.ts`; `Campo`, `Vazio`, `Folha` e `confirmar` já usavam as peças do shadcn), logo novo (`docs/marca/gerar-logos.mjs`, `public/logo/`, imagem de compartilhar), preço do card em 16 px e o conferidor ([docs/design-system/CONFERIDOR.md](docs/design-system/CONFERIDOR.md)). `Chip` virou casca do `Toggle` na onda 2.
1. **Casca do site (feita em 14/11/2026):** `CampoBusca` único (44 px, branco, lupa como botão, sem laranja); página com busca própria esconde a do cabeçalho; sugestões, seletor de cidade e links do rodapé com 44 px; links do cabeçalho em 14 px. A barra de baixo já seguia a regra.
2. **Início e listagens (feita em 15/11/2026):** `Chip` como casca do `Toggle` (estilos em `src/components/ui/toggle-variants.ts`); chips da folha de filtros e da busca na mesma regra (borda beringela e ✓); Início com anúncios em duas colunas no celular (sem o modo `compacto`); um bloco de lojas só: as lojas pagas entram primeiro em `LojasDaRegiao`, com "Patrocinado", e "Loja verificada" aparece escrito. O Início já tinha uma lista de categorias só (o menu "Categorias"); `FaixaCategorias` segue sem uso.
3. **Anúncio e conversão (feita em 15/11/2026):** preço do anúncio em 24 px (`text-3xl`, 700); "Vendido" e "Patrocinado" com `Badge`; barra de contato fixa no celular com fundo `olaki-material` e um botão "Chamar no WhatsApp" de 48 px (tamanho `acao`); parecidos em duas colunas; voltar, trilha de categorias, denúncia e favoritos com 44 px; foco da galeria em `laranja-escuro`.
4. **Área logada (feita em 15/11/2026):** anunciar, meus anúncios, minha loja e conta. As 5 listas de escolha escritas à mão (cidade e imagens da loja) viraram `Seletor`; alvos de toque de 40 px (links, resumos, sino, coração dos favoritos, botões de aviso) foram para 44 px (`min-h-toque`, `size-toque`) e os de 48 px usam `min-h-acao`; um laranja por tela: botões repetidos em lista (lojas, favoritos, sugestões de categoria, artes do marketing) viraram secundários; títulos de seção em 600 (o 700 ficou para preço e números); `text-xs` virou `text-legenda`; "Carregando…" solto virou esqueleto (`Skeleton`, `CarregandoLista`). O tamanho `pequeno` do `Botao` (36 px visíveis) ganhou área tocável de 44 px no toque, e só fica em ações dentro de listas. Meus anúncios e Minha loja já tinham sido compactados no PR #201.
5. **Painel admin (14/12/2026).** Os 54 seletores passaram a usar `NativeSelect`, com a lista nativa do aparelho. Os campos e seletores têm 44 px no toque e 36 px com mouse a partir de 768 px. As esperas de relatórios usam `Skeleton`. Na vitrine, os horários usam `Table` com os dias como cabeçalhos de linha.

## 12. Faça e não faça

**Faça**
- Um botão laranja com texto beringela por tela.
- Nome ao lado de todo ícone importante.
- Preço sempre visível; sem valor, escrever "a combinar".
- "Patrocinado" escrito em anúncio pago; "Exemplo" em quadro ilustrativo.
- "Loja verificada" escrito, não só o ícone.
- Uma saída em toda tela vazia.
- Reutilizar as peças da seção 9 e citar o nome delas ao pedir uma tela.

**Não faça**
- Cor em hexadecimal ou tamanho à mão num componente.
- Letra abaixo de 12 px ou alvo de toque abaixo de 44 px.
- Texto branco sobre laranja; laranja como cor de letra.
- Duas buscas, duas listas de categorias ou dois blocos de lojas na mesma tela.
- Card de anúncio fora de `CardAnuncio`.
- Mais de uma chamada de WhatsApp por tela; mais de duas ações à vista num card.
- Negrito fora de título, preço, valor-chave e botão.
- Biblioteca nova de interface sem o "sim" do Raniel.
- Modo escuro, animação de entrada, imagem de banco de imagens.

## 13. Limites conhecidos

- Não há pesquisa com usuários reais nem números de uso. As decisões vêm de fontes públicas e da comparação com OLX e Mercado Livre (o Facebook Marketplace exige login e não foi medido).
- O tamanho de 14 px foi escolha do Raniel entre três opções; a pesquisa de público recomendava 16 px. **Validar com as cinco pessoas do teste de corredor** (docs/USABILIDADE.md), em especial as de mais de 50 anos. Se travarem na leitura, subir a régua um degrau.
- Custo medido da letra maior num celular de 360 px: 3,6 anúncios visíveis sem rolar (eram 3,9 no compacto; seriam 3,3 com 16 px).

### Vitrine comercial pública (Item 32)

A vitrine usa faixa de identidade de 64 px, nome completo, cidade, selo e situação atual. Uma faixa horizontal mantém retorno, descoberta, informações, ordem e seções, com itens sem encolhimento. Dados secundários e compartilhamento ficam em detalhes expansíveis; no desktop, os detalhes abrem ao lado da grade. Só quando houver barra comercial, a navegação inferior global e sua reserva somem no mobile. A barra comercial ocupa o fundo com área segura e a página reserva seu espaço. BannerLoja recebe modo compacto optativo, sem mudar as prévias da conta. Cards oficiais permanecem 4:3, duas colunas no mobile.

Na vitrine, CardAnuncio/GradeAnuncios aceitam `mostrarVendedor={false}` (padrão `true` em qualquer outra tela), pois a loja já está identificada no topo. O título do topo ocupa até duas linhas e o nome completo também está nos detalhes.
