const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

test('seções do documento têm âncoras únicas e preservam as existentes', () => {
  const { Markdown, separarDocumento } = carregar('src/components/paginas/markdown.tsx');
  const texto = '## Dados\n\n### Dados\n\n## Dados 2\n\n## **Dados**\n\n## ⚠\n\n## ⚠';
  const ids = [...render(React.createElement(Markdown, { texto })).matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(ids, ['dados', 'dados-3', 'dados-2', 'dados-4', 'secao', 'secao-2']);
  assert.deepEqual(separarDocumento(texto).secoes.map((t) => t.id), ids.filter((id) => id !== 'dados-3'));
});

test('uma versão legal específica mantém o texto correto e distingue ausência de falha', async () => {
  const atual = { id: 'atual', versao: 2, ativo: true, publicado_em: '2026-11-10T12:00:00Z', titulo: 'Termos atuais', conteudo: 'Texto atual' };
  const antiga = { ...atual, id: 'antiga', ativo: false, versao: 1, titulo: 'Termos antigos', conteudo: 'Texto histórico' };
  const abrir = async (pedida) => {
    const { PaginaDocumento } = carregar('src/components/paginas/pagina-documento.tsx', {
      '@/lib/dados/paginas': {
        documentoAtivo: async () => atual,
        documentoVersao: async () => { if (pedida instanceof Error) throw pedida; return pedida; },
        versoesDocumento: async () => [atual, antiga],
      },
    });
    return render(await PaginaDocumento({ tipo: 'termos', versao: 1 }));
  };
  const h = await abrir(antiga);
  assert.match(h, /Versão arquivada/);
  assert.match(h, /Texto histórico/);
  assert.match(h, /<a(?=[^>]* aria-current="page")(?=[^>]* href="\/termos\?versao=1")/);
  const falta = await abrir(null);
  assert.match(falta, /Versão 1 não encontrada/);
  assert.doesNotMatch(falta, /Texto atual/);
  const falha = await abrir(Error('offline'));
  assert.match(falha, /Não conseguimos abrir o documento/);
  assert.match(falha, /href="\/termos\?versao=1"/);
  assert.doesNotMatch(falha, /Texto atual/);
});

test('planos só oferecem contratação para o público elegível e mantêm a origem', async () => {
  const plano = { codigo: 'full', nome: 'Plano Full', publico: 'pj', preco_centavos: 9900, periodo_dias: 30, limite_anuncios: null };
  const abrir = async (tipo) => {
    const { default: Planos } = carregar('src/app/(publico)/planos/page.tsx', {
      '@/lib/dados/gratuidade': { minhaGratuidade: async () => null, gratuidadeRegional: async () => null },
      '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'regiao' }) },
      "@/lib/dados/loja-ativa": { lojaEscolhida: async () => null },
      '@clerk/nextjs/server': { auth: async () => ({ userId: tipo ? 'usuario' : null }) },
      '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ vitrine: { tipo } }) },
      '@/lib/supabase/server': { createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }) },
      '@/lib/dados/vitrine-completa': { planosPublicos: async () => [plano], perguntasDosPlanos: async () => [] },
    });
    return render(await Planos({ searchParams: Promise.resolve({ origem: 'radar' }) }));
  };
  const pf = await abrir('pf');
  assert.match(pf, /por 30 dias/);
  assert.doesNotMatch(pf, /plano=full/);
  assert.match(await abrir('loja'), /\/minha-conta\/plano\?origem=radar&amp;plano=full/);
  assert.match(await abrir(null), /redirect_url=%2Fplanos%3Forigem%3Dradar/);
});

test('leitura por seção mantém introdução, subtítulos, listas, texto e links do documento completo', async () => {
  const { Markdown } = carregar('src/components/paginas/markdown.tsx');
  const conteudo = 'Antes das seções.\n\n## **Dados**\n\n- Nome\n- Cidade\n\n### Outros dados\n\n[Ajuda](/ajuda)\n\n## Direitos\n\nFim do texto.';
  const { PaginaDocumento } = carregar('src/components/paginas/pagina-documento.tsx', {
    '@/lib/dados/paginas': {
      documentoAtivo: async () => ({ id: 'doc', titulo: 'Privacidade', versao: 1, ativo: true, publicado_em: '2026-12-16', conteudo }),
      versoesDocumento: async () => [],
    },
  });
  const pagina = render(await PaginaDocumento({ tipo: 'privacidade', versao: null }));
  const artigo = pagina.match(/<article[^>]*>([\s\S]*?)<\/article>/)[1];
  const texto = html => html.replace(/<[^>]*>/g, '');
  assert.equal(texto(artigo), texto(render(React.createElement(Markdown, { texto: conteudo }))));
  assert.match(pagina, /Ler tudo/);
  assert.doesNotMatch(pagina, /Histórico/);
  assert.equal(artigo.match(/<details/g).length, 2);
  assert.match(artigo, /id="outros-dados".*href="\/ajuda".*<\/details>.*id="direitos"/);
});

test('documentos sem capítulos ou com links no título continuam com leitura direta', () => {
  const { separarDocumento } = carregar('src/components/paginas/markdown.tsx');
  for (const texto of ['Só texto', '## Único\n\nDetalhes', '## [Contato](/ajuda)\n\nTexto\n\n## Outro título']) {
    const { abertura, secoes } = separarDocumento(texto);
    assert.ok(abertura.length);
    assert.equal(secoes.length, 0);
  }
});
