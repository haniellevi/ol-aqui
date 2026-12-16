# Desempenho da conta em produção em 15/12/2026

A versão final atendeu às 32 aberturas diretas em menos de dois segundos. Na série comparável, a mediana de Meus anúncios caiu 69 ms e a de Meu plano subiu 20 ms. A variação entre rodadas impede concluir que houve ganho consistente em Meu plano. O pior tempo dessa página também aumentou em relação à medição inicial.

## Como repetir

Usar uma sessão já autenticada no navegador interno, com área de 360 × 800 px. A partir de Minha conta, alternar 11 aberturas diretas de cada rota, na mesma aba e sem limpar o cache. Medir da ordem de navegação até confirmar o título visível. Esperar a resposta do contador de notificações antes da próxima abertura. Registrar separadamente as falhas de contagem e as navegações por clique.

Os tempos em milissegundos incluem o navegador e a automação. A conta usada tinha lista vazia na aba aberta. As medições não estimam o desempenho de um catálogo cheio nem de acessos simultâneos.

| Etapa | Aberturas por página | Anúncios, mediana | Anúncios, máximo | Plano, mediana | Plano, máximo | Total acima de 2 s |
|---|---:|---:|---:|---:|---:|---:|
| Antes | 11 | 826 | 4150 | 693 | 854 | 1 |
| Primeira publicação, rodada 1 | 11 | 747 | 2481 | 846 | 4064 | 4 |
| Primeira publicação, rodada 2 | 11 | 806 | 1077 | 739 | 1110 | 0 |
| Versão final | 11 | 757 | 1573 | 713 | 1655 | 0 |
| Conferência adicional | 5 | 494 | 1704 | 729 | 932 | 0 |

## Investigação dos picos

Os registros parciais da Cloudflare mostram uma passagem pela entrada durante uma abertura de Meu plano de 4.064 ms. A primeira resposta foi um redirecionamento em 2 ms. A requisição final chegou ao servidor cerca de 3,49 s depois da primeira e levou 187 ms. Na versão final, as aberturas de Meus anúncios de 1.573 ms e 1.704 ms também coincidiram com redirecionamentos para a entrada. Não há registro suficiente para atribuir o pico inicial de 4.150 ms à mesma causa ou a uma espera por conexão no Supabase.

Os contadores de conversas e notificações receberam respostas 401 intermitentes. Na versão final, o navegador exibiu falha em pelo menos uma contagem em 4 das 22 primeiras aberturas e em nenhuma das 10 adicionais. Em um teste por clique, o ícone do cabeçalho ficou na página do plano por mais de sete segundos. O link de retorno do conteúdo funcionou em 385 ms e, na repetição, o ícone funcionou em 279 ms. Não foi possível isolar a causa desse clique perdido.

## O que foi publicado

O código de 5e139f0 reutiliza as leituras da conta e das lojas na mesma renderização, traz a fixação junto dos anúncios e evita buscas de destaques e recursos sem itens elegíveis. Meu plano busca cupons em paralelo, reutiliza o catálogo e consulta o contrato separadamente se o plano saiu do catálogo. As etapas do servidor que, juntas, atingem 700 ms geram um registro com durações, sem identificadores da conta.

O código de bdbbd82 reduz consultas dos contadores durante a navegação e compartilha uma tentativa de renovação da mesma sessão quando há recusa. Uma leitura pode ser repetida uma vez, desde que a sessão continue a mesma. Também desativa a antecipação do link de retorno.

A versão 71d2f430-997e-4f26-9144-27f5c99c8fa4 recebeu 100% do tráfego. Passaram 1.125 testes, lint, tipos e conferências de design e classes. A compilação final terminou sem avisos. Foram conferidos 41 arquivos de nove rotas e a entrada sem sessão. Ambas as páginas couberam em 360 px sem rolagem horizontal.

## Próxima verificação

Correlacionar os redirecionamentos e as recusas dos contadores com a renovação de sessão no navegador. Repetir o teste com uma conta que tenha anúncios ativos e comparar com a lista vazia. Preservar as verificações de acesso e evitar registrar credenciais, cookies ou conteúdo das contas.

## Rechecagem em produção no navegador interno

A Cloudflare confirmou que a versão acima continuava com 100% do tráfego. O domínio entregou a compilação correspondente. Nesta rodada usei a janela padrão do navegador interno com a conta logada. Os resultados ficam separados do teste com largura de 360 px.

| Página | Aberturas diretas | Mediana | Máximo | Abaixo de 1 s |
|---|---:|---:|---:|---:|
| Meus anúncios | 10 | 766 ms | 3.377 ms | 8 |
| Meu plano | 10 | 722 ms | 3.010 ms | 8 |

Três aberturas passaram de 2 s. Na abertura de 3.377 ms, o navegador chegou a mostrar a rota de entrada. A Cloudflare registrou o redirecionamento em 8 ms e duas visitas à entrada. A nova requisição de anúncios começou 2.909 ms depois da primeira e levou 201 ms. Já no pico de 3.010 ms do plano, o servidor registrou resposta 200 em 264 ms e não houve passagem observada pela entrada. A amostra não esclarece o pico de 2.780 ms em anúncios.

Em uma das 20 aberturas, o contador exibiu falha. Duas consultas de notificações receberam 401 com cerca de 1,1 s de intervalo. Em teste separado por clique, o aviso persistiu ao abrir o plano e desapareceu posteriormente. O retorno pelo link no conteúdo não se completou em uma tentativa. Pelo cabeçalho, o retorno levou 593 ms. Os registros disponíveis não identificam o motivo da recusa da sessão.

Para separar os casos, registrar apenas a categoria de recusa fornecida pelo serviço de autenticação nos redirecionamentos e erros dos contadores, com uma lista fechada de categorias. Medir também a espera entre resposta e conteúdo visível no navegador. Não registrar cabeçalhos completos, dados de usuário nem URLs com parâmetros.

## Autenticação, notificações e retorno ao painel

As duas primeiras tentativas de correção ainda apresentaram desvios. Na primeira, repetir a validação do mesmo jeito devolveu o erro interno do Clerk. Na seguinte, consultar as chaves públicas sob demanda após a recusa não eliminou as falhas. Em 20 aberturas dessa segunda versão houve duas passagens pela entrada e duas falhas de contagem.

O código cbf1cac usa as chaves públicas de assinatura já configuradas na Cloudflare para o Clerk verificar as leituras de Minha conta, conversas e notificações. Se houver indício de rotação de chave, o próprio Clerk repete a verificação pelo caminho normal. Os controles de acesso continuam ativos. A recuperação não repete gravações.

Após uma recusa 401, os contadores compartilham a renovação e enviam a nova credencial apenas ao domínio do site, sem seguir redirecionamentos. A prévia do sino usa a mesma rotina. O link do cabeçalho e o de retorno no conteúdo abrem diretamente o destino, com recarregamento completo da página.

### Manutenção das chaves

Ao trocar ou revogar chaves de assinatura na instância de produção, sincronizar a variável CLERK_JWT_KEY com as chaves públicas de assinatura RS256 vigentes de https://clerk.mercadodaregiao.com.br/.well-known/jwks.json. A configuração publicada usa as chaves SPKI em Base64 separadas por vírgulas. Retirar as chaves revogadas imediatamente. Não usar chaves privadas. Se a variável for removida, o Clerk retorna à verificação padrão. Conferir o acesso com e sem sessão após a troca.

### Resultado após a publicação

A versão 557d78de-8fe4-4e91-a06b-2ce6e5c5c875 recebeu 100% do tráfego. O teste incluiu 20 aberturas na janela padrão do navegador interno e 20 com largura de 360 px. Os tempos incluem a automação até o título ficar visível. Em todas as 40 aberturas, o título apareceu e o sino mostrou uma contagem. Não foi observado desvio para a entrada nem aviso de falha de contagem.

| Tela | Janela | Aberturas | Mediana | Máximo |
|---|---|---:|---:|---:|
| Meus anúncios | Padrão | 10 | 707 ms | 1.071 ms |
| Meu plano | Padrão | 10 | 726 ms | 939 ms |
| Meus anúncios | 360 px | 10 | 821 ms | 1.772 ms |
| Meu plano | 360 px | 10 | 710 ms | 899 ms |

Os cinco retornos pelo cabeçalho ou pelo conteúdo levaram de 741 a 986 ms. A prévia do sino abriu nas duas larguras. Na amostra de registros do servidor, as 53 respostas concluídas dos contadores foram 200. Outras cinco consultas ficaram sem código de resposta. A amostragem não permite concluir que as falhas nunca mais ocorrerão.

Sem login, Minha conta, Meus anúncios e Meu plano responderam com redirecionamento. Os dois contadores recusaram a leitura com 401. Foram conferidos 41 arquivos de nove rotas. Passaram 1.128 testes locais e as verificações de tipos, lint, design e classes. O teste não incluiu uma loja com muitos anúncios ativos nem alteração de dados da conta.
