# Compilação e desempenho em 15/12/2026

O início passou a consultar o limite de preço enquanto identifica a região. O valor regional ainda tem prioridade. Cada renderização reutiliza o cliente de dados, com instâncias distintas para a conta e o menu público. As consultas mantêm uma tentativa durante falhas transitórias, como antes da troca de versão do Supabase.

## Abertura no celular

Medianas de cinco aberturas por versão e endereço, com a ordem alternada, em servidores locais otimizados. O Chromium usou 360 × 800, um contexto novo a cada abertura, sem conta e sem enviar formulários. A referência foi a revisão `927ed3b`. A região exibiu o estado sem anúncios. A variação da rede e o número pequeno de amostras limitam a interpretação dos tempos.

| Medida | Início antes | Início depois | Busca antes | Busca depois |
|---|---:|---:|---:|---:|
| Primeiro byte | 356 ms | 158 ms | 167 ms | 157 ms |
| Maior conteúdo visível (LCP) | 956 ms | 580 ms | 544 ms | 524 ms |
| JavaScript do próprio site, comprimido | 308.571 B | 299.159 B | 304.545 B | 289.079 B |
| HTML comprimido | 55.605 B | 60.357 B | 58.229 B | 62.788 B |

A queda de JavaScript foi de 3,1% no início e 5,1% na busca. O HTML aumentou perto de 5 kB por abertura. A diferença de 20 ms na exibição da busca é pequena para concluir que ela ficou mais rápida. Repita com anúncios ativos e fotos reais antes de extrapolar para o uso em produção.

Os controles de avisos e conversas são carregados para quem entrou. A primeira abertura das preferências de privacidade e a escolha da primeira foto no assistente podem exigir uma transferência extra. O teste de interrupção dessa transferência permitiu tentar novamente e salvar escolhas distintas para estatísticas e marketing. O foco voltou ao botão ao fechar com Escape em 360 e 1.100 px.

## Como repetir

Após `npm ci` e `npm run build`, rode `node scripts/medir-js-inicial.mjs`. Para comparar com outra compilação, passe o caminho da respectiva pasta `.next`. O comando soma os arquivos JavaScript da página e dos layouts uma vez por endereço, comprimidos em gzip. O navegador também pode requisitar arquivos sob demanda.

| Rota | Antes | Depois |
|---|---:|---:|
| Início | 305.798 B | 296.385 B |
| Busca | 301.366 B | 285.899 B |
| Anúncio | 301.161 B | 298.915 B |

Para verificar os tempos, abra `/` e `/busca?q=bicicleta` com a mesma região em cada versão. Registre o primeiro byte e o LCP em contextos novos. Some o tamanho transferido dos scripts da própria origem separadamente do HTML. Mantenha testes de conta logada e de visitantes em grupos distintos.

## Manutenção

A compilação limpa do OpenNext e a simulação do Wrangler terminaram sem alertas. O cache de produção do Edge descarta o mapa de importações usado pelo depurador do Next 15. Ao atualizar o Next, confira se ainda é necessário o ajuste em `next.config.ts`. Teste a partir de um diretório de compilação novo, pois reutilizar o cache pode esconder o aviso original.

A instalação ainda avisa sobre o fim do suporte ao ESLint 9. A configuração do Next 15 aceita até a versão 9. O ensaio com ESLint 10 e a configuração do Next 16 encontrou conflitos em `eslint-plugin-import`, `eslint-plugin-react` e `eslint-plugin-jsx-a11y`. Reavalie o conjunto antes de atualizar, preservando as verificações de acessibilidade. O comando `npm ls --all` deve continuar passando sem conflitos.
