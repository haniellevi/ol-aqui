# Desempenho em produção em 15/12/2026

O [Mercado da Região](https://mercadodaregiao.com.br/) recebeu a revisão `64681b3` às 08h31 de Brasília. A Cloudflare confirmou 100% do tráfego na versão `6025e9fe-4ca3-43a0-a0a8-3be3e2a1f5ff`. As 28 configurações comparadas foram preservadas.

## Visitante em uma tela de 360 × 800

Foram sete aberturas por endereço antes e depois, sempre em contextos novos do Chromium. Todos os valores são medianas. O primeiro byte mede o início da resposta. O LCP mede quando o maior conteúdo visível apareceu.

| Página | Primeiro byte antes | Depois | LCP antes | Depois | Mudança no LCP |
|---|---:|---:|---:|---:|---:|
| Início | 409 ms | 335 ms | 1.032 ms | 796 ms | 23% menor |
| Busca por bicicleta | 451 ms | 340 ms | 1.132 ms | 628 ms | 45% menor |

O JavaScript da própria origem caiu de 320.363 para 309.701 bytes no início e de 315.843 para 298.838 bytes na busca. O HTML aumentou de 36.001 para 41.625 bytes e de 43.416 para 48.804 bytes, respectivamente. Esses volumes excluem scripts de outros domínios. Nas 14 aberturas finais, a versão estava atualizada, o conteúdo apareceu e não houve falha de script ou de folha de estilos. A busca passou de 36 para 34 requisições à própria origem.

## Conta logada no navegador interno

Cada coluna reúne cinco aberturas por página. O tempo vai do pedido de navegação à confirmação do título visível. Inclui o tempo da automação e não é diretamente comparável ao LCP. Na segunda rodada após a publicação, a próxima navegação só começou depois da resposta do indicador de notificações.

| Página | Antes | Primeira rodada após publicar | Segunda rodada após publicar |
|---|---:|---:|---:|
| Início | 766 ms | 964 ms | 685 ms |
| Busca | 680 ms | 787 ms | 695 ms |
| Minha conta | 715 ms | 905 ms | 736 ms |
| Meus anúncios | 710 ms | 591 ms | 817 ms |
| Meu plano | 739 ms | 1.655 ms | 751 ms |

A conta permaneceu acessível. Houve avisos intermitentes de contagem na primeira rodada. Na segunda, as 25 aberturas mostraram notificações atualizadas e o link de conversas sem aviso. O painel de notificações abriu e fechou normalmente. As respostas de contagem observadas na segunda rodada foram bem-sucedidas. A verificação separada sem sessão recebeu 401, como esperado. A causa dos avisos iniciais permanece inconclusiva.

A segunda rodada incluiu picos de 2.844 ms em Meus anúncios e 2.335 ms em Meu plano. A prioridade é medir por etapa o tempo das consultas dessas duas telas durante tráfego real. A amostra não permite atribuir a demora ao banco, à rede ou ao login. Não houve teste de carga nem medição da foto principal de um anúncio ativo.

## Verificação da publicação

Na tentativa inicial, o formulário de entrada não apareceu para visitantes. A versão anterior foi restaurada. A correção reativou a interface do Clerk e ganhou um teste de regressão. Os arquivos estáticos das duas versões foram disponibilizados juntos para evitar erros durante a troca. A conferência comparou 41 arquivos de nove páginas e layouts com a compilação local.

Na versão final, tanto a entrada direta quanto o redirecionamento de Minha conta exibiram os campos de e-mail e senha. A sessão existente foi usada sem inserir credenciais. Também foram testados o menu de cidades, a busca, preferências em navegador isolado, o pedido do Radar e a tela de planos, sem publicar anúncios ou contratar serviços. Nenhuma migração foi aplicada.
