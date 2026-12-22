# Gratuidade regional, Planos e Radar em produção

Em 22/12/2026, às 11h47 de Brasília, a Cloudflare publicou a versão `fff92429-0dfa-46a5-8f12-80a3ed86f724` do Worker `mercado-regiao-producao` para 100% do tráfego. A conferência de 11h49 confirmou a mesma versão e nenhuma campanha cadastrada ou ativa. Nenhum pedido foi publicado e nenhum pagamento real foi usado.

## Pacote e banco

| Item | Registro |
|---|---|
| Código da aplicação | `21fa9a1` e `e8930a6` sobre `1152551`, em cópia isolada. Mantidos os ícones e manifesto Feira 01 v2 já publicados. |
| Versão anterior | `9ff46895-1e19-4940-be44-e1a93c2dd6ec` |
| Compilação | `4QJjkE2Nuv6VSCaWyiBkP`, 29 vínculos preservados e 48 arquivos da amostra anterior conferidos byte a byte. |
| Migração | [20261222144554_gratuidade_regional.sql](../../supabase/migrations/20261222144554_gratuidade_regional.sql). O registro de produção definiu a versão. A revisão `f18f157` alinhou o nome local sem alterar o SQL. |
| SHA-256 da migração | `bac1cda7600d0ef855992a7ee03a2bf4ef0e42fe6209568ed1714d85ab66f6da` |
| Histórico | 150 versões conferidas pelo script do projeto, incluindo as cinco equivalências anteriores. SHA-256 do conjunto local `121dafb5c4aa18736da298b67e3f126c2221fb6f079aec12dc5453dcadbcf2b7`. |

Passaram 1.387 testes da aplicação e 115 verificações do banco isolado, além de tipos, lint, design, classes e compilação OpenNext. A simulação de envio de banco pelo CLI recebeu erro de permissão na inicialização da função de login. A conexão do Supabase correspondente ao projeto confirmou o histórico, a ausência da tabela e os cinco pontos de integração antes de aplicar uma única migração.

## Verificações com sessão administradora

| Tela | Resultado observado |
|---|---|
| [Gratuidade](https://mercadodaregiao.com.br/admin/planos?aba=gratuidade) | Corrente e Extremo Sul do Piauí e Oeste da Bahia aparecem sem campanha. O Plano Full está disponível. A simulação de 01/01 a 31/03/2027 contou 90 dias. Datas invertidas bloquearam o botão. A troca de região descartou a edição. A confirmação ficou desmarcada. |
| [Planos](https://mercadodaregiao.com.br/planos) | Plano Full, teste, loja grátis e pessoa física visíveis, sem anunciar uma campanha inexistente. |
| [Meu plano](https://mercadodaregiao.com.br/minha-conta/plano) | A conta administradora não tem vitrine própria. A tela exibiu a opção de começar a vender. O benefício com campanha em vigor foi validado em ambiente isolado. |
| [Radar](https://mercadodaregiao.com.br/radar/pedir) | iPhone 14 selecionou Celulares e furadeira selecionou Ferramentas. A grafia “geladiera” sugeriu Geladeiras e freezers. “racao” ofereceu criação e pets. O filtro por “trena” encontrou Ferramentas. A seleção manual foi mantida ao editar. Recarregar mostrou o formulário vazio. |

Painel, Planos e Radar couberam em 360 px sem rolagem horizontal. A API pública retornou uma lista vazia. Após os testes, a tabela permaneceu vazia. RLS ativa, sem escrita direta para usuários autenticados nem permissão anônima de configurar a oferta.

O [verificador do Supabase](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) passou a listar mais duas funções com privilégios elevados acessíveis a contas autenticadas. A função de configuração exige o administrador principal e a de consulta usa a loja do titular da sessão. O teste isolado confirmou a recusa do administrador comum. Nenhuma função auxiliar da campanha ficou exposta a usuários anônimos ou autenticados.

## Pendências já conhecidas

As 12 rotas públicas e os quatro redirecionamentos restritos passaram, assim como a marca com e sem www. A conferência de lançamento ainda sinaliza um campo provisório nos termos e dois na privacidade. O mapa do site inclui 175 endereços e continua sem páginas individuais de lojas e anúncios. Esses itens seguem em aberto. Para configurar uma oferta futuramente, consulte o [guia de gratuidade](../gestao/GRATUIDADE-REGIONAL.md).
