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
    'next/navigation': 'export function unstable_rethrow() {} export const usePathname=()=>location.pathname;',
    '@clerk/nextjs': 'export const useAuth=()=>({userId:window.usuario});',
    '@/components/aki/foto-produto-aki': 'export function FotoProdutoAki() {}',
    '@/lib/dados/fotos': `
      export async function criarUrlEnvioFoto(id, { formato }) {
        window.rotas.push(location.pathname);
        if (window.falha === 'assinatura') throw TypeError('Failed to fetch: detalhe interno');
        const nome = id + '/' + (++window.envios) + '.' + formato;
        return {ok:true,dados:{urlEnvio:'/enviar/'+nome,urlPublica:'/fotos/'+nome}};
      }
      export async function apagarFoto(url) { window.removidas.push(url) }`,
    '@/app/(conta)/anunciar/actions': `
      export async function abrirFilaFotos(id, usuario, vitrine, iniciar) {
        if (usuario !== window.usuario) throw Error('outra conta');
        if (iniciar && !localStorage.getItem(id)) {
          await novoRascunho({ iniciarFotos:vitrine, chave:id });
          localStorage.setItem(id, '[]');
        }
        return JSON.parse(localStorage.getItem(id) || '[]');
      }
      export async function confirmarFotoFila(id,usuario,vitrine,rascunho,url,antes) {
        const urls = [...antes,url];
        const r = await salvarFotos(id,urls,antes);
        localStorage.setItem(id,JSON.stringify(r.fotosAtuais || urls));
        if (window.falha === 'resposta') throw TypeError('resposta perdida');
        return r.fotosAtuais || urls;
      }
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
      import {RetomarFotos} from '@/components/anunciar/retomar-fotos';
      import {pendentes} from '@/components/anunciar/fila-local';
      window.usuario = location.search.includes('outra') ? 'outra' : 'titular';
      window.pendentes = pendentes;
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
        if (op.method==='HEAD') return {ok:false};
        const arquivo = op.body.get('');
        const img = await createImageBitmap(arquivo);
        window.puts.push({tipo:arquivo.type,largura:img.width,altura:img.height,metodo:op.method,url});
        img.close();
        return enviar(url, op);
      };
      const gerente = location.search.includes('gerente');
      createRoot(document.getElementById('app')).render(
        location.pathname === '/' ? <RetomarFotos/> : <CorpoPasso><EnvioFotos usuario={window.usuario} vitrine="loja-assistida" rascunho id={gerente?'':'rascunho-vendedor'} inicio={gerente?{vitrine:'loja-assistida'}:undefined}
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
  // MDR_CHROMIUM aponta outro Chromium quando o do Playwright instalado não existe nesta máquina.
  browser = await chromium.launch({ executablePath:process.env.MDR_CHROMIUM || chromium.executablePath(), args:['--disable-background-networking'] });
});
after(async () => browser?.close());

async function iniciar(t, falha, gerente = false) {
  const contexto = await browser.newContext({viewport:{width:360,height:760},serviceWorkers:'block'});
  const page = await contexto.newPage();
  t.after(() => contexto.close());
  page.setDefaultTimeout(6000);
  await contexto.route('**/*', async route => {
    const pedido = route.request();
    if (pedido.isNavigationRequest()) return route.fulfill({contentType:'text/html',body:'<meta charset="UTF-8"><div id="app"></div>'});
    if (pedido.method() === 'PUT' && pedido.url().startsWith('http://localhost/enviar/')) {
      return (await pedido.frame().page().evaluate(() => window.falha)) === 'put' ? route.abort('internetdisconnected') : route.fulfill({status:200,body:'{}'});
    }
    return route.abort();
  });
  await page.goto('http://localhost/anunciar'+(gerente?'?gerente':''));
  await page.evaluate(modo => {
    window.falha=modo;
    if (modo === 'semEspaco') IDBObjectStore.prototype.put=()=>{throw new DOMException('sem espaço','QuotaExceededError')};
  }, falha);
  await page.addStyleTag({ content:css });
  await page.addScriptTag({ content:js });
  await page.locator('input[multiple]').waitFor({ state:'attached' });
  await page.waitForSelector('form[aria-busy="false"]');
  return page;
}

async function escolher(page, invalida = false, quantidade = 1) {
  await page.evaluate(async ([ruim, n]) => {
    const c = document.createElement('canvas');
    c.width = 2400; c.height = 1200;
    c.getContext('2d').fillRect(0,0,800,300);
    const blob = ruim ? 'arquivo corrompido' : await new Promise(resolve => c.toBlob(resolve,'image/png'));
    const lista = new DataTransfer();
    for(let i=0;i<n;i++) lista.items.add(new File([blob], 'produto'+i+'.png', {type:'image/png'}));
    const input = document.querySelector('input[multiple]');
    input.files=lista.files;
    input.dispatchEvent(new Event('change',{bubbles:true}));
  }, [invalida, quantidade]);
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
  assert.equal(await page.evaluate(() => window.dispatchEvent(new Event('beforeunload', {cancelable:true}))), true);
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
  await page.waitForSelector("ol li",{state:"detached"});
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

async function aguardarFila(page) {
  const limite = Date.now() + 8000;
  while (await page.evaluate(async () => (await pendentes('titular')).length)) {
    assert.ok(Date.now() < limite, "a fila não foi esvaziada");
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}

async function reabrir(page, outra = false) {
  const contexto = page.context();
  await page.close();
  const nova = await contexto.newPage();
  nova.setDefaultTimeout(8000);
  await nova.goto('http://localhost/' + (outra ? '?outra' : ''));
  await nova.addScriptTag({content:js});
  await nova.waitForFunction(() => window.pendentes);
  return nova;
}

test('fechar antes do envio e reabrir no Início mantém a conta, a loja e o rascunho', async t => {
  const pagina = await iniciar(t, 'put', true);
  await escolher(pagina);
  const id = await pagina.evaluate(() => aberturas[0].chave);
  const outra = await reabrir(pagina, true);
  assert.equal(await outra.evaluate(async () => (await pendentes('titular')).length),1);
  assert.deepEqual(await outra.evaluate(() => [puts.length,gravacoes.length]), [0,0]);
  const voltou = await reabrir(outra);
  await aguardarFila(voltou);
  assert.deepEqual(await voltou.evaluate(() => [puts.length,gravacoes[0].id,aberturas.length]),[1,id,0]);
});

for (const falha of ['salvar','resposta']) test('reabrir após PUT evita duplicação em caso de falha de '+falha, async t => {
  const pagina = await iniciar(t, falha);
  await escolher(pagina);
  const voltou = await reabrir(pagina);
  await aguardarFila(voltou);
  assert.equal(await voltou.evaluate(() => puts.length),0);
  assert.equal(await voltou.evaluate(() => JSON.parse(localStorage.getItem('rascunho-vendedor')).length),1);
  assert.equal(await voltou.evaluate(() => gravacoes.length),falha === 'salvar' ? 1 : 0);
});

test('três fotos escolhidas offline continuam em sequência no Início, inclusive antes de criar o rascunho', async t => {
  const page = await iniciar(t, null, true);
  await page.context().setOffline(true);
  await escolher(page, false, 3);
  await page.getByText(/Fotos guardadas neste aparelho/).waitFor();
  assert.equal(await page.evaluate(() => document.body.scrollWidth),360);
  const lote = await page.evaluate(async () => (await pendentes('titular')).map(f=>[f.anuncio,f.chave,f.arquivo.size]));
  assert.equal(lote.length,3);
  assert.equal(new Set(lote.map(f=>f[0])).size,1);
  assert.equal(new Set(lote.map(f=>f[1])).size,3);
  assert.ok(lote.every(f=>f[2]>0));
  assert.equal(await page.evaluate(()=>aberturas.length),0);
  const contexto = page.context();
  await page.close();
  await contexto.setOffline(false);
  const inicio = await contexto.newPage();
  await inicio.goto('http://localhost/');
  await inicio.addScriptTag({content:js});
  await aguardarFila(inicio);
  const r = await inicio.evaluate(()=>({puts,aberturas,gravacoes}));
  assert.equal(r.aberturas.length,1);
  assert.equal(r.puts.length,3);
  assert.equal(r.aberturas[0].chave,lote[0][0]);
  assert.deepEqual(r.gravacoes.map(g=>g.urls.length),[1,2,3]);
  assert.deepEqual(r.gravacoes[2].urls.slice(0,2),r.gravacoes[1].urls);
});

test('sem espaço informa o risco, mantém o envio em memória e protege a saída', async t => {
  const page = await iniciar(t, 'semEspaco');
  await page.evaluate(()=>{window.falha='put'});
  await escolher(page);
  await page.getByText(/Mantenha esta tela aberta/).waitFor();
  assert.equal(await page.evaluate(() => dispatchEvent(new Event('beforeunload',{cancelable:true}))),false);
  assert.equal(await page.evaluate(async ()=>(await pendentes('titular')).length),0);
  await repetir(page);
  assert.equal(await page.evaluate(()=>gravacoes.length),1);
});

test('voltar à internet retoma automaticamente na tela de fotos', async t => {
  const page = await iniciar(t, null);
  await page.context().setOffline(true);
  await escolher(page);
  await page.getByLabel('Fotos do anúncio').getByText(/Sem internet/).waitFor();
  await page.context().setOffline(false);
  await aguardarFila(page);
  assert.equal(await page.evaluate(()=>gravacoes.length),1);
});

test('ao remover uma foto pendente ela não volta no próximo acesso', async t => {
  const pagina = await iniciar(t, 'put');
  await escolher(pagina);
  await pagina.getByText('Remover', {exact:true}).click();
  await pagina.waitForSelector('ol li', {state:'detached'});
  const voltou = await reabrir(pagina);
  assert.deepEqual(await voltou.evaluate(async () => [(await pendentes('titular')).length, puts.length]), [0,0]);
});

test('duas abas retomam uma única cópia da mesma foto', async t => {
  const pagina = await iniciar(t, 'put');
  await escolher(pagina);
  const contexto = pagina.context();
  await pagina.close();
  const abas = await Promise.all([contexto.newPage(),contexto.newPage()]);
  await Promise.all(abas.map(async page => {
    await page.goto('http://localhost/');
    await page.addScriptTag({content:js});
    await aguardarFila(page);
  }));
  const totais = await Promise.all(abas.map(page=>page.evaluate(()=>[puts.length,gravacoes.length])));
  assert.equal(totais[0][0]+totais[1][0],1);
  assert.equal(totais[0][1]+totais[1][1],1);
});
