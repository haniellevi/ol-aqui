# Mercado Premiado · regras (números da sorte, indicação e sorteio)

Data: 01/01/2027. Origem: entrevista (grill-me) com o Raniel, que autorizou o registro ("Sim, pode registrar").
Substitui as regras de [Sorte da Região](PONTOS-INDICACAO-SORTEIO.md) (13/11/2026). A pesquisa daquele documento continua lá, para quando o Raniel cuidar dessa parte.
Construção: [plano](../superpowers/plans/2027-01-01-mercado-premiado.md).

## 1. Decisões do Raniel

| Tema | Decisão |
|---|---|
| Nome | **Mercado Premiado** |
| Prêmio | Produto de loja local, 1 ganhador por mês em cada região. Começa por Corrente |
| Moeda | Só **números da sorte**. Sem pontos e sem níveis |
| Indicação | Vale quando o amigo confirma o WhatsApp. Os dois ganham |
| Limite | Sem limite de números por pessoa |
| Segunda e sexta | A pessoa toca em "Pegar meu número". Sem bônus de sequência |
| Avisos | Notificação no celular e sino do site. WhatsApp não |
| Suspeitos | Ficam "em análise" e o Raniel decide. Sem decisão até o fechamento, não concorrem |
| Resultado | O sistema busca na Caixa e o Raniel confirma antes de publicar |
| Vencedor | Mostra primeiro nome, cidade e número. Foto só com autorização |
| Quem atrair primeiro | Quem anuncia e lojas |
| Construção | Sistema completo, como se o CNPJ já existisse. O Raniel cuida da parte legal depois |
| Fila | Entra antes da etapa 3 da otimização e do banner do portal, em partes |

## 2. Como ganhar números

Todas as quantidades mudam no painel.

| Ação | Números | Regra |
|---|---|---|
| Pegar número na segunda e na sexta | 1 por dia | Um toque por dia, no horário de Fortaleza |
| Indicar um amigo | 5 | Uma vez por amigo |
| Entrar por indicação | 2 | Uma vez na vida, só conta nova |
| Anunciar | 5 no primeiro do período, 1 nos outros | Anúncio aprovado. Apagou antes de 7 dias, com o período ainda aberto e sem ter vendido: perde. Marcar como vendido não tira |
| Criar loja | 5 | Uma vez por loja, com 3 anúncios aprovados |
| Pedido no Radar | 3 | 1 vez por período |
| Marcar como vendido | 1 | Até 5 por período |

- Cada anúncio, loja e amigo rende uma vez só, mesmo que saia e volte ao ar.
- Só concorre quem tem WhatsApp confirmado. A equipe não concorre.
- Os números saem ao acaso, com **5 dígitos** (00000 a 99999), sem repetir no mesmo período e região.
- Com o programa desligado, ninguém ganha número e nada aparece no site.

## 3. Período e sorteio

- A lista **fecha na sexta-feira às 23h59**, véspera do primeiro sábado do mês. O período seguinte começa no sábado, à meia-noite, do zero.
- Vale o **1º prêmio da primeira extração da Loteria Federal depois do fechamento**, seja no sábado, no domingo ou em outro dia.
- Ganha o número **mais próximo**, para cima ou para baixo. Empate: vence o **maior**. 99999 e 00000 não são vizinhos.
- A Caixa publica 6 dígitos com zero na frente (ex.: `033701`). Valem os 5 últimos (`33701`).
- Uma lista que fechou sem dar nenhum número não tem sorteio e não aparece no painel. Se ela deu números, mas ninguém concorre na hora de confirmar (números cancelados, em análise ou de quem não participa mais), termina "sem ganhador".
- Depois do resultado, a página mostra os 10 números mais próximos, sem nomes, para qualquer um conferir.

**Ajuste feito e confirmado pelo Raniel em 01/01/2027.** O resumo aprovado dizia "fecha no sábado, sorteio no domingo". Os resultados da Caixa mostram que o dia varia: 24/10 e 19/12/2026 foram sábado; 01/11, 08/11 e 13/12 foram domingo; 16/11 foi segunda. Fechando no sábado à noite, alguém poderia saber o resultado e ainda ganhar número. Fechar na sexta acaba com isso e mantém a sexta como o último dia de pegar número.

## 4. Telas

| Tela | O que tem |
|---|---|
| **Meus números** (`/minha-conta/numeros`) | Botão de pegar número, números do próximo sorteio, data do fechamento, link de indicação, último vencedor e último número sorteado |
| **Página explicativa** (`/mercado-premiado`) | 3 passos ilustrados, tabela do que dá número, simulador, prêmio, último resultado e dúvidas frequentes |
| **Regulamento** (`/mercado-premiado/regulamento`) | Texto editado e publicado no painel, com versões |
| **Início** | Faixa fina com os números da pessoa e a data. Visitante vê o convite para participar |
| **Aviso ao ganhar** | "Você ganhou 5 números", logo depois da ação |
| **Painel** (`/admin/premiado`) | Liga e desliga, quantidades, prêmio, suspeitos, sorteio, ganhadores e resultado das indicações |

## 5. Suspeitos

A indicação vai para análise quando acontece um destes:

1. o amigo usou o mesmo aparelho de quem indicou;
2. o amigo usou a mesma internet de quem indicou;
3. quem indicou passou de 10 indicações no dia;
4. o WhatsApp do amigo já rendeu números em outra conta.

O quarto caso é recusado direto. Nos três primeiros, os números dos dois ficam "em análise".

Para o quarto caso, o banco guarda um resumo de cada WhatsApp confirmado, que continua lá mesmo se a conta for apagada. Isso só começa quando o programa é ligado em alguma região: na hora de ligar, o banco registra sozinho os que já estavam confirmados. O número de uma conta apagada antes disso pode render uma vez.

Duas proteções ficam prontas no painel, **desligadas**: limite de números por pessoa no período e exigência de uma ação real do amigo (anunciar, pedir no Radar ou favoritar).

## 6. Como saber se está crescendo

O painel mostra, por período: pessoas participando, números entregues, toques em links de indicação, amigos confirmados e **amigos confirmados por participante**. Acima de 1, o programa cresce sozinho. Abaixo de 1, ele ajuda, mas depende de divulgação.

## 7. Fora desta versão

- Bônus de sequência, níveis, cupons e números por plano pago.
- Lojista indica lojista com 1 mês grátis: continua valendo a decisão de 13/11, mas é outro trabalho.
- Aviso por WhatsApp.
