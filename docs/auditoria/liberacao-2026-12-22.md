# Mercado da Região | Decisão de lançamento em 22/12/2026

**Recomendo manter os testes internos e adiar a divulgação pública.** Quem chega hoje encontra o catálogo vazio. A operação ainda precisa comprovar a entrega do código de acesso e a recuperação dos dados. Os textos públicos continuam com informações provisórias.

O site está [em produção](https://mercadodaregiao.com.br/). A publicação técnica não abriu uma campanha, não enviou convites nem mudou a oferta de planos. Horários de Brasília.

## O que falta para o primeiro piloto

| Prioridade | Evidência nesta auditoria | Critério para avançar |
| --- | --- | --- |
| Identificação e atendimento | [Termos](https://mercadodaregiao.com.br/termos) v3 com um trecho provisório e [Privacidade](https://mercadodaregiao.com.br/privacidade) v8 com dois. Ambos sem revisão jurídica registrada. A [ajuda](https://mercadodaregiao.com.br/ajuda) tem link para WhatsApp. O e-mail de suporte está vazio. | Quando os dados estiverem disponíveis, preencher a identificação da empresa, endereço e contato do encarregado, revisar os textos e conferir as versões publicadas. Definir quem atende e o canal de contingência. O CNPJ continua adiado por decisão do responsável. |
| Recuperação dos dados | A restauração local passou. A consulta das cópias de produção retornou HTTP 403 e o painel pediu login. A existência ou ausência de cópias recentes continua sem confirmação. | Conferir data, retenção, responsável e acesso à cópia protegida. Ensaiar a restauração em ambiente isolado e verificar uma foto pelo conteúdo. Registrar a perda máxima e o tempo de retorno. |
| Confirmação e recuperação de conta | A rotina da fila está saudável. Essa verificação não mede a entrega ao telefone. A recuperação de senha foi exercitada no ambiente de teste. | Com um número e uma caixa de teste autorizados, validar o código, a expiração, o reenvio e a recuperação por e-mail. Conferir a volta ao destino inicial e quem assume se o serviço desconectar. Verificar também o acesso social que será oferecido. |
| Oferta e equipe | Duas regiões, 18 cidades, 168 categorias e quatro planos ativos. Nenhuma loja comercial ativa, nenhum anúncio publicado e nenhum pedido aberto no Radar. A loja particular não entra no catálogo comercial. | Escolher uma cidade e os segmentos com oferta confirmada. Cadastrar lojas participantes e itens reais com autorização. Conferir na busca, combinar horário de resposta, moderação e substituto. |
| Cobrança | O ambiente informado pelo painel é real. Nenhuma cobrança foi criada, consultada individualmente, paga ou cancelada. | Antes de oferecer contratação paga, validar o ciclo em ambiente separado de testes. Enquanto isso, assegurar que o piloto proposto possa ocorrer sem iniciar cobrança. A configuração financeira permaneceu intacta. |

Para medir o piloto, acompanhar um pedido voluntário desde a busca até uma resposta útil da loja. Registrar tempo, desistências, contato e resultado na [ficha de casos](../preparacao-piloto/casos.csv), sem dados pessoais. Antes de ampliar a divulgação, verificar se há oferta suficiente para repetir a experiência e se a equipe cumpre o horário combinado. O [roteiro do piloto](../preparacao-piloto/liberacao.md) é histórico. As referências abaixo atualizam o ambiente e a contagem de migrações.

## Correções em produção

- **Aceite e retorno.** Adiar os documentos ao receber uma loja, aceitar um convite ou acessar a assistente leva ao início e evita o ciclo de retorno. Confirmar preserva o destino. Adiar o lembrete numa conta não o oculta para outra.
- **Troca de conta.** O servidor recusa aceite e solicitação de código vindos de uma aba de outra conta. Se uma nova tentativa já invalidou o código anterior e o envio falha, a tela volta à revisão do número. Uma falha anterior à reserva preserva o código válido.
- **Fila do WhatsApp.** Um envio parado por mais de dez minutos passa a ser marcado como incerto mesmo quando não chegam mensagens novas. A rotina não tenta reenviar automaticamente esse item, pois ele pode ter chegado ao destinatário. [Migração](../../supabase/migrations/20261222134351_whatsapp_fila_travada.sql) e [teste](../../supabase/testes/730_whatsapp_fila.sql).
- **Mapa do site.** Uma falha na página seguinte preserva os links já lidos. A geração dispensa uma consulta de preço e estado por lote de anúncios e consulta categorias e região em paralelo. A falha após um lote de 48 itens foi simulada localmente.
- **Dependências.** A auditoria completa do npm passou de 17 apontamentos para zero na instalação limpa. A verificação apenas das dependências de produção já estava zerada. Permanecem avisos de manutenção sobre ESLint 9, node-domexception, logos versionados ao migrar para Next 16 e um aviso do Node na ferramenta de publicação.

## Evidência da publicação

A Cloudflare registrou a versão `8601a198-2cff-4d74-8c0b-a5d6f8c5cd76` às 10h46. Na primeira conferência, ela atendia 100% do tráfego com as 29 configurações anteriores por nome e tipo. A compilação `1nUpbg7ZAQiijQkk68Mm2` contém as correções de `c1877b2` e preserva os ícones que já estavam no ar na versão `c4723e51-dcc6-463c-9dee-1c406197f7af`.

Às 10h52min21s entrou a atualização de legibilidade do celular `a2a9eb5`, baseada no pacote acima. Ela contém `c1877b2` e não modificou os arquivos da correção. Às 10h53 a versão `9ff46895-1e19-4940-be44-e1a93c2dd6ec` atendia 100% do tráfego, com a compilação `yae8ELx0bepyJIjX6l0CM` e as mesmas 29 configurações por nome e tipo. As rotas públicas, os redirecionamentos, a marca e a compatibilidade dos arquivos foram conferidos novamente.

| Conferência | Resultado |
| --- | --- |
| Banco remoto | 149 versões de migração conferidas. Função corrigida e índice presentes. A função interna continua indisponível para execução direta por visitantes e contas comuns. |
| Processamento | As 21 rotinas do projeto estavam ativas, com execução bem-sucedida e sem falha registrada nos oito dias consultados. A fila do WhatsApp completou nove execuções sem erro entre 10h44 e 10h52. Zero itens pendentes ou em envio na conferência. |
| Acesso público | 12 endereços responderam HTTP 200. Sem sessão, Minha conta, Administração, completar perfil e confirmar celular redirecionaram para a entrada no próprio domínio. |
| Navegador | A sessão existente abriu Minha conta e Configurações e privacidade. A listagem em Corrente exibiu a seleção vazia. Nenhuma exportação de dados ou alteração de conta foi feita. |
| Marca e compatibilidade | Marca, ícones e manifesto conferidos com e sem www. Foram mantidos 19 arquivos antigos. Os 46 arquivos CSS e JavaScript referenciados na amostra anterior continuaram acessíveis. A execução de formulários em abas antigas ainda pode exigir recarregar a página. |
| Mapa do site | [175 URLs distintas](https://mercadodaregiao.com.br/sitemap.xml) do próprio domínio, sendo sete fixas e 168 de categorias. As 168 responderam HTTP 200 com endereço canônico correspondente. A consulta atravessou as duas versões publicadas. Não havia links de anúncio ou loja. |

Os acessos foram feitos em sequência ou com baixa concorrência. Eles comprovam disponibilidade durante o ensaio. Não medem capacidade em pico, tempo até a tela estar utilizável ou desempenho com catálogo cheio.

## Testes e limites

- Na instalação isolada, passaram 1.365 testes de aplicação, 114 verificações do banco e 15 etapas de jornadas dos quatro perfis. Passaram também lint, tipos, conferência visual e compilação de 45 páginas estáticas. Após incorporar os ícones já publicados, passaram 47 testes específicos e uma nova compilação.
- Em amostras de 360 × 780 px, os controles de termos e confirmação de WhatsApp tinham pelo menos 44 px e couberam sem rolagem horizontal. A medição usou componentes e estilos do projeto com dados fictícios, sem validação externa do desafio antirrobô.
- Em duas instâncias locais isoladas, a restauração preservou 1.093 linhas fictícias, 103 tabelas, 126 políticas de acesso, 647 funções e 21 agendamentos. A imagem sintética foi recuperada separadamente e conferida byte a byte. O tempo local de 1,11 s refere-se só à restauração SQL. Segundo a [documentação do Supabase](https://supabase.com/docs/guides/platform/backups), as cópias do banco não contêm os arquivos do Storage. A recuperação de produção precisa contemplar também fotos, autenticação e configurações.
- As verificações do Supabase mantiveram avisos preexistentes sobre funções com privilégios do proprietário acessíveis a visitantes ou contas comuns e políticas de acesso sobrepostas. A nova rotina não apareceu nos avisos. Revisar por função e perfil antes de ampliar o público. Nenhuma permissão foi alterada.
- A [homologação dos quatro perfis](homologacao-2026-12-21/README.md) e a [conferência em produção](homologacao-2026-12-21/producao.md) registram logins, fotos sintéticas, conversas, avisos internos e limpeza. As oito entregas antigas do Clerk se recuperaram. A nova conta descartável foi criada e removida automaticamente. Nesta rodada, os quatro percursos completos foram repetidos localmente. A conferência autenticada em produção usou apenas a sessão já aberta.

## Como repetir a verificação

Na raiz do projeto, executar os comandos abaixo com o código correspondente à versão publicada. Usam apenas leitura pública, sem sessão ou dados de clientes.

```sh
node scripts/conferir-marca.cjs
node scripts/conferir-lancamento.mjs
```

O [verificador de lançamento](../../scripts/conferir-lancamento.mjs) retorna 1 em caso de falha técnica e 2 quando detecta pendências de conteúdo. Nesta rodada retornou 2 pelos três trechos provisórios e pela ausência de links comerciais. Zero significa que a verificação automática passou. Ainda é preciso conferir os demais critérios da tabela inicial. O mapa considera a região piloto, por isso é preciso confirmar a oferta diretamente no catálogo e no painel.

Antes de outra publicação, repetir os testes de aplicação, banco, jornadas, lint, tipos e design. Depois, conferir versão ativa, entrada, conta, marca, fila, mapa e uma aba aberta antes da troca. Se uma versão precisar ser revertida, identificar a última versão estável naquele momento e preservar as mudanças posteriores de outras equipes. A migração da fila é compatível com a aplicação anterior.
