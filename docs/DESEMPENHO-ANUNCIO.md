# Abertura do anúncio em 14/12/2026

No teste local, o servidor começou a responder 83 ms mais cedo. O tempo para terminar o HTML ficou praticamente estável. Não medimos o tempo de exibição da foto real em produção.

| Mediana de 7 aberturas | Antes desta revisão | Depois |
|---|---:|---:|
| Primeiro byte | 261,5 ms | 178,3 ms |
| HTML completo, incluindo sugestões | 347,4 ms | 343,5 ms |

## O que mudou

Depois de resolver o link curto, a página inicia a leitura do anúncio junto com o preço anterior, a UF e, para quem entrou na conta, o favorito. Os dados só entram na tela depois da verificação de visibilidade. Essa antecipação pode fazer uma leitura dispensável quando o link existe mas o anúncio está indisponível. Links antigos seguem a verificação e o redirecionamento anteriores.

No teste de 360 px, o navegador deixou de solicitar a busca, a loja e a entrada na conta antes do clique. Em uma conexão lenta, a primeira abertura desses destinos pode levar mais tempo.

A primeira foto tem prioridade. Para a prévia 4:3, o navegador considera o limite de altura da galeria. A ampliação continua usando o original.

| Largura da tela com densidade 2x | Largura solicitada antes | Depois |
|---|---:|---:|
| 360 px | 750 px | 640 px |
| 390 px | 828 px | 640 px |
| 430 px | 1.080 px | 640 px |
| 1.280 px | 1.920 px | 1.920 px |

## Como repetir

Use uma compilação otimizada local, com serviços simulados e 80 ms de espera por consulta. Abra o mesmo anúncio ativo com link curto, duas fotos e sugestões, sem conta. Descarte a primeira resposta após aquecimento, confira o status 200 e compare as medianas de sete requisições. Para medir apenas o HTML, registre os campos abaixo com o servidor local na porta 4372.

```bash
for tentativa in {1..8}; do
  curl --silent --show-error --output /dev/null \
    --write-out '%{http_code} %{time_starttransfer} %{time_total}\n' \
    http://localhost:4372/anuncio/item-0
done
```

Os tempos do curl estão em segundos. Para as fotos, confira separadamente no Chromium a largura solicitada pelo conjunto de imagens responsivas. A comparação usou a marcação da galeria com requisições interceptadas. A largura escolhida não mede bytes economizados.

O teste em `tests/anuncio.test.cjs` verifica que as leituras começam juntas, sem duplicação, e que o contato não aguarda as sugestões de um anúncio ativo.

## Terceira revisão de 14/12/2026

A comparação abaixo isola a consolidação das consultas. Medimos novamente a base na mesma configuração de Node.js da versão nova. Usamos sete respostas HTTP 200 por tela após aquecimento, com 80 ms simulados por chamada. Os tempos absolutos entre rodadas variam. As tabelas comparam pares da mesma rodada.

| Tela | Primeiro byte antes e depois | HTML completo antes e depois |
|---|---:|---:|
| Início | 105,2 → 104,8 ms | 284,1 → 288,6 ms |
| Busca por bicicleta | 100,9 → 100,5 ms | 266,9 → 185,4 ms |
| Anúncio com sugestões | 187,0 → 185,0 ms | 355,1 → 270,1 ms |

O anúncio completo chegou cerca de 24% mais cedo, e a busca cerca de 31%. O tempo até o primeiro byte variou pouco. Não houve ganho demonstrável no Início. O servidor de teste simula a latência por requisição. O custo de execução da consulta no banco real e o tempo de exibição no celular precisam de medição própria.

### Mudança no banco

A migração `supabase/migrations/20261214010000_busca_cards_completos.sql` reúne a busca e os complementos dos cartões em uma chamada. Reaproveita as funções existentes e a permissão do visitante. A sequência de resultados, o total, o preço anterior e a UF foram verificados com dados fictícios no PostgreSQL 17 isolado.

Para uma publicação futura, aplicar a migração antes do aplicativo. Se a função ainda não estiver no catálogo da API, a aplicação volta às duas consultas anteriores após tentar a nova. Esse caminho temporário tem uma chamada a mais. Falhas comuns de rede ou de acesso não disparam uma repetição.

As sugestões por digitação e a verificação de quantidade dispensam o preço anterior e a UF. A pesquisa de lojas usa o maior termo para restringir resultados antes de paginar. O filtro local ainda valida todos os prefixos. A tela inicial deixa de solicitar patrocinados quando o bloco está desligado.

### Compilação e acesso

**Teste histórico em Node.js.** O aviso sobre a serialização de 192 KiB veio do código do backend do Clerk. A aplicação usa o middleware Node.js e deixa o Node carregar o backend do Clerk. A compilação limpa e a recompilação mantêm o cache do Webpack habilitado. Em ambiente local, verificamos as páginas públicas e o redirecionamento de visitantes sem sessão em `/admin`, `/minha-conta` e `/anunciar`. Antes de publicar, validar o ambiente de hospedagem, a sessão autenticada e o custo de inicialização a frio.

### O que medir em seguida

Na página inicial, as listas de anúncios comuns e patrocinados ainda pedem os complementos separadamente. O bloco de lojas também busca as categorias depois de carregar as vitrines. Vale medir o tempo dessas consultas com um catálogo representativo antes de alterar as funções do Início. A busca com contagem por filtro continua usando o caminho próprio de facetas.

## Publicação no Cloudflare Workers em 14/12/2026

O pacote publicado usa o middleware compatível com o Worker. A compilação fria registrou novamente o aviso do cache do Webpack sobre 192 KiB. Há também avisos em dependências geradas, sobre a comparação com zero negativo e o carregamento de módulos do Node. O build terminou e os fluxos autenticados foram conferidos em produção. O tempo de serialização no build não mede o tempo de abertura de um anúncio.
