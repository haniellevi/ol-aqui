# Mercado da Região · Guia da marca · 10/11/2026

O projeto, que nasceu como OLAKI, agora se chama **Mercado da Região**. Decisão do Raniel em 10/11/2026.
Endereço oficial: **mercadodaregiao.com.br**.

Este guia é a fonte da marca. As medidas de tela (tamanhos de letra, botões, espaços, cores) ficam no [`DESIGN.md`](../DESIGN.md), que é o único documento que manda no visual.

> **Decisão de 14/11/2026, já aplicada nos arquivos:** a fonte da marca é a **Figtree** e o nome escrito é **uma linha, tudo beringela**. Em 14/12/2026, Raniel escolheu a proposta 01, Feira. Para gerar de novo: `docs/marca/gerar-logos.mjs` (instruções no topo do arquivo).

## 1. A ideia

O site grande de classificados engole cidade pequena: o anúncio de Corrente some no meio de uma região enorme.
O Mercado da Região é o contrário. É o mercado onde **o seu anúncio, a sua loja e os seus produtos aparecem** para quem mora perto, com as lojas e as pessoas que você conhece.

- **Nome:** diz o que é sem explicação. "Mercado" = compra e venda. "da Região" = perto de você.
- **Frase:** **aqui o seu anúncio aparece.** Decisão do Raniel em 23/12/2026; antes era "aqui a sua cidade aparece". O que aparece é o que a pessoa anuncia, não a cidade.
- **Variações da frase, só em peças:** para lojista, "aqui a sua loja aparece."; para produto, "aqui os seus produtos aparecem." O logo usa sempre a frase principal.
- **Frases de apoio:** "Compre, venda e peça perto de casa." · "O que a região tem, está aqui." · "Negócio fechado com quem é daqui."
- **Sensação:** achado esperto, perto de casa, gente conhecida.

## 2. O símbolo

Na marca **Feira**, o toldo da loja envolve o **pin** da Região. O pin laranja já era da marca antiga e foi mantido de propósito: quem conheceu o OLAKI reconhece.

| Versão | Arquivo | Onde usar |
|---|---|---|
| Logo completo, com a frase | `public/logo/mercado-da-regiao-logo.svg` | Tela de entrar, materiais, capa de rede social |
| Logo completo, fundo escuro | `public/logo/mercado-da-regiao-logo-fundo-escuro.svg` | Sobre beringela ou foto escura |
| Marca (sem a frase) | `public/logo/mercado-da-regiao-marca.svg` | Cabeçalho do site e do painel, tamanhos pequenos |
| Marca, fundo escuro | `public/logo/mercado-da-regiao-marca-fundo-escuro.svg` | Rodapé escuro |
| Marca em uma linha | `public/logo/mercado-da-regiao-linha.svg` | Assinatura de e-mail, rodapé, documento |
| Só o símbolo | `public/logo/mercado-da-regiao-simbolo.svg` | Selo, marca d'água, espaço quadrado |
| Ícone do app | `public/logo/mercado-da-regiao-icone-app.svg`, `public/icone-192.png`, `public/icone-512.png`, `public/icone-maskable-512.png`, `public/apple-icon.png`, `public/apple-touch-icon.png` | Tela inicial do celular |
| Ícone do site (favicon) | `public/icon.svg`, `public/favicon-feira-01.svg`, `public/favicon.ico` | Aba do navegador |
| Imagem de compartilhar | `src/app/opengraph-image.png` (1200 × 630) | Link colado no WhatsApp e redes |
| Franquia (exemplo) | `docs/marca/mercado-da-regiao-franquia-corrente.svg` | Material da unidade de cada cidade |

Mais variações (ícone laranja, símbolo e linha em fundo escuro) e a prévia geral ficam em `docs/marca/`.
O símbolo compartilhado da Feira fica em `docs/marca/feira.mjs`. O gerador `docs/marca/gerar-logos.mjs` cria os vetores com letras em curvas. Depois de atualizar os SVGs em suas respectivas pastas, execute `node docs/marca/exportar.mjs` para gerar o ícone instalado, a imagem de compartilhar, os PNGs e o favicon. A imagem de compartilhar usa só o símbolo centralizado para caber também no recorte quadrado.

### Regras do logo

- "Mercado da Região" em **uma linha, tudo em beringela** (tudo branco no fundo escuro), em Figtree Bold. O laranja fica só no pin. Motivo: laranja como letra sobre branco reprova no contraste (2,87:1) e o nome em duas linhas ficava com letra de cerca de 7 px no cabeçalho do celular.
- Escreve-se **Mercado da Região**, com M e R maiúsculos e "da" minúsculo. Nunca "MERCADO DA REGIÃO" em texto corrido, nunca "Mercado Região", nunca sigla "MR" ou "MdR" para o público.
- Área livre em volta: a largura de uma perna do M.
- Tamanho mínimo: marca com 24 px de altura na tela. Abaixo disso, só o símbolo ou o ícone.
- Não esticar, não inclinar, não trocar as cores, não pôr sombra, não tirar o pin.
- Em foto ou fundo colorido, usar a versão de fundo escuro sobre uma faixa beringela.

### Franquias por cidade

O nome da cidade entra **embaixo do logo**, em Figtree SemiBold, maiúsculas espaçadas, com um fio fino separando: `Mercado da Região` + `CORRENTE`.
No texto corrido: "Mercado da Região de Corrente". A unidade nunca cria logo próprio nem muda cor.

## 3. Cores

Valores e contraste completos no `DESIGN.md`, seção 2.

| Cor | Valor | Papel na marca |
|---|---|---|
| Beringela | `#4B1248` | Nome completo, toldo, textos de título, fundo do ícone |
| Laranja | `#FF6A13` | O pin e o fundo do botão principal; nunca como cor de letra |
| Branco | `#FFFFFF` | Toldo e nome completo no fundo escuro |
| Fundo | `#F7F8FA` | Fundo das telas |

- Botão principal: **laranja com texto beringela** (branco no laranja reprova no contraste).
- Nunca usar roxo violeta vivo: lembra o concorrente.

## 4. Letras

**Figtree** em tudo (logo, site, materiais). Bold no logo, no preço e no título da vitrine, SemiBold em títulos de tela e botões, Regular no texto. Substitui a Poppins desde 14/11/2026.

## 5. Tom de voz

Fala como um vizinho que entende de negócio: direto, simples, bem-humorado, do interior com orgulho.

| Fazemos | Não fazemos |
|---|---|
| "Achou? Chama no WhatsApp." | "Entre em contato com o anunciante através do canal disponibilizado." |
| "Aqui o seu anúncio aparece." | Citar o nome do concorrente em peça oficial |
| "Anuncie em 2 minutos." | Prometer venda garantida |
| Frases curtas, palavras do dia a dia | Termos em inglês e jargão ("lead", "match", "checkout") |
| Tratar por "você" | "Prezado usuário" |

- A provocação ao site grande é sempre pela ideia ("lá o seu anúncio some, aqui ele aparece"), nunca pelo nome dele.
- No site, o nome completo aparece uma vez por tela no máximo. Depois, "aqui", "o site" ou "a gente".
- Nas mensagens automáticas: "Mercado da Região" por extenso, para a pessoa saber quem está falando.

## 6. A assistente Lia

A assistente se chama **Lia** e aparece como o balão laranja com dois olhinhos, o mascote do site.
Apresentação: "Oi! Eu sou a Lia, a assistente do Mercado da Região."

## 7. O que continua com o nome antigo (de propósito)

Nomes internos que ninguém de fora vê não foram trocados, para não quebrar nada: o repositório `ol-aqui`, o projeto na Vercel, o banco no Supabase,
colunas como `vendido_pelo_olaki`, a flag `olaki.sistema`, os jobs `olaki-*` do cron, classes de estilo `olaki-*` e o endereço de prévia `ol-aqui.vercel.app`.
Os logos antigos seguem em `docs/logo-opcoes/` como histórico.

A versão pública fica em `src/lib/marca.ts`. A cada troca, atualize também o nome do favicon no exportador. No Clerk de produção, atualize o logo e o favicon em Settings > Branding e confira o portal e os e-mails.

## 8. Pendências da marca

- Registro da marca no INPI: adiado pelo Raniel.
- Contas de rede social com o nome novo.
