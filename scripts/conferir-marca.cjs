// Execute após publicar. Usa só endereços públicos, sem cookies de usuário.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { carregar } = require('../tests/carregar.cjs');
const { marca } = carregar('src/lib/marca.ts');

async function buscar(url) {
  const resposta = await fetch(url, { signal: AbortSignal.timeout(15000) });
  assert.equal(resposta.status, 200, url.href);
  return resposta;
}

async function conferir(base) {
  for (const rota of ['/', '/busca', '/entrar']) {
    const html = await (await buscar(new URL(rota, base))).text();
    for (const arquivo of [marca.favicon, marca.ico, marca.apple, rota === '/entrar' ? marca.comFrase : marca.horizontal]) {
      assert.ok(html.includes('"' + arquivo + '"'), rota + ' sem ' + arquivo);
    }
    if (rota === '/') {
      const imagem = html.match(/property="og:image" content="([^"]+)"/)?.[1];
      assert.ok(imagem?.startsWith('https://mercadodaregiao.com.br/opengraph-image.png'));
      assert.deepEqual(Buffer.from(await (await buscar(new URL(imagem))).arrayBuffer()), fs.readFileSync('src/app/opengraph-image.png'));
    }
  }
  const manifesto = await (await buscar(new URL('/manifest.webmanifest', base))).json();
  assert.deepEqual(manifesto, carregar('src/app/manifest.ts').default());
  for (const arquivo of [...Object.values(marca), '/apple-icon.png', '/icon.svg', '/favicon.ico', '/apple-touch-icon.png']) {
    const url = new URL(arquivo, base);
    const bytes = await (await buscar(url)).arrayBuffer();
    assert.ok(fs.readFileSync('public' + url.pathname).equals(Buffer.from(bytes)), url.href);
  }
  console.log(base, 'OK');
}

(async () => {
  for (const base of ['https://mercadodaregiao.com.br', 'https://www.mercadodaregiao.com.br']) await conferir(base);
})().catch(erro => { console.error(erro.message); process.exitCode = 1; });
