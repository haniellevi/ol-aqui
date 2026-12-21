# Verificação em produção

**Mercado da Região · 21 de dezembro de 2026, 14h09 de Brasília**

As correções de `5dd4cde` foram publicadas a partir de `5fa8acd` em [mercadodaregiao.com.br](https://mercadodaregiao.com.br/). Os fluxos dos quatro perfis passaram no banco de produção em uma transação revertida. A navegação autenticada com os quatro perfis em produção ainda depende de acesso à instância de produção do Clerk.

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

## O que falta verificar

A sessão da ferramenta do Clerk só listou uma aplicação de desenvolvimento. O navegador interno solicitou autenticação no painel. O ensaio acima não criou usuários no Clerk de produção. O [procedimento do Clerk para produção](https://clerk.com/docs/guides/development/testing/test-against-production) permite testar com contas temporárias e sessões de curta duração, mantendo o modo de teste global desativado.

Faltam o login dos quatro perfis pelo site, a redefinição de senha com caixa de teste controlada, o envio e a retomada de fotos no armazenamento, a troca de mensagens entre sessões e os contadores e avisos na interface autenticada. A [homologação anterior](README.md) cobriu esses percursos em ambiente isolado, sem entrega externa de e-mail ou WhatsApp.
