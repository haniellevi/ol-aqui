const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const html = renderToStaticMarkup(carregar('src/app/admin/pecas/page.tsx').default());

test('galeria permite uma aba por linha quando a largura em relação à letra diminui', () => {
  assert.match(html, /data-slot="tabs"[^>]*@container\/abas/);
  assert.match(html, /role="tablist"[^>]*@max-3xs\/abas:\*:basis-full/);
  assert.equal(html.match(/role="tab"/g).length, 3);
});

test('tabela empilhada preserva os cabeçalhos e mostra os rótulos junto de cada valor', () => {
  const colunas = [...html.matchAll(/<th [^>]*scope="col"[^>]*>([^<]+)<\/th>/g)].map(m => m[1]);
  assert.deepEqual(colunas, ['Mês', 'Lojas', 'Recebido']);
  assert.match(html, /<thead [^>]*@max-3xs\/painel:sr-only/);
  const linhas = html.match(/<tbody[^>]*>(.*?)<\/tbody>/s)[1].match(/<tr .*?<\/tr>/gs);
  assert.equal(linhas.length, 2);
  for (const linha of linhas) {
    assert.match(linha, /<th scope="row"[^>]*overflow-wrap:normal/);
    const rotulos = [...linha.matchAll(/<td [^>]*whitespace-nowrap[^>]*><span aria-hidden="true"[^>]*@max-3xs\/painel:inline[^>]*>([^<]+)<\/span>/g)];
    assert.deepEqual(rotulos.map(m => m[1]), colunas.slice(1));
  }
});
