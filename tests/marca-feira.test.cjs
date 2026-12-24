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
  assert.deepEqual(manifest.icons.map(i => i.src), [marca.pequena, marca.grande, marca.adaptavel]);
  for (const {src, sizes} of [...manifest.icons, {src: marca.apple, sizes: '180x180'}]) {
    const {width, height, hasAlpha} = await require('sharp')(ler(src)).metadata();
    assert.equal(hasAlpha, false);
    assert.equal(sizes, width + 'x' + height);
  }
});

test('O símbolo cabe no círculo seguro do Android e na miniatura quadrada do link', async () => {
  const sharp = require('sharp');
  const manifest = carregar('src/app/manifest.ts').default();
  const adaptavel = manifest.icons.find(i => i.purpose === 'maskable');
  const imagem = sharp(ler(adaptavel.src));
  const {width} = await imagem.metadata();
  const pixels = await imagem.raw().toBuffer();
  const fundo = pixels.subarray(0, 3);
  for (let i = 0; i < pixels.length; i += 3) {
    if (fundo.equals(pixels.subarray(i, i + 3))) continue;
    const x = (i / 3) % width + 0.5 - width / 2;
    const y = Math.floor(i / 3 / width) + 0.5 - width / 2;
    assert.ok(Math.hypot(x, y) <= width * 0.4);
  }

  const link = sharp('src/app/opengraph-image.png');
  const {width: w, height: h} = await link.metadata();
  assert.deepEqual([w, h], [1200, 630]);
  const {info} = await link.trim().toBuffer({resolveWithObject: true});
  assert.ok(info.width > h / 2 && info.width < h);
  assert.ok(Math.abs(-info.trimOffsetLeft + info.width / 2 - w / 2) < 2);
});
