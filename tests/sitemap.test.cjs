const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

const regiao = { id: 'regiao', cidadeSede: 'Corrente' };
const anuncio = { id: 'ab123456-0000-4000-8000-000000000001', slug: 'mesa', criado_em: '2026-12-21T12:00:00Z', total: 1 };

function preparar(rpc) {
  const mocks = {
    '@/lib/dados/categorias': { listarCategorias: async () => [{ slug: 'casa', filhas: [{ slug: 'moveis' }] }] },
    '@/lib/dados/regiao': { regiaoAtual: async () => regiao },
    '@/lib/dados/premiado': { resumoPremiado: async () => ({ ligado: false }) },
    '@/lib/supabase/server': { createClient: async () => ({ rpc }) },
    'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/falhas': { registrarFalha: async () => {} },
  };
  return { sitemap: carregar('src/app/sitemap.ts', mocks).default, mocks };
}

test('sitemap mantém as páginas já lidas quando falha a próxima consulta do catálogo', async () => {
  const { sitemap } = preparar(async (nome, { p_offset, p_limite }) => {
    if (nome === 'catalogo_anuncios') return { data: [anuncio] };
    if (p_offset || nome !== 'catalogo_lojas') return { error: { message: 'indisponível' } };
    return { data: Array.from({ length: p_limite }, (_, i) => ({ slug: 'loja-' + i, total: 50 })) };
  });
  const caminhos = (await sitemap()).map(item => new URL(item.url).pathname);
  assert.equal(caminhos.filter(c => c.startsWith('/loja/')).length, 48);
  assert.ok(caminhos.includes('/anuncio/mesa'));
  assert.ok(caminhos.includes('/c/casa/moveis'));
});

test('sem ofertas, o sitemap preserva as categorias e não lista os perfis individuais', async () => {
  const { sitemap } = preparar(async () => ({ data: [] }));
  const caminhos = (await sitemap()).map(item => new URL(item.url).pathname);
  assert.ok(caminhos.includes('/c/casa'));
  assert.ok(caminhos.includes('/c/casa/moveis'));
  assert.ok(!caminhos.some(c => /^\/(loja|anuncio|vendedor)\//.test(c)));
});

test('sitemap evita consultar preço e UF, preservando os dados dos cards no catálogo', async () => {
  const chamadas = [];
  const { sitemap, mocks } = preparar(async nome => {
    chamadas.push(nome);
    if (nome === 'catalogo_lojas') return { data: [] };
    if (nome === 'catalogo_anuncios') return { data: [anuncio] };
    return { data: [{ id: anuncio.id, uf: 'PI' }] };
  });
  const mapa = await sitemap();
  assert.equal(mapa.find(item => item.url.endsWith('/anuncio/mesa')).lastModified, anuncio.criado_em);
  assert.deepEqual(chamadas.sort(), ['catalogo_anuncios', 'catalogo_lojas']);
  const { anunciosCatalogo } = carregar('src/lib/dados/catalogo.ts', {
    '@/lib/supabase/server': mocks['@/lib/supabase/server'],
    'next/navigation': mocks['next/navigation'],
    '@/lib/falhas': mocks['@/lib/falhas'],
  });
  assert.equal((await anunciosCatalogo(regiao, 'feed', 24))[0].uf, 'PI');
});
