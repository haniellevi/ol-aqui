const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement: h } = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

test('a Lia tem um único lugar reservado no topo das páginas com menu de lojista', async () => {
  const mocks = {
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ vitrine: { tipo: 'loja' }, perfil: {} }) },
    '@/lib/dados/favoritos': { meusFavoritos: async () => ({ itens: [], total: 0 }), FAVORITOS_POR_PAGINA: 24 },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }) },
    '@/app/(conta)/_loja/actions': {},
    '@/components/conta/form-verificacao-vendedor': {},
    '@/components/conta/lista-favoritos': {},
    '@/components/conta/excluir-loja': {},
    '@/components/conta/encerrar-acesso': {},
  };
  for (const rota of ['favoritos', 'lojas', 'verificacao']) {
    const { default: pagina } = carregar('src/app/(conta)/minha-conta/' + rota + '/page.tsx', mocks);
    const html = render(await pagina({ searchParams: Promise.resolve({}) }));
    assert.equal(html.match(/data-lia-integrada/g)?.length, 1, rota);
    assert.match(html.match(/<header\b.*?<\/header>/s)?.[0] ?? '', /data-lia-integrada/, rota);
  }
});

test('a busca estreita conserva o rótulo associado quando a dica sai do campo', () => {
  const { CampoBusca } = carregar('src/components/busca/campo-busca.tsx');
  const html = render(h(CampoBusca, { id: 'catalogo', rotulo: 'Buscar anúncio por título ou código', placeholder: 'Título ou código' }));
  assert.match(html, /@container\/busca/);
  assert.match(html, /<label for="catalogo"[^>]*@max-2xs\/busca:not-sr-only[^>]*>Buscar anúncio por título ou código<\/label>/);
  assert.match(html, /<input [^>]*id="catalogo"[^>]*@max-2xs\/busca:placeholder:text-transparent/);
});

test('o seletor nativo mantém a escolha inteira e permite crescer em altura', () => {
  const { Seletor } = carregar('src/components/conta/seletor.tsx');
  const html = render(h(Seletor, { name: 'cidade', rotulo: 'Cidade', tamanho: 'toque', defaultValue: 'exemplo' },
    h('option', { value: 'exemplo' }, 'Morro Cabeça no Tempo (PI)')));
  assert.match(html, /<option value="exemplo" selected="">Morro Cabeça no Tempo \(PI\)<\/option>/);
  assert.match(html, /<select [^>]*whitespace-normal/);
  assert.doesNotMatch(html, /(?:\s|:)h-(?:controle|toque)\b/);
});
