// Executar com Playwright e Chromium locais: node --test tests/fixtures/fotos-anuncio.cjs
// A tela, o canvas, os arquivos e o PUT multipart são reais. Nenhum pedido sai do navegador.
const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { build } = require('esbuild');
const { readFile } = require('node:fs/promises');

let browser, js, css;
before(async () => {
  const mocks = {
    'next/link': 'export default () => null',
    'next/navigation': 'export function unstable_rethrow() {}',
    '@/components/aki/foto-produto-aki': 'export function FotoProdutoAki() {}',
    '@/lib/dados/fotos': `
      export async function criarUrlEnvioFoto(id, formato) {
        window.rotas.push(location.pathname);
        if (window.falha === 'assinatura') throw TypeError('Failed to fetch: detalhe interno');
        const nome = id + '/' + (++window.envios) + '.' + formato;
        return {ok:true,dados:{urlEnvio:'/enviar/'+nome,urlPublica:'/fotos/'+nome}};
      }
      export async function apagarFoto(url) { window.removidas.push(url) }`,
    '@/app/(conta)/anunciar/actions': `
      export async function novoRascunho({ iniciarFotos, chave }) {
        window.aberturas.push({ iniciarFotos, chave });
        return {ok:chave};
      }
      export async function salvarFotos(id, urls, antes) {
        window.rotas.push(location.pathname);
        window.gravacoes.push({id, urls, antes});
        if (window.falha === 'salvar') throw TypeError('Failed to fetch');
        if (window.falha === 'conflito') return {ok:false, fotosAtuais:[...urls, '/fotos/outra.webp'], erro:{mensagem:'As fotos mudaram em outra janela.'}};
        return {ok:true};
      }`,
  };
  const r = await build({
    stdin: {resolveDir:process.cwd(), loader:'tsx', contents:`
      import {createRoot} from 'react-dom/client';
      import {EnvioFotos} from '@/components/anunciar/envio-fotos';
      import {CorpoPasso} from '@/components/anunciar/barra-continuar';
      Object.assign(window, {envios:0, aberturas:[], gravacoes:[], removidas:[], puts:[], compressoes:0, rotas:[]});
      const normal = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function(cb,tipo,q) {
        if (tipo === 'image/webp') window.compressoes++;
        const semFormato = window.semConversao || (window.jpeg && tipo === 'image/webp');
        normal.call(this,cb,semFormato ? 'image/png' : tipo,q);
      };
      const enviar = window.fetch;
      window.fetch = async (url, op) => {
        const arquivo = op.body.get('');
        const img = await createImageBitmap(arquivo);
        window.puts.push({tipo:arquivo.type,largura:img.width,altura:img.height,metodo:op.method,url});
        img.close();
        return enviar(url, op);
      };
      const gerente = location.search.includes('gerente');
      createRoot(document.getElementById('app')).render(
        <CorpoPasso><EnvioFotos id={gerente?'':'rascunho-vendedor'} inicio={gerente?{vitrine:'loja-assistida'}:undefined}
          fotosIniciais={[]} editar={false} minimo={1} maximo={3} podeEditarComAki={!gerente}/></CorpoPasso>
      );`},
    bundle:true, write:false, jsx:'automatic', define:{'process.env':'{"NODE_ENV":"production"}'},
    plugins: [{name:'local', setup(b) {
      b.onResolve({filter:/.*/}, args => Object.hasOwn(mocks,args.path) ? {path:args.path,namespace:'mock'} : undefined);
      b.onLoad({filter:/.*/,namespace:'mock'}, args => ({contents:mocks[args.path]}));
    }}],
  });
  js = r.outputFiles[0].text;
  css = (await require('postcss')([require('@tailwindcss/postcss')()]).process(await readFile('src/app/globals.css','utf8'),{from:'src/app/globals.css'})).css;
  browser = await chromium.launch({ executablePath:chromium.executablePath(), args:['--disable-background-networking'] });
});
after(async () => browser?.close());

async function iniciar(t, falha, gerente = false) {
  const page = await browser.newPage({viewport:{width:360,height:760},serviceWorkers:'block'});
  t.after(() => page.close());
  page.setDefaultTimeout(6000);
  await page.route('**/*', async route => {
    const pedido = route.request();
    if (pedido.isNavigationRequest()) return route.fulfill({contentType:'text/html',body:'<meta charset="UTF-8"><div id="app"></div>'});
    if (pedido.method() === 'PUT' && pedido.url().startsWith('http://localhost/enviar/')) {
      return (await page.evaluate(() => window.falha)) === 'put' ? route.abort('internetdisconnected') : route.fulfill({status:200,body:'{}'});
    }
    return route.abort();
  });
  await page.goto('http://localhost/anunciar'+(gerente?'?gerente':''));
  await page.evaluate(modo => { window.falha=modo; }, falha);
  await page.addStyleTag({ content:css });
  await page.addScriptTag({ content:js });
  await page.locator('input[multiple]').waitFor({ state:'attached' });
  return page;
}

async function escolher(page, invalida = false) {
  await page.evaluate(async ruim => {
    const c = document.createElement('canvas');
    c.width = 2400; c.height = 1200;
    c.getContext('2d').fillRect(0,0,800,300);
    const blob = ruim ? 'arquivo corrompido' : await new Promise(resolve => c.toBlob(resolve,'image/png'));
    const lista = new DataTransfer();
    lista.items.add(new File([blob], 'produto.png', {type:'image/png'}));
    const input = document.querySelector('input[multiple]');
    input.files=lista.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }, invalida);
  await page.waitForSelector('ol li');
  await page.waitForSelector('form[aria-busy="false"]');
}

async function repetir(page) {
  await page.evaluate(() => { window.falha = null; });
  await page.getByText('Tentar de novo', { exact:true }).click();
  await page.waitForSelector('form[aria-busy="false"]');
  assert.equal(await page.getByText('Tentar de novo', { exact:true }).count(),0);
}

test('gerente retoma o envio sem criar outro rascunho ou comprimir de novo', async t => {
  const page = await iniciar(t, 'put', true);
  await escolher(page);
  assert.match(await page.locator('li').innerText(), /Confira a internet/);
  assert.deepEqual(await page.evaluate(() => rotas), ['/anunciar']);
  assert.equal(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', {cancelable:true}))), false);
  await repetir(page);
  const dados = await page.evaluate(() => ({puts, aberturas, gravacoes, compressoes, largura:document.body.scrollWidth}));
  assert.equal(dados.aberturas.length,1);
  assert.equal(dados.aberturas[0].iniciarFotos,'loja-assistida');
  assert.equal(dados.gravacoes[0].id,dados.aberturas[0].chave);
  assert.equal(dados.puts.length,2);
  assert.deepEqual(dados.puts[1], {tipo:'image/webp',largura:1600,altura:800,metodo:'PUT',url:'/enviar/'+dados.aberturas[0].chave+'/2.webp'});
  assert.equal(dados.compressoes,1);
  assert.deepEqual(await page.evaluate(() => rotas), ['/anunciar','/anunciar','/anunciar']);
  assert.equal(dados.largura,360);
  assert.equal(await page.locator('button[aria-label*="Lia"]').count(),0);
  await page.getByText('Continuar', {exact:true}).click();
  await page.waitForURL('http://localhost/anunciar/categoria?rascunho='+dados.aberturas[0].chave);
  await page.goBack();
  await page.waitForURL('http://localhost/anunciar/fotos?rascunho='+dados.aberturas[0].chave);
});

test('a primeira foto e as seguintes usam a rota original até avançar', async t => {
  const page = await iniciar(t, null, true);
  await escolher(page);
  assert.equal(new URL(page.url()).pathname, '/anunciar');
  assert.equal(await page.locator('ol li img').count(), 1);
  await escolher(page);
  await page.waitForFunction(() => window.gravacoes.length === 2);
  assert.equal(await page.locator('ol li img').count(), 2);
  const dados = await page.evaluate(() => ({ rotas, aberturas, gravacoes }));
  assert.deepEqual(dados.rotas, ['/anunciar','/anunciar','/anunciar','/anunciar']);
  assert.equal(dados.aberturas.length, 1);
  assert.equal(dados.gravacoes[1].id, dados.aberturas[0].chave);
  assert.deepEqual(dados.gravacoes[1].antes, dados.gravacoes[0].urls);
  assert.equal(dados.gravacoes[1].urls.length, 2);
});

test('vendedor sem WebP usa JPEG e repete só a gravação em caso de falha', async t => {
  const page = await iniciar(t, 'salvar');
  await page.evaluate(() => { window.jpeg = true; });
  await escolher(page);
  await repetir(page);
  const dados = await page.evaluate(() => ({puts, gravacoes}));
  assert.deepEqual(dados.puts,[{tipo:'image/jpeg',largura:1600,altura:800,metodo:'PUT',url:'/enviar/rascunho-vendedor/1.jpg'}]);
  assert.equal(dados.gravacoes.length,2);
  assert.deepEqual(dados.gravacoes[0],dados.gravacoes[1]);
  assert.equal(await page.locator('button[aria-label*="Lia"]').count(),1);
});

test('foto inválida pode ser removida sem rede, gravação ou envio', async t => {
  const page = await iniciar(t, 'salvar');
  await escolher(page, true);
  assert.match(await page.locator('li').innerText(), /preparar a foto/);
  await page.getByText('Remover',{exact:true}).click();
  assert.deepEqual(await page.evaluate(() => [puts.length,gravacoes.length,removidas.length]),[0,0,0]);
  assert.equal(await page.locator('ol li').count(),0);
});

test('navegador que só gera PNG não envia o arquivo com extensão JPG', async t => {
  const page = await iniciar(t, null);
  await page.evaluate(() => { window.semConversao = true; });
  await escolher(page);
  assert.equal(await page.evaluate(() => puts.length),0);
  assert.match(await page.locator('li').innerText(), /preparar a foto/);
});

test('falha ao preparar o envio exibe instrução de recuperação sem detalhe técnico', async t => {
  const page = await iniciar(t, 'assinatura');
  await escolher(page);
  assert.doesNotMatch(await page.locator('li').innerText(),/Failed to fetch|interno/);
  await repetir(page);
});

test('sincronizar foto já confirmada em outra aba mantém as duas prontas', async t => {
  const page = await iniciar(t, 'conflito');
  await escolher(page);
  assert.equal(await page.locator('ol li').count(),2);
  assert.equal(await page.getByText('Tentar de novo', { exact:true }).count(),0);
  assert.equal(await page.locator('button[aria-label*="Lia"]').count(),2);
});
