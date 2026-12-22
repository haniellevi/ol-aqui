# Verificação em produção

**Mercado da Região · 21 e 22 de dezembro de 2026 · Horário de Brasília**

As correções de `5dd4cde` foram publicadas às 14h09 a partir de `5fa8acd` em [mercadodaregiao.com.br](https://mercadodaregiao.com.br/). Os quatro perfis passaram pelo ensaio no banco e pelos testes com login no site. Após a correção da assinatura, o mesmo evento de exclusão que falhava com HTTP 400 recebeu HTTP 200. A limpeza do lote foi confirmada no banco.

## Publicação e compatibilidade

- O Supabase registrou a [migração de leitura](../../../supabase/migrations/20261221170322_leitura_conversa_exibida.sql) uma vez, como versão `20261221170322`. O nome local foi alinhado ao registro remoto, sem mudar o SQL. A consulta de conferência confirmou o corpo da função, o caminho de busca vazio, a execução por usuários autenticados e pelo serviço e a recusa a visitantes anônimos. A função anterior continua disponível.
- O verificador do Supabase sinalizou que a função roda com privilégios de quem a criou. O acesso autenticado é intencional e a função exige participação na conversa. O ensaio confirmou a recusa ao administrador que não participava dela.
- A Cloudflare direcionou 100% do tráfego do Worker `mercado-regiao-producao` para a versão `d0048d60-2e4c-4880-ad75-128ac6d60c27`. O identificador retornado pelo domínio coincidiu com o da compilação. As 29 configurações de variáveis e serviços foram mantidas. O ponto de retorno do código é `20ff3bbd-2819-42b9-919c-3677522c8f3c`.
- Foram preservados 24 arquivos de páginas públicas da versão anterior. Uma aba de busca aberta antes da troca navegou para o início sem falha de carregamento. Essa checagem não inclui o envio de formulários abertos na versão anterior.
- Passaram 1.353 testes, a compilação de 45 páginas estáticas, a verificação de tipos, o lint e as conferências de design e classes. O empacotador emitiu um aviso de depreciação do Node na chamada do Wrangler durante o envio.

## Verificação no navegador

Em Chromium a 360 × 780 px, início, busca, lojas, categorias, entrada e cadastro responderam com HTTP 200, sem rolagem horizontal. Os 42 arquivos estáticos observados foram carregados sem erro. A ajuda de recuperação abriu na tela de entrada.

![Ajuda de recuperação expandida no formulário de produção, sem dados pessoais](entrada-producao.png)

Ao navegar sem sessão, Minha conta, Meus anúncios, Anunciar, Minha loja, Lojas, Conversas, Notificações, Administração e Moderação levaram à entrada e mantiveram o endereço de retorno. Os dois contadores privados responderam com HTTP 401. Requisições diretas sem o contexto de navegação receberam HTTP 404 nas nove páginas protegidas.

## Teste integrado no banco

Foram criados quatro perfis fictícios apenas dentro de uma transação. Cada operação da jornada foi executada com o papel autenticado e a identidade correspondente no banco. Os telefones eram fictícios, o convite foi aceito por código e as fotos foram representadas por dois endereços de teste. Nenhum arquivo foi enviado ao armazenamento de produção.

| Perfil | Comportamento verificado |
| --- | --- |
| Vendedor | Criou a loja, convidou o gerente, recebeu e marcou o aviso da equipe como lido. Viu a leitura compartilhada com o gerente e respondeu ao comprador. |
| Gerente | Aceitou o convite, identificou o proprietário e publicou um rascunho com duas referências de foto. A publicação ficou ativa dentro da transação. |
| Administrador | Enviou o anúncio à revisão, teve a aprovação com versão antiga recusada e aprovou a versão atual. Não conseguiu marcar como lida uma conversa alheia. |
| Comprador | Ficou sem acesso à gestão, abriu a conversa e fez uma pergunta. A leitura da primeira resposta manteve a segunda pendente. Após ler ambas, uma confirmação atrasada não reabriu a pendência. |

A reversão foi conferida ao fim do ensaio. Não sobraram perfis, lojas, anúncios, conversas, mensagens ou avisos do teste. Nenhum fluxo financeiro foi acionado.

## Segundo ensaio com login no site

Na tarde do mesmo dia, foram criadas quatro contas descartáveis no Clerk de produção com endereços reservados de exemplo. O modo de teste global permaneceu desligado. O painel do Clerk registrou o uso das cinco sessões de representação gratuitas do mês. As quatro contas também entraram pelo formulário normal de e-mail e senha. O administrador usou a permissão temporária apenas durante a conferência do painel. Seu login comum ocorreu depois da retirada da permissão.

| Perfil | Resultado observado |
| --- | --- |
| Comprador | Recebeu um aviso, abriu a conversa, perguntou a largura do produto e recebeu a resposta. Ao voltar para a lista, a indicação de mensagem nova desapareceu. A moderação ficou inacessível. |
| Vendedor | Abriu a venda particular e enviou dois JPEGs sintéticos. As duas fotos foram gravadas no Storage e voltaram ao reabrir o rascunho em outra sessão. A troca de capa persistiu após recarregar. O contador de avisos passou de dois para um e depois para zero. |
| Gerente | Antes do vínculo, não viu a loja nem a conversa. Com o vínculo, viu o proprietário, abriu a edição da vitrine, o rascunho com as duas fotos e a lista de conversas. Depois da revogação, a loja desapareceu de Minhas lojas. |
| Administrador | Abriu Moderação com acesso temporário, sem atuar em conteúdo de terceiros. A conversa privada de teste ficou inacessível. Ao retirar o acesso, a mesma sessão perdeu a moderação. |

Os telefones fictícios foram preparados no banco. A conversa inicial, os três avisos internos e o vínculo de gerência foram preparados para o teste. A troca das três mensagens e as leituras foram feitas pela interface e conferidas no banco. A loja temporária ficou ativa enquanto a gerência foi testada, com autorização do proprietário do sistema. Nenhum anúncio saiu do rascunho nessa etapa. Não houve envio de recuperação de senha, WhatsApp nem ação financeira. A [homologação isolada](README.md) cobre a recuperação no ambiente de desenvolvimento.

## Sincronização de contas e limpeza

O painel do Clerk indicou 100% de erro nas tentativas exibidas antes da correção. Eventos de criação e exclusão retornaram HTTP 400 com “Assinatura inválida”. Os três cabeçalhos de assinatura constavam no envio e a variável estava cadastrada como segredo no Worker. O primeiro acesso criou o perfil do vendedor por outra via. Os outros três perfis foram preparados no banco para o ensaio. A exclusão pelo Clerk deixou os quatro perfis no banco.

O verificador do Clerk aceitou eventos sintéticos de criação, atualização e exclusão em Node e no ambiente local da Cloudflare. Recusou alterações no corpo, ausência de cabeçalhos, segredo diferente e segredo ausente. O [teste de regressão](../../../tests/webhook-clerk-assinatura.test.cjs) reproduz os sete casos sem credenciais reais. Na rodada final, passaram os 1.357 testes de aplicação, sem falhas ou testes ignorados.

As duas imagens foram removidas pelo vendedor. Após confirmar a exclusão das contas do lote `f0ae5531` no Clerk, a limpeza manual revogou os quatro identificadores de teste e removeu somente os perfis correspondentes. Duas consultas confirmaram zero perfis, lojas, anúncios, objetos de armazenamento, avisos, conversas, mensagens e pastas na fila de limpeza do lote. Os quatro registros de revogação foram preservados.

### Correção e reteste em produção

Às 18h06, a versão `046cd2a1-d4ec-4630-9ca0-a4dbfa6b3aa8`, publicada às 18h03, ainda recusava a assinatura do evento de exclusão do gerente. Às 18h10, foi atualizado somente o segredo `CLERK_WEBHOOK_SIGNING_SECRET` do Worker de produção, com o valor vigente do endpoint do Clerk. A chave no Clerk permaneceu a mesma. A Cloudflare direcionou 100% do tráfego para `1996cc0d-6853-4ae3-a92a-1421857362af`. Os nomes e tipos das 29 configurações e a compatibilidade do Worker foram preservados.

O único reenvio manual foi o evento `user.deleted` do vendedor fictício. Esse evento havia recebido HTTP 400 às 18h01. Às 18h10, o Clerk registrou HTTP 200 e corpo `ok` em `/api/webhooks/clerk`. Uma nova consulta confirmou que os dados do ensaio continuaram removidos e que os quatro identificadores continuaram revogados. Início e entrada responderam com HTTP 200. A página da vitrine temporária exibiu “Loja não encontrada”.

O reenvio validou a assinatura e o tratamento de uma conta já removida. Para validar a criação sem a intervenção do primeiro acesso, foi feito um novo ensaio com uma conta descartável.

## Histórico de entregas e criação sem login

O histórico disponível no Clerk antes do novo ensaio continha 44 mensagens de 23 de novembro a 21 de dezembro. O endpoint de perfis estava inscrito em criação, atualização e exclusão de usuário. Apenas oito mensagens correspondiam a esses tipos. O restante era de sessões e e-mails.

As 24 tentativas recusadas eram três tentativas de cada um dos oito eventos. A conferência por identificador de mensagem e de usuário vinculou todas às quatro contas do lote `f0ae5531`. Nenhum evento de cliente apareceu entre essas falhas. O painel ainda contabilizava os erros anteriores mesmo quando a mensagem já havia sido entregue.

Até 18h38, os oito eventos antigos já tinham pelo menos uma entrega bem-sucedida. O horário da última recusa foi 18h07, antes da correção. O Clerk fez as novas tentativas automaticamente. Não foi solicitado reenvio manual nesta rodada.

| Conta fictícia | Criação entregue | Exclusão entregue |
| --- | --- | --- |
| Vendedor | 18h19 | 18h10 e 18h37 |
| Comprador | 18h20 | 18h37 |
| Gerente | 18h21 | 18h38 |
| Administrador | 18h22 | 18h30 |

A exclusão do vendedor teve dois sucessos no mesmo evento, um no reenvio manual da rodada anterior e outro na tentativa automática. A conferência final no banco confirmou que os quatro identificadores permaneceram revogados. Nenhum perfil antigo, loja, anúncio, arquivo, aviso, conversa, mensagem ou pasta na fila de limpeza do lote reapareceu.

### Conta descartável criada depois da correção

Antes do cadastro, duas consultas confirmaram a ausência do identificador do novo ensaio no banco. Às 18h20, o Clerk entregou `user.created` na primeira tentativa, com HTTP 200 e corpo `ok`. O painel indicava que a conta nunca tinha sido usada. O Supabase registrou um único perfil às 18h20min32s, com o identificador do Clerk, a região esperada, sem telefone e sem permissão administrativa. Não houve login, convite, recuperação de senha, gravação manual no banco ou operação financeira.

Em 22 de dezembro, o Clerk ainda indicava que a conta de teste `8c42cdf54e` nunca havia sido usada. Antes da exclusão, o Supabase mostrava um único perfil, sem acesso administrativo, loja, arquivos ou avisos. Foi excluída apenas essa conta no Clerk.

Às 10h01, o Clerk entregou `user.deleted` para o mesmo identificador na primeira tentativa. O site respondeu HTTP 200 com corpo `ok`. Às 10h01min37s, o Supabase registrou a revogação de acesso. A consulta posterior confirmou zero perfis pelo identificador e pelo nome do ensaio, zero lojas, arquivos, avisos ou pastas na fila de limpeza e um registro de revogação. A remoção foi automática, sem intervenção manual no banco, reenvio de evento ou operação financeira. Os 16 testes de assinatura e privacidade passaram.
