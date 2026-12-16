const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { carregar } = require('./carregar.cjs');
const { marca } = carregar('src/lib/marca.ts');
const ler = url => readFileSync('public' + url.split('?')[0]);

test('Aba, atalhos e logos usam o toldo aprovado da Feira', async () => {
  const { feira } = await import('../docs/marca/feira.mjs');
  const toldo = feira('', '', '').match(/d="([^"]+)"/)[1];
  for (const url of Object.values(marca)) {
    assert.ok(url.includes('feira-01'), url);
    if (url.includes('.svg')) assert.ok(ler(url).includes(toldo), url);
  }
  assert.deepEqual(ler(marca.favicon), ler('/icon.svg'));
  assert.deepEqual(ler(marca.apple), ler('/apple-icon.png'));
  assert.equal(ler(marca.ico).readUInt16LE(4), 3);
});

test('Os ícones instaláveis têm o tamanho declarado e usam as cores da interface', async () => {
  const manifest = carregar('src/app/manifest.ts').default();
  const css = readFileSync('src/app/globals.css', 'utf8').toLowerCase();
  assert.ok(css.includes('--color-fundo: ' + manifest.background_color.toLowerCase()));
  assert.ok(css.includes('--color-beringela: ' + manifest.theme_color.toLowerCase()));
  assert.deepEqual(manifest.icons.map(i => i.src), [marca.pequena, marca.grande]);
  for (const {src, sizes} of [...manifest.icons, {src: marca.apple, sizes: '180x180'}]) {
    const {width, height} = await require('sharp')(ler(src)).metadata();
    assert.equal(sizes, width + 'x' + height);
  }
});
