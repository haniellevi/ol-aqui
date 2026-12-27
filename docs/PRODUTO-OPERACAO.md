# Produto e operação do Mercado da Região

Referência de 14/12/2026. O piloto acompanha o tempo até uma proposta útil e a parcela de pedidos com resposta. Uma venda declarada pelo vendedor é um resultado separado. Sem pedidos observáveis, a taxa fica indefinida. O painel separa dados da operação de visitas autorizadas.

| Situação | Regra e saída para o usuário | Responsável pela decisão | Verificação |
|---|---|---|---|
| Visitante | Busca por região. WhatsApp em anúncio ativo com número válido. Conversas, quando ativas, e favoritos exigem entrar. | Produto | paginas-publicas, fluxo, conversas |
| Pedido | A cidade da busca vem marcada quando válida. IDs válidos têm prioridade. Ao perder cidades no retorno, a pessoa revisa a área. A categoria é editável. Publicar exige conta e regras da praça. | Produto regional | fluxo, radar, auditoria-feira |
| Pedido sem oferta | A pessoa pode ficar sem propostas. Sem pedidos, a lista regional não oferece assinatura. Cada pedido respeita público, área, prazo e cota. | Operação regional | radar-layout, radar_feed_regional |
| Proposta | Vitrine ativa, disponível e verificada para loja ou pessoa física certificada. Plano efetivo com Radar, fora do teste e pago ou promocional. Cortesia vigente dispensa plano e selo durante o prazo definido pelo banco. O acesso geral não garante permissão por pedido. | Comercial e operação | pode_atender_radar, testes SQL do Radar e dos cupons |
| Loja de terceiro | Ajudante cuida dos anúncios permitidos da loja escolhida. Plano, cobrança e benefícios ficam na conta do titular. Negócio próprio é uma escolha separada. | Titular da loja | ajudantes, meus-anuncios, paginas-publicas |
| Anúncio | A visita ao formulário não grava. A primeira seleção de foto válida inicia o rascunho na vitrine conferida. O servidor valida a loja e a chave em uma repetição. Limites e moderação continuam valendo. | Operação e titular | publicar-anuncio e 185_publicar_buscar_facetas |
| Atalho do início | Configurações, Busca, busca.atalho_centavos. Valor inteiro em centavos. A exceção regional prevalece. Zero ou leitura indisponível oculta o atalho. | Administração | fluxo e 185_publicar_buscar_facetas |
| Contato e privacidade | A escolha de compartilhar o WhatsApp do comprador é dele. Estatísticas e marketing começam desligados. SAIR cancela avisos opcionais do Radar, inclusive pendentes. | Atendimento | medicao-navegacao, radar-ciclo-whatsapp, radar_evolution_local |
| Documentos | O painel rejeita marcadores pendentes. Conferir titular, endereço, CNPJ e canal do responsável antes de uma nova versão revisada. | Direção | auditoria-feira e histórico do painel |

## Antes de ampliar o piloto

1. Registrar cidade, categoria, responsável local, horários de resposta e vendedores habilitados. Conferir oferta real e acompanhar um pedido voluntário até o desfecho. Evitar divulgar cobertura sem atendimento comprovado.
2. No teste autorizado do meio de pagamento, registrar identificador mascarado, valor, prazo, estado, uma concessão e um lançamento. Repetir o evento, testar atraso, expiração e estorno. Conciliar com o provedor. Simulação local não comprova liquidação.
3. Com número autorizado, conferir código, aviso, retorno do provedor e entrega. Testar atraso, rejeição e SAIR antes de retirar outra mensagem da fila. Registrar apenas o identificador da tentativa, hora e resultado.
4. Repetir com visitantes e titulares a busca, a escolha de privacidade, o Radar, as fotos e a retomada. Confirmar baixa visão, volta do login e perda de conexão. Revalidar os preços do painel antes da divulgação.

## Publicação repetível

Para validar a interação entre comprador, vendedor, gerente e administrador, rode também `npm run test:jornadas` com Docker local. O comando cria um banco temporário, aplica as migrações, testa as ações com quatro contas fictícias e verifica se o ensaio terminou sem pagamentos. Veja a [cobertura e as limitações](auditoria/pre-lancamento-2026-12-21/README.md).

Conferir a revisão Git, instalar pelo arquivo de bloqueio e usar a configuração de produção separada da prévia. Rodar npm run lint, npm run typecheck, npm run design:conferir, npm test e npm run test:db em banco isolado. Usar node scripts/conferir-migracoes.mjs com o arquivo JSON de list_migrations para comparar as versões e registrar a impressão local do SQL. A comparação de versões não detecta alteração manual do conteúdo remoto. Cinco versões antigas têm identificadores equivalentes documentados no script. Não reaplicar essas migrações.

Publicar só pelo script `npm run publicar:producao -- --commit <sha>` (ensaio com `--ensaio`), como descrito em `docs/runbooks/publicar.md`. Guardar em local privado a pasta da versão ativa, incluindo `.next/server/server-reference-manifest.json` e `.open-next` completos. O manifesto contém uma chave privada. Nunca publicar o manifesto nem registrar seu conteúdo em logs. Compilar sempre no mesmo caminho absoluto de produção (`$HOME/.cache/mdr-municipio.3dSbUABW/site`), com uma cópia limpa e a configuração pública do ambiente. Arquivar cada versão ativa em pasta separada antes de reutilizar o caminho de compilação. Executar `MDR_SITE_ANTERIOR=/caminho/da/versao-ativa npm run build:cloudflare -- --config wrangler.producao.jsonc`. O build reaproveita a chave das ações para manter formulários compatíveis e guarda os arquivos estáticos por 30 dias a partir da substituição. A lista de datas fica fora da área pública, em `.open-next/historico-estaticos.json`. Conferir o total de arquivos antes do envio e comparar `/versao-app.json` com a versão no HTML após a ativação. Testar a retomada do app, uma aba antiga e o envio de um rascunho em ambiente de teste. Uma rotação de chave ou mudança de ação exige verificar a compatibilidade novamente. Registrar revisão, hash do SQL, Worker anterior e candidato. Conferir os vínculos, origem das rotinas, domínio e fluxos antes e depois da ativação. Em falha, restaurar o Worker anterior e conferir as mesmas rotas. A migração auditoria_busca_loja adiciona funções e configuração compatíveis com a versão anterior. A reversão do aplicativo pode manter esses objetos.

### Fotos pendentes de anúncios

Ao escolher as fotos, aguarde a confirmação de que foram guardadas no aparelho. A fila usa o armazenamento do navegador, separado por endereço do site e perfil do navegador. O app tenta novamente ao abrir, ao voltar para a tela e ao recuperar a conexão. A retomada exige a mesma conta e o acesso à loja e ao anúncio de origem. O envio de fotos nunca publica um rascunho.

Se o aparelho não permitir guardar as fotos, mantenha a tela aberta até o fim do envio. Não oriente a limpar os dados do site nem a desinstalar o app enquanto houver fotos pendentes. O arquivo local é retirado da fila após a confirmação do anúncio ou a remoção pelo usuário.

Antes de publicar alterações no envio, executar `node --test tests/fixtures/fotos-anuncio.cjs` com Playwright e Chromium locais. Os testes usam fotos artificiais, armazenamento real do navegador e servidor simulado. Verificar também a abertura da página inicial em produção com uma conta conectada, sem criar anúncios de teste em lojas reais.
