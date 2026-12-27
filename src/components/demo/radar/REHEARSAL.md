# Ensaio: demo do Radar de Negócios (`radar-demo.tsx`)

## Estado atual (27/12/2026)

Gold: `phone-touch` do Stageshow (telefone preso no topo, sangrando pela base, tela 1:1).
Mantive: estágio 440×520 com `compact` 358×478 abaixo de 440 px, telefone pinado no topo, cursor de toque
em repouso no canto.
Mudei:
- Moldura Android; chão laranja-claro da faixa do Radar na home; cartões brancos com os tokens do design system.
- Fonte da marca: Figtree 400, 600 e 700 (`--ss-font: var(--font-figtree)`), como em `DESIGN.md` seção 3. Nada de Poppins.
- Cores só por token (`var(--color-…)`): sem hexadecimal, `rgb()` ou `hsl()` no CSS da demo.
- Folha inferior própria (`.ol-sheet`) com dois anúncios da vitrine.
- Toca uma vez (`play="once"`) e para no resultado. Não volta ao começo nem repete.
- Textos dos botões são os do Radar de verdade: "Mandar oferta" (pedido e folha), "Enviando…" (durante o envio).
- Depois de enviada, a proposta vira uma faixa de sucesso ("Proposta enviada", fundo `--color-sucesso-fundo`), no lugar de um botão verde.
- Um só botão laranja por vez: com a folha aberta, o "Mandar oferta" do pedido vira de apoio (borda, 44 px) e o da folha fica laranja.
- Os botões são ilustrativos: a área da tela tem `aria-hidden` e `pointer-events: none`. Não respondem a toque e não aparecem para o leitor de tela. A página tem título, `h1` oculto e a etiqueta "Exemplo" com a frase "Nomes, preços e números são de exemplo." fora do palco. Página com `noindex`.

Linha do tempo (uma volta, ≈9,5 s, depois o cursor volta ao canto e para):
1. ≈0,9 s — chega o pedido "Moto Honda Titan 160, até 2019" no topo.
2. ≈3,2 s — toque em "Mandar oferta" do pedido: escurece a tela e sobe a folha "Oferecer da sua vitrine".
3. ≈4,6 s — toque na primeira moto da vitrine, que fica marcada.
4. ≈5,5 s — toque em "Mandar oferta" da folha: vira "Enviando…" e a folha desce (≈6,4 s).
5. ≈6,8 s — o pedido mostra "Proposta enviada" e a contagem rola para "1 de 5 propostas enviadas"; segura 2,7 s.

Poster (`poster`): o estado do resultado, que é o que aparece com movimento reduzido.

Medição de 27/12/2026 (navegador de teste, `chrome-headless-shell`, fonte de Google indisponível, então
caiu no reserva do sistema; por isso a altura de linha pode variar um pouco com a fonte real):
- 360, 375 e 390 px: escala do palco 1 (sem encolher); menor letra 12 px (etiqueta "Exemplo" e frase de aviso são 12 e 13 px; o resto da tela 13 a 16 px). Nenhum texto abaixo de 12 px.
- Botões da demo: caixa de 378 a 380 px de largura e 44 a 48 px de altura (medido pelo tamanho de layout, não pelo visual, porque durante a animação o transform reduz o visual). Não são alvos de toque reais, pois não respondem a toque.
- 180 px (zoom de 200% de 360 px): escala 0,50 e letras de 6,5 a 8 px. Não atende a regra de 12 px. Fica em aberto para decisão (ver abaixo).

Pendências conhecidas:
- Salto no movimento reduzido: o quadro de início aparece antes do poster (`stage.tsx`, do kit de terceiros).
- Categorias e nomes fixos (Tudo, Veículos, Imóveis, Móveis; Josimar, Lúcia; Corrente) são ilustração rotulada como exemplo.
- Telas abaixo de 358 px e zoom de 200% encolhem o palco.
- Não há texto alternativo que descreva o que a animação mostra.

Gate e captura desta versão: não rodados de novo. O que está abaixo, em "Histórico", é da versão anterior
(fonte Poppins, botão verde, loop de ≈11,3 s) e fica só como registro.

## Histórico (versão anterior, não reflete o código de hoje)

Mantive: loop que volta ao início com causa visível (o cartão sai porque o pedido foi atendido).

Beats (≈11,3 s, em loop): 0,9 s chega o pedido; 3,2 s "Propor Produto"; 4,9 s escolhe a moto; 6,1 s "Enviar proposta";
7,6 s botão verde "Proposta enviada"; 10,3 s o cartão sai e o loop recomeça.
Gate antigo: `rehearsal passed` em 440 e 390 px, com o playground Vite do kit (`?capture=olaki-radar`).

Film antigo (cada linha → quadro → correção ou por que fica):
- `clipped: div.ol-scrim clipped top by 11px` → corrigido: `top: -48px` (altura da barra de status Android).
- Ícone do botão sem entrada/saída (avião → check) → corrigido com `IconSwap` (crossfade).
- "Esta semana" se mexe na caixa quando a lista se move → corrigido com `will-change: transform` em `.ol-card`.
- Chip "Outros" cortado → chip removido.
- Deslocamento subpixel do Roll de "1 de 5 propostas enviadas" → fica (não aparece a 1x nem no zoom 4x).
- Telefone sangra pela base do estágio → fica de propósito (gold `phone-touch`).
- Quadro oliva na troca laranja→verde → fica (transição de 160 ms).

Review antigo (olho fresco) → 1 capa com barras cinza, trocadas por palavras reais; 2 chão colorido proposital; 3 cartões
brancos com a densidade real do app; 4 verde e verde-escuro são os tokens de sucesso; 5 oliva: fica; 6 rótulo borrado a 0,10 s: crossfade
do Roll, fica; 7 fim do loop ≠ início: o loop terminava no repouso; 8 texto pequeno: etiquetas 13 px e horário 14 px.

Assumptions: nomes, cidade (Corrente) e valores são fictícios; o verde de sucesso é o do design system;
a demo entra na home (faixa do Radar) ou fica na página de conferência `/demo/radar`.
Unresolved: contraste do branco sobre verde-escuro no botão antigo "Proposta enviada" (≈5,4:1 por cálculo, não medido em tela).
Not checked (versão antiga): Android real; a demo no lugar definitivo da home.
