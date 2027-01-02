const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

const { caminhoInterno } = carregar('src/lib/caminho-seguro.ts');
const { linkSeguro } = carregar('src/components/paginas/markdown.tsx', { 'next/link': () => null });

const FORA = [
  '//fora.test',
  '///fora.test',
  '/\\fora.test',
  '/\t/fora.test',
  'https://fora.test',
  'javascript:alert(1)',
  // Viram outro site só depois de o endereço ser normalizado.
  '/.//fora.test',
  '/..//fora.test',
  '/././/fora.test',
  '/../..//fora.test',
  '/%2e//fora.test',
  '/%2E//fora.test',
  '/%2e%2e//fora.test',
  '/.%2e//fora.test',
  '/a/..//fora.test',
  '/a/%2e%2e//fora.test',
  '/a/b/../..//fora.test',
  '/.///fora.test',
  '/.//fora.test/entrar?x=1#y',
];

for (const valor of FORA) {
  test(`caminhoInterno recusa ${JSON.stringify(valor)}`, () => assert.equal(caminhoInterno(valor), null));
}

test('caminhoInterno recusa valor vazio', () => {
  for (const valor of [null, undefined, '', '  ']) assert.equal(caminhoInterno(valor), null);
});

test('caminhoInterno mantém caminho, busca e âncora do próprio site', () => {
  for (const [valor, esperado] of [
    ['/', '/'],
    ['/minha-conta', '/minha-conta'],
    ['/minha-conta?x=1#y', '/minha-conta?x=1#y'],
    [' /radar/pedir ', '/radar/pedir'],
    ['/a/../busca?q=moto', '/busca?q=moto'],
    ['/./busca', '/busca'],
    // Duas barras fora do começo não trocam de site.
    ['/a//b', '/a//b'],
    ['/busca?de=//fora.test', '/busca?de=//fora.test'],
    ['/busca#//fora.test', '/busca#//fora.test'],
    ['/?redirect_url=https://fora.test', '/?redirect_url=https://fora.test'],
  ]) assert.equal(caminhoInterno(valor), esperado);
});

test('link de página escrita no painel não sai do site por caminho disfarçado', () => {
  assert.equal(linkSeguro('/.//fora.test'), null);
  assert.equal(linkSeguro('/termos#uso'), '/termos#uso');
});
