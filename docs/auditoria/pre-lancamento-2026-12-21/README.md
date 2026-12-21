# Mercado da Região | Auditoria de pré-lançamento

21 de dezembro de 2026 · Primeira etapa · Ambiente local

**Recomendo levar as correções para homologação com contas de teste.** A abertura pública ainda depende de verificar o acesso, o envio de fotos e as notificações nos serviços integrados. Produção e pagamentos reais ficaram fora desta etapa.

## O que foi verificado

| Perfil | Caminho percorrido | O que ficou comprovado |
| --- | --- | --- |
| Comprador | Aceitar documentos, buscar por cidade e categoria, abrir anúncio, favoritar, conversar e denunciar. Criar um pedido no Radar, abrir a notificação, escolher a proposta e encerrar. | O favorito ficou privado. A segunda abertura não repetiu o cartão. O bloqueio impediu novas mensagens. O pedido repetido manteve o mesmo identificador. |
| Vendedor | Abrir loja, convidar e remover gerente, responder, oferecer um produto no Radar, publicar, pausar, restaurar e concluir a venda. | A busca acompanhou o estado do anúncio. Restaurar deixou o produto pausado. O favorito indicou a venda até o comprador removê-lo. |
| Gerente | Aceitar convite tendo loja própria, identificar o titular, alternar lojas, editar o bairro, organizar produtos e publicar. Tentar usar a aba antiga após a troca e após a revogação. | Aceitar selecionou a loja certa. O nome do titular ficou visível, o nome da loja foi preservado e o formulário antigo não alterou a outra vitrine. A revogação impediu pausar o anúncio. |
| Administrador | Acessar a fila, decidir sobre uma versão antiga, aprovar, recusar e tratar uma denúncia. Liberar o Radar por cortesia local. | Os outros três perfis ficaram fora da moderação. A fila recusou a versão antiga, avisou o anunciante na aprovação, exigiu motivo na recusa e reteve o reenvio para análise. |

## Falhas corrigidas e como conferir

1. **Loja errada em uma segunda aba.** Abrir o formulário de uma loja e trocar para outra antes de salvar. O aviso deve pedir atualização sem gravar na outra loja. A seleção também acompanha o aceite do convite e permanece ao sair de outra equipe.
2. **Produtos retirados de uma seção por engano.** Um envio inválido apagava a seleção inteira. O ensaio reproduziu a perda no banco temporário. Agora uma lista inválida preserva os vínculos, uma lista vazia explícita limpa a seção e mudar de loja impede a ação antiga. Os mesmos cuidados valem para fixar ou retirar produtos do topo.
3. **Conversa sem caminho de volta.** O cartão abre o anúncio com retorno à conversa. Se o comprador precisa confirmar o celular, o destino conserva o anúncio e seus filtros. Lotes inválidos não avançam a leitura, e um pedido de bloqueio inválido mantém o estado anterior.
4. **Decisão sobre anúncio desatualizado.** A aprovação e a recusa do administrador conferem a versão exibida na fila. Se o congelamento der certo e o fechamento das denúncias falhar, a tela informa o resultado parcial. Essas duas operações continuam separadas.
5. **Compilação de Minhas lojas.** A assinatura da página agora recebe os parâmetros no formato usado pelo aplicativo. O erro só apareceu na compilação completa.

## Conferência no celular

Capturas de componentes e páginas em Chromium com 360 × 780 px e informações fictícias. Os exemplos visuais usam um catálogo independente do ensaio de banco. Os controles medidos tinham pelo menos 44 px, sem rolagem horizontal nas telas conferidas.

| Comprador | Vendedor |
| --- | --- |
| ![Conversa com link para o anúncio e opção de compartilhar o contato](comprador.png) | ![Lista de anúncios com um ativo e um vendido](vendedor.png) |
| O contato é opcional. O link do produto permite retomar a conversa. | Os dois anúncios cabem na primeira tela. Depois da venda, o aviso de sucesso acrescentou 67 px de rolagem. |

| Gerente | Administrador |
| --- | --- |
| ![Aviso de loja indisponível e identificação da loja que continua acessível](gerente.png) | ![Fila com motivo da recusa e ações da moderação](administrador.png) |
| Se o acesso for revogado, a tela avisa o gerente. A loja disponível identifica quem é o proprietário. | O motivo fica junto da decisão. A ação de congelar fica separada na revisão jurídica. |

## Como repetir

Em uma máquina com as dependências do projeto, Node, Python 3 e Docker local, execute os comandos na raiz do repositório.

| Verificação | Resultado desta rodada |
| --- | --- |
| `npm run test:jornadas` | 15 etapas passaram. Aplicamos as 147 migrações em banco vazio. A tabela de pagamentos permaneceu vazia no ensaio das quatro contas. |
| `npm run test:db` | 114 verificações passaram. O PostgreSQL básico pulou a checagem com a extensão de agendamento. A suíte de jornadas verificou separadamente os três agendamentos no catálogo real do pg_cron, com a execução automática desligada. |
| `node --test --test-concurrency=5 tests/*.test.cjs` | 1.330 testes passaram, sem falhas ou casos pulados. |
| `npm run lint`, `npm run typecheck`, `npm run design:conferir` e `npm run classes:conferir` | Todos passaram. O conferidor visual registrou zero erros e zero avisos. |
| `npm run build` | A compilação local gerou as 45 páginas estáticas em uma cópia limpa com configuração fictícia. |

O [preparo do banco](../../../supabase/testes/jornadas.py) usa as imagens de PostgreSQL e PostgREST do Supabase, rede isolada e dados descartáveis. A primeira execução pode precisar baixar as imagens. As [jornadas](../../../supabase/testes/jornadas.cjs) executam ações da aplicação com as permissões de cada perfil. Conversas, uma seção e um produto fixado foram habilitados no cenário local. O Radar usou uma cortesia fictícia. Os limites comerciais em produção permanecem inalterados.

## Limites e próxima etapa

O teste de banco executou as ações do servidor com identidades simuladas e perfis persistidos no banco temporário. O navegador usou componentes reais com dados simulados separadamente. O endereço da foto representou um arquivo já enviado. Os testes de SMS, WhatsApp e login não fizeram chamadas aos provedores.

Antes da abertura pública, repetir os quatro percursos em homologação, no navegador conectado aos serviços de teste. Conferir o retorno do login e da confirmação de celular, foto real de teste, retomada após perda de conexão, entrega de notificações e renovação de sessão. A identificação da falta de confirmação do celular depende da mensagem atual do banco, que usa o mesmo código de erro para um bloqueio.

Manter cobranças reais fora desse ensaio. A homologação financeira e o cadastro dos dados da empresa continuam em etapas separadas.
