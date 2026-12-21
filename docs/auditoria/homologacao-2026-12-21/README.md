# Homologação integrada dos quatro perfis

**21 de dezembro de 2026 · Mercado da Região**

Os quatro perfis concluíram os percursos de homologação. O teste ligou o site compilado ao Clerk de desenvolvimento, ao PostgreSQL, à API do Supabase e ao Storage locais. O site de produção, o banco remoto e o Asaas ficaram fora deste ensaio. A [verificação em produção](producao.md) foi feita em seguida.

## O que foi comprovado

| Perfil | Resultado no navegador de 360 × 780 px |
| --- | --- |
| Comprador | Entrou, confirmou o dispositivo, aceitou documentos, redefiniu a senha pelo formulário do Clerk e entrou novamente com a senha nova. A opção de sair dos outros dispositivos encerrou a sessão anterior. O comprador encontrou o produto só depois da aprovação e recebeu a resposta da loja na conversa. |
| Vendedor | Criou a loja, cadastrou e publicou o produto, abriu o aviso de aprovação e convidou o gerente pelo link de teste. A primeira pergunta e as respostas apareceram na lista sem atualização manual após a correção. |
| Gerente | Aceitou o convite, identificou o proprietário e publicou na loja vinculada. As duas fotos ficaram visíveis no envio. O banco confirmou dois arquivos associados ao anúncio ativo. |
| Administrador | Abriu o painel com a permissão da conta fictícia, conferiu e aprovou os anúncios na fila. A decisão atualizou a fila e gerou aviso para a loja. Comprador e gerente receberam a página de acesso indisponível ao tentar abrir o painel. |

Um quinto usuário de teste permitiu repetir o primeiro login depois da correção e validar uma lista de conversas inicialmente vazia. As cinco contas foram removidas do Clerk e a ausência de cada uma foi confirmada. O banco e os arquivos de teste foram descartados. A contagem de pagamentos nas jornadas integradas ficou em zero.

## Falhas corrigidas

| Situação reproduzida | Comportamento após a correção |
| --- | --- |
| Primeiro acesso com duas solicitações concorrentes | A página e o layout compartilham a consulta do perfil. Se outra requisição criou o perfil, a nova leitura confirma a linha sem reutilizar a resposta vazia. |
| Cadastro interrompido, sessão vencida e código de celular colado com separador | A tela mantém o caminho de retorno, oferece nova entrada e conserva os seis dígitos. Esses casos específicos foram verificados com simulação local. |
| Foto gravada, mas contador zerado até recarregar | A tela mantém o endereço inicial enquanto as fotos estão em envio. As miniaturas continuam visíveis até avançar. O botão Voltar reabre as fotos do rascunho. |
| Interrupção na transferência | O teste interrompeu o primeiro envio no navegador. A nova tentativa concluiu o envio no Storage. O teste do componente também verificou que uma falha posterior na gravação do anúncio não repete a transferência. |
| Mensagem marcada como lida antes de ser exibida | A confirmação explícita identifica a mensagem efetivamente apresentada. Uma confirmação atrasada não desfaz a leitura mais recente. Aba oculta, falha de rede e troca de conta têm testes de regressão. |
| Conversas abertas sem atualizar a lista | A lista compara o resumo do cabeçalho com o estado exibido. O intervalo de 15 segundos vale para a página de conversas visível. No ensaio, a nova resposta apareceu na lista vazia em 2,3 segundos. |
| Botões pendentes depois de salvar | Ao abrir o rascunho, avançar no anúncio e decidir na fila, o navegador usa o destino enviado pelo servidor após a conclusão da operação. Na moderação, uma resposta perdida pede atualização da fila antes de permitir outra decisão. |

## Tempos observados

Medições pontuais no computador de teste, sem simulação de conexão móvel lenta. Cada valor registra uma execução do fluxo indicado. O tempo de produção depende da rede e dos serviços publicados.

| Ação | Antes | Depois |
| --- | --- | ---: |
| Abrir novo anúncio com rascunhos existentes | Ainda em “Abrindo” após 13 s | 285 ms |
| Local para Revisar | 14,1 s | 309 ms |
| Aprovar e ver o resultado na fila | Ainda em “Salvando” após 2 min | 305 ms |

## Telas da homologação

| Notificações do vendedor | Resposta ao comprador |
| --- | --- |
| ![Dois avisos no aplicativo, um deles pendente](avisos.png) | ![Conversa autenticada com o anúncio e a imagem que veio do Storage](conversa.png) |
| Abrir um aviso marcou apenas esse item. Depois de marcar todos como lidos e recarregar a lista, o contador e o banco confirmaram zero pendências. | A foto sintética veio do anúncio publicado. A conversa permaneceu no aplicativo sem compartilhar o telefone. |

## Validação e próximos cuidados

- Passaram 1.351 testes da aplicação, sete testes específicos do envio de fotos em Chromium e 15 etapas de `npm run test:jornadas`. A compilação, o lint, o TypeScript e os dois conferidores visuais também passaram.
- A suíte de banco registrou 114 verificações aprovadas. A checagem com pg_cron foi executada em separado na suíte de jornadas, com as 148 migrações e o agendador desativado para impedir disparos.
- O verificador local do Supabase registrou 96 avisos de desempenho sobre políticas de acesso sobrepostas e um sobre a localização de pg_cron. Nenhum apontou a nova função. Conferir a configuração efetiva do ambiente de destino antes de decidir sobre essas políticas.
- Na publicação, aplicar primeiro a [migração de leitura](../../../supabase/migrations/20261221170322_leitura_conversa_exibida.sql). Ela mantém a função anterior para clientes antigos. A nova confirmação só pode marcar uma mensagem do mesmo diálogo, respeitando o participante. Abertura do cartão e envio de mensagem preservam as regras anteriores de leitura do remetente.
- O [modo de teste do Clerk](https://clerk.com/docs/guides/development/testing/playwright/test-sign-up-flows) permitiu validar a recuperação sem enviar e-mail real. Os celulares fictícios foram confirmados no banco local. O convite foi aberto por link. Entrega real de e-mail, códigos e avisos pelo WhatsApp, processamento externo de imagens e pagamentos continuam fora da validação.
- Os testes de navegador foram executados em versões sucessivas. Durante a troca de versão, uma aba antiga tentou chamar uma ação da compilação anterior. O recarregamento resolveu a ocorrência. Ao publicar, conferir também abas que ficaram abertas durante a troca.
