# Política de privacidade v10 (rascunho, não publicado)

## Antes de publicar (esta parte não vai ao ar)

- Publicar pela tela `/admin/textos`, aba Privacidade, copiando só o texto da seção "Texto para publicar".
- O banco não aceita publicar enquanto houver um trecho com `[a preencher`, `[preencher`, `[a definir` ou `[inserir`.
- Base: a Política v9 que está no ar. Mudanças: a Lia no lugar do Merc; Cloudflare (hospedagem), Evolution (envio de WhatsApp) e Turnstile (confirmação anti-robô) citados; Vercel tirada; provedores de IA listados como o código os chama de fato; aviso de WhatsApp com versão do texto; exclusão de conta com o que a lei manda guardar.
- Quem resolve cada item: **dono** (dados que só ele tem), **advogado** (prazos e base legal) ou **código** (o que precisa estar no site antes de a frase valer).
- Esta versão aceita de novo: todos os usuários terão de aceitar, como manda o anexo técnico.

## Texto para publicar

Esta política explica quais dados seus o Mercado da Região usa, para quê, com quem divide e como você controla tudo isso. Ela segue a Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018) e o Marco Civil da Internet.

### 1. Quem cuida dos seus dados

O responsável pelos dados (controlador) é: [a preencher pelo dono: nome, e se for pessoa física a cidade; se for empresa, razão social e CNPJ. Deve ser igual ao item 2 dos Termos de uso.]

Encarregado de dados (DPO): [a preencher pelo dono: nome e e-mail de contato]. Você também pode usar os contatos da página de Ajuda.

### 2. Que dados usamos

- **Conta:** número de celular, nome, foto (se você colocar) e cidade.
- **Anúncios e loja:** fotos, textos, preço, cidade e bairro, WhatsApp da loja, CNPJ (só se você informar) e informações da vitrine.
- **Radar:** o que você pediu, propostas enviadas e recebidas.
- **Avisos por WhatsApp:** o número confirmado, a data em que você confirmou o aviso e a versão do texto de consentimento que você leu. Mensagens enviadas antes de a versão ser guardada aparecem sem essa informação.
- **Conversas com lojas:** as mensagens que você troca com uma loja pelo site, os anúncios e propostas que aparecem na conversa, a data e a hora de cada mensagem, quem leu e se a conversa foi bloqueada ou denunciada.
- **Conversas com a Lia:** o que você escreve e as fotos que manda para ela.
- **Verificação (selo):** número do CNPJ, comprovante de endereço e foto da fachada (lojas), e os documentos da verificação de pessoa física.
- **Pagamentos:** valor, data e situação. Os dados do cartão ficam com o parceiro de pagamentos, não com o Mercado da Região. Para cobrar, o nome e o CPF são enviados ao Asaas.
- **Dados técnicos:** endereço IP, data e hora de acesso e das ações na sua conta.
- **Contagem de visitas:** quantas vezes um anúncio foi visto ou teve clique no WhatsApp, guardada de um jeito que não identifica você.

**Verificação de loja sem CNPJ.** Se você pedir o selo "Loja verificada" como pessoa física, pedimos seu nome completo, sua data de nascimento e a foto de um documento oficial com foto. Também conferimos se o seu WhatsApp e o seu e-mail estão confirmados. Usamos esses dados só para saber se você é o responsável pela loja e evitar golpes. Só a nossa equipe vê o documento; ele não passa por inteligência artificial e não aparece na página pública.

[a preencher pelo dono: a foto do anúncio é lida por inteligência artificial para moderação e melhoria? Se sim, descreva aqui com o provedor. Se não, apague este item e confirme que a IA não lê fotos de anúncio.]

### 3. Para que usamos (e com que base na lei)

- **Fazer o site funcionar** para você: entrar, anunciar, mostrar seus anúncios, Radar, Lia e pagamentos (execução do contrato).
- **Avisos por WhatsApp:** só se você liga e confirma (consentimento). Você desliga a qualquer momento em Minha conta > Notificações.
- **Cumprir a lei:** guardar registros de acesso pelo prazo do Marco Civil da Internet e atender pedidos da Justiça (obrigação legal).
- **Segurança e combate a golpes:** conferir anúncios, analisar denúncias (inclusive de conversas), mostrar avisos contra golpe nas conversas e limitar tentativas suspeitas (legítimo interesse).

[a preencher pelo advogado: base legal de cada finalidade acima.]

Não vendemos seus dados. Não usamos seus dados para propaganda de outras empresas.

### 4. O que fica público

Seus anúncios ficam públicos: fotos, texto, preço, cidade e bairro. Para pessoa física, aparece só o primeiro nome. O número de WhatsApp é usado no botão **Chamar no WhatsApp** do seu anúncio. Endereço exato de pessoa física nunca aparece. Lojas mostram as informações que preencheram na vitrine.

As conversas com lojas não são públicas. Só você e a loja (o dono e as pessoas que ele autorizou a cuidar da loja) leem as mensagens. A equipe do Mercado da Região só lê uma conversa quando ela é denunciada, para decidir a denúncia, e cada leitura fica registrada com quem leu e a hora. Na conversa, a loja não vê seu número de WhatsApp: ele só aparece para aquela loja se você tocar em **Mostrar meu WhatsApp**. Depois de mostrado, não dá para esconder de novo.

### 5. Com quem dividimos

Só com quem precisamos para o site funcionar, e só o necessário:

| Quem | Para quê | O que recebe |
| --- | --- | --- |
| Clerk | Entrar com celular | Número de celular e dados de login |
| Supabase | Banco de dados e armazenamento de fotos | Os dados da sua conta e do site |
| Cloudflare | Hospedagem do site, imagens e Turnstile (confirmação para não ser robô) | Dados de acesso e a confirmação anti-robô |
| Evolution | Envio dos avisos e códigos por WhatsApp | Seu número e o texto do aviso |
| Asaas | Pagamentos | Nome, CPF e dados da cobrança |
| BrasilAPI | Consulta pública do CNPJ na Receita Federal | O CNPJ informado |
| TypeSafe | Sugere a categoria ao anunciar e ajuda na busca | O texto que você escreve para isso |
| OpenRouter | Verificação de loja e outras funções de IA | Conforme a função (ver abaixo) |

Inteligência artificial: o provedor é escolhido pela equipe. No Radar, a IA lê algumas mensagens da conversa para saber se o pedido já foi resolvido. Na verificação de loja, o OpenRouter recebe o comprovante e a foto da fachada para conferir.

[a preencher pelo dono: liste só os provedores de IA ligados em produção (painel e Cloudflare). Se Anthropic ou OpenAI não estiverem ligados, remova-os.]

[a preencher pelo dono: confirme o nome do provedor de envio de WhatsApp e, quando existir, o número oficial da Meta.]

Não garantimos que esses fornecedores não guardem nem usem dados para treinar modelos, a não ser que exista contrato que diga isso. [a preencher pelo advogado: confirmar o que cada contrato diz sobre retenção e treino.]

Autoridades: quando houver ordem judicial ou pedido previsto em lei.

Alguns desses serviços guardam dados fora do Brasil. Nesses casos, escolhemos empresas com regras de proteção de dados compatíveis com a LGPD.

### 6. Por quanto tempo guardamos

- **Dados da conta e anúncios:** enquanto sua conta existir.
- **Registros de acesso (IP, data e hora):** pelo prazo que a lei manda. [a preencher pelo advogado: prazo final.]
- **Pagamentos:** pelo prazo exigido pelas leis fiscais.
- **Conversas com a Lia:** até você apagar ou excluir a conta.
- **Conversas com lojas:** apagadas sozinhas, com todas as mensagens, quando ficam [a preencher: prazo do painel; hoje 180] dias sem mensagem nova. Conversa com denúncia em análise fica até a equipe decidir. Conversa bloqueada fica enquanto estiver bloqueada, para você poder desbloquear. O registro de que a equipe leu uma conversa denunciada continua guardado.
- **Leitura do "já comprei" nas conversas:** guardamos só que a mensagem foi lida, se a pergunta foi feita e se você respondeu "não". Não guardamos o que a inteligência artificial respondeu.
- **Documentos da verificação de loja (comprovante e fachada):** apagados quando a conferência termina. Se a equipe precisar rever, ficam guardados até ela decidir. Quando a aprovação da IA cai na revisão por amostra, ficam no máximo 7 dias e depois são apagados. Fica só o resultado, sem cópia do documento.
- **Documentos da verificação de pessoa física:** apagados quando a equipe decide. No selo de loja sem CNPJ, isso acontece em no máximo 7 dias.
- **Quando você exclui a conta:** depois de 30 dias apagamos seus dados, exceto o que a lei manda guardar, como pagamentos e registros de acesso. Os registros de pagamento da sua loja ficam guardados pelo prazo da lei.

[a preencher pelo advogado: confirmar os prazos acima.]

### 7. Seus direitos

Você pode, a qualquer momento:

- saber quais dados temos e baixar uma cópia (Minha conta > Privacidade > Baixar meus dados);
- corrigir seus dados (Minha conta > Meus dados);
- apagar sua conta (Minha conta > Privacidade);
- desligar avisos e retirar consentimentos (Minha conta > Notificações);
- pedir informações sobre com quem dividimos seus dados;
- reclamar na Autoridade Nacional de Proteção de Dados (ANPD).

Para o que não estiver no site, fale com o encarregado de dados.

### 8. Segurança

Usamos conexão protegida (https), acesso restrito aos dados e registro de quem mexe no painel. Nenhum sistema é 100% seguro: se acontecer um incidente que possa te prejudicar, avisamos você e a ANPD.

### 9. Crianças e adolescentes

O Mercado da Região não é feito para menores de 18 anos negociarem sozinhos. Não coletamos de propósito dados de crianças.

### 10. Cookies e estatísticas opcionais

Usamos cookies necessários para manter você conectado e lembrar a cidade escolhida. Guardamos uma preferência mínima por 180 dias para lembrar suas escolhas de privacidade.

Você pode escolher se permite estatísticas opcionais para entendermos o uso do Mercado da Região e melhorarmos as páginas, os anúncios e as lojas. Quando você permite, usamos identificadores aleatórios do navegador, além de cookies e armazenamento no navegador, para medir visitas e interações em páginas públicas. Esses identificadores não identificam você como pessoa.

Você pode recusar as estatísticas ou retirar sua permissão nas opções de privacidade do site. A retirada impede novos envios opcionais e remove os identificadores de medição que o site guarda no navegador. A retirada não apaga automaticamente registros anteriores nem contagens agregadas.

Google Analytics 4 e Meta não estão ativos nesta versão. Não enviamos o texto das suas buscas a esses serviços.

### 11. Mudanças nesta política

Quando mudarmos esta política, publicamos uma versão nova com número e data e avisamos dentro do site. Para continuar usando as partes que exigem conta, você vai precisar aceitar a versão nova.
