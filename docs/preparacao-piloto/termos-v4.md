# Termos de uso v4 (rascunho, não publicado)

## Antes de publicar (esta parte não vai ao ar)

- Publicar pela tela `/admin/textos`, aba Termos, copiando só o texto da seção "Texto para publicar".
- O texto abaixo não tem nenhum marcador de pendência, então a trava do banco não barra nada aqui. Por isso, antes de copiar, resolva a lista deste topo.
- Esta versão aceita de novo: todos os usuários terão de aceitar os termos, como manda o anexo técnico.

### Pendências do dono (resolver antes de publicar)

1. Página de Ajuda: precisa mostrar o nome do responsável pelo site (pessoa física com cidade, ou razão social e CNPJ), igual ao que está na Política. O item 2 depende disso. Hoje não confiro isso no código.
2. Fotos de anúncio: confirme se são lidas por inteligência artificial para moderação ou melhoria. Se sim, acrescente uma frase no item 5 e na Política. Se não, nada a acrescentar.

### Pendências para o advogado (a confirmar com advogado)

- Idade mínima para anunciar e comprar (item 3). O texto não diz idade; o advogado decide se entra e qual.
- Prazo de desistência de compra feita no site, e como ele vale para plano e destaque já liberados (item 6). O texto não tem prazo.
- Limitação de responsabilidade (item 11). O texto não tem essa cláusula.
- Foro e disposições finais (item 14).
- Leis citadas no item 14: o texto cita só os nomes, sem número de lei.
- Guarda das conversas com lojas (item 9): o texto só cita o prazo de 180 dias sem mensagem nova, que está no código.

### Fontes conferidas no código (os números do texto conferem)

- "das 8h às 20h" (item 7): função `proxima_janela_whatsapp`, migração `20261118040000_whatsapp_fila_avisos.sql`. Fixo no código, no horário de Fortaleza.
- "180 dias sem mensagem nova" (item 9): chave `conversas.guarda_dias`, padrão 180, migração `20261120050000_conversas_base.sql`. Se a equipe mudar esse valor no painel, o texto precisa mudar junto.
- "SAIR" e "VOLTAR" (item 7): migrações `20261128010000_whatsapp_sair_completo.sql` e `20261129010000_whatsapp_voltar.sql`.

### Não conferido nesta passada

- Lista de anúncios proibidos (item 5), regras do Radar (item 7), limite de mensagens da Lia por dia e apagar conversas da Lia em Minha conta (item 8). Conferir com o código antes de publicar.
- Regra de preço para compras novas, sem efeito sobre quem já pagou (item 6), e a guarda e entrega de registros às autoridades (item 12). Não há código que mostre isso; o advogado também precisa ver.

## Texto para publicar

Estes termos explicam as regras para usar o Mercado da Região. Ao criar sua conta e tocar em **Aceitar**, você concorda com elas. Leia com calma. Se tiver dúvida, fale com a equipe pelos contatos da página de Ajuda.

### 1. O que é o Mercado da Região

O Mercado da Região é um site de classificados e lojas da sua região. Ele mostra anúncios de pessoas e de lojas, tem o Radar (onde a pessoa pede um produto ou serviço e as lojas da região respondem) e a Lia, uma assistente com inteligência artificial que ajuda a pessoa a usar o site.

O Mercado da Região **não vende** os produtos anunciados e **não participa** da negociação, do pagamento nem da entrega entre comprador e vendedor. A conversa acontece direto entre as pessoas, normalmente pelo WhatsApp. Quem responde pelo que anuncia é quem publicou o anúncio.

### 2. Quem opera o site

O Mercado da Região é operado pelo responsável indicado na página de Ajuda. Os contatos também estão lá.

### 3. Quem pode usar

Qualquer pessoa pode ver os anúncios, sem conta.

Para anunciar, pedir no Radar, favoritar ou conversar com a Lia ou com lojas, você precisa de uma conta com celular confirmado.

### 4. Sua conta

Use seus dados verdadeiros. Uma conta por pessoa.

A conta entra pelo seu celular. O número é confirmado com um código enviado pelo WhatsApp, e você pode precisar confirmar o número de novo para usar funções que exigem conta.

Você é responsável pelo que for feito na sua conta. Se perceber algo estranho, fale com a equipe.

### 5. Anúncios e fotos

Ao anunciar, você garante que:

- o produto ou serviço existe, é seu ou você tem o direito de vender;
- as fotos são do produto de verdade, e a descrição e o preço são honestos;
- você vai responder quem te chamar e marcar o anúncio como vendido quando vender.

É proibido anunciar: armas e munição, drogas, remédios que precisam de receita, documentos (CNH, RG, diplomas), produtos roubados, piratas ou falsificados, animais silvestres, conteúdo adulto, serviços ilegais e qualquer coisa que a lei proíba.

A equipe pode conferir anúncios, pedir ajustes, deixar um anúncio em análise ou tirá-lo do ar se ele quebrar estes termos ou receber denúncias. Anúncios com várias denúncias saem do ar até a revisão.

### 6. Planos, destaques e pagamentos

Algumas coisas são pagas: planos para lojas, anúncio avulso e destaques. Os preços, prazos e limites de hoje aparecem no site (página Planos e preços e tela Destacar) antes de você pagar.

O pagamento é feito pelo parceiro de pagamentos Asaas, por Pix ou cartão. O Mercado da Região não guarda os dados do seu cartão. Para cobrar, o nome e o CPF são enviados ao Asaas.

Anúncio pago para aparecer mais sempre mostra a palavra **Patrocinado**.

Mudança de preço vale para compras novas. Quem já pagou mantém o que comprou até o fim do período.

### 7. Radar e avisos por WhatsApp

No Radar, a pessoa diz o que procura e as lojas da região mandam propostas ou chamam no WhatsApp, conforme a escolha de quem pediu. Pedidos e propostas seguem as mesmas regras dos anúncios: nada proibido, nada enganoso.

Os avisos por WhatsApp são opcionais. Você liga e desliga em Minha conta > Notificações. Para ligar, você confirma no site o texto de consentimento; a versão desse texto fica guardada junto da sua confirmação. Os avisos saem só entre 8h e 20h, no horário de Fortaleza. Envie SAIR para parar e VOLTAR para voltar a receber.

### 8. A Lia

A Lia é uma assistente com inteligência artificial.

- Ela **pode errar**. Confira as informações antes de decidir.
- Ela **não publica, não paga e não apaga nada sozinha**: você sempre confirma num botão.
- As conversas com a Lia ficam guardadas para ela funcionar. Você pode apagá-las em Minha conta.
- Existe um limite de mensagens por dia, definido pela equipe.

### 9. Conversas com lojas

As conversas entre você e uma loja ficam no site para vocês acompanharem o combinado. Quem pode bloquear, denunciar ou apagar uma conversa é você ou a loja, nos termos da Política de privacidade. Conversa com denúncia em análise não é apagada até a equipe decidir.

Hoje, uma conversa é apagada quando fica 180 dias sem mensagem nova, salvo se houver denúncia em análise.

### 10. Segurança nas negociações

- Nunca pague nada antes de ver o produto.
- Desconfie de preço muito baixo, de pressa e de links de pagamento recebidos por mensagem.
- A equipe do Mercado da Região nunca pede o código que chega no seu celular.

Veja mais dicas na página de Ajuda.

### 11. O que o Mercado da Região não garante

Fazemos o possível para manter o site seguro e no ar, mas não garantimos que todo anúncio é verdadeiro, que o produto está como descrito ou que a outra pessoa vai cumprir o combinado. Negocie com cuidado. O site pode ficar fora do ar por manutenção ou problema técnico.

### 12. Suspensão da conta

Podemos suspender ou encerrar uma conta que quebre estes termos, aplique golpe, use dados falsos ou atrapalhe outras pessoas. Quando a lei pedir, guardamos e entregamos registros às autoridades.

### 13. Mudanças nestes termos

Quando mudarmos estes termos, publicamos uma versão nova com número e data e avisamos dentro do site. Para continuar usando as partes que exigem conta, você vai precisar aceitar a versão nova.

### 14. Leis e foro

Estes termos seguem as leis do Brasil, como o Código de Defesa do Consumidor, o Marco Civil da Internet e a Lei Geral de Proteção de Dados.
