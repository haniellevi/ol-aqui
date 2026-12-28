const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const volta = carregar('src/lib/voltar-depois-de-entrar.ts');

function armazenamento() {
  const dados = new Map();
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    removeItem: (k) => dados.delete(k),
  };
}

beforeEach(() => {
  global.localStorage = armazenamento();
});

test('a lista de ações que continuam depois de entrar é fechada', () => {
  assert.deepEqual([...volta.ACOES_VOLTA], ['salvar', 'conversar', 'denunciar']);
  assert.equal(volta.acaoVolta('salvar'), 'salvar');
  assert.equal(volta.acaoVolta(['denunciar', 'salvar']), 'denunciar');
  assert.equal(volta.acaoVolta('apagar-tudo'), null);
  assert.equal(volta.acaoVolta(undefined), null);
  assert.equal(volta.acaoVolta(''), null);
});

test('o destino de volta passa pelo caminho seguro: nunca leva a outro site', () => {
  for (const ruim of ['//site.invalid', '/\\site.invalid', 'https://site.invalid', '/ok\tsite.invalid', null, undefined, '']) {
    assert.equal(volta.enderecoDeVolta(ruim, 'salvar'), '/', String(ruim));
  }
});

test('o destino de volta mantém caminho, filtros e âncora, e acrescenta a ação', () => {
  const destino = volta.enderecoDeVolta('/anuncio/bike-1?voltar=%2Fbusca%3Fq%3Dmoto#denunciar', 'denunciar');
  assert.equal(destino, '/anuncio/bike-1?voltar=%2Fbusca%3Fq%3Dmoto&acao=denunciar#denunciar');
  assert.equal(volta.enderecoDeVolta('/busca?q=moto'), '/busca?q=moto');
});

test('a ação do endereço troca a anterior, em vez de somar outra', () => {
  assert.equal(volta.enderecoDeVolta('/anuncio/x?acao=salvar', 'conversar'), '/anuncio/x?acao=conversar');
});

test('tirar a ação deixa o resto do endereço como estava', () => {
  assert.equal(volta.semAcaoVolta('/anuncio/x?voltar=%2Fbusca&acao=salvar#denunciar'), '/anuncio/x?voltar=%2Fbusca#denunciar');
  assert.equal(volta.semAcaoVolta('/anuncio/x?acao=salvar'), '/anuncio/x');
});

test('a marca só vale para a mesma ação e o mesmo anúncio', () => {
  volta.guardarMarcaAcao('salvar', 'anuncio-1');
  assert.equal(volta.marcaDaAcao('salvar', 'anuncio-1'), true);
  assert.equal(volta.marcaDaAcao('salvar', 'anuncio-2'), false);
  assert.equal(volta.marcaDaAcao('conversar', 'anuncio-1'), false);
  volta.limparMarcaAcao();
  assert.equal(volta.marcaDaAcao('salvar', 'anuncio-1'), false);
});

test('a marca vence depois de 30 minutos', () => {
  const agora = Date.now();
  global.localStorage.setItem('mr-acao-volta', JSON.stringify({ acao: 'salvar', id: 'anuncio-1', em: agora - 31 * 60 * 1000 }));
  assert.equal(volta.marcaDaAcao('salvar', 'anuncio-1'), false);
});

test('sem armazenamento nada quebra e a ação não roda sozinha', () => {
  global.localStorage = { getItem() { throw new Error('bloqueado'); }, setItem() { throw new Error('bloqueado'); }, removeItem() { throw new Error('bloqueado'); } };
  assert.doesNotThrow(() => volta.guardarMarcaAcao('salvar', 'anuncio-1'));
  assert.equal(volta.marcaDaAcao('salvar', 'anuncio-1'), false);
  assert.doesNotThrow(() => volta.limparMarcaAcao());
});

test('tirar a ação da página só troca o endereço quando há ação', () => {
  const enderecos = [];
  global.window = { location: { pathname: '/anuncio/x', search: '?acao=denunciar', hash: '#denunciar' } };
  volta.tirarAcaoDaPagina((e) => enderecos.push(e));
  global.window.location.search = '?voltar=%2Fbusca';
  volta.tirarAcaoDaPagina((e) => enderecos.push(e));
  delete global.window;
  assert.deepEqual(enderecos, ['/anuncio/x#denunciar']);
});

test('o Entrar do cabeçalho volta à página aberta e nunca ao próprio login', () => {
  const v = carregar('src/lib/voltar-depois-de-entrar.ts');
  assert.equal(v.enderecoEntrar('/busca?q=mesa'), '/entrar?redirect_url=%2Fbusca%3Fq%3Dmesa');
  for (const caminho of ['/entrar', '/confirmar-celular?destino=%2F', '//outro.site', null]) assert.equal(v.enderecoEntrar(caminho), '/entrar');
});

test('rascunho do Radar não substitui a busca nova de quem chega por outro link', () => {
  const r = carregar('src/lib/rascunho-radar.ts');
  const rascunho = { titulo: 'bicicleta', origem: 'bicicleta|' };
  assert.equal(r.rascunhoServe(rascunho, 'geladeira|', false), false);
  assert.equal(r.rascunhoServe(rascunho, 'bicicleta|', false), true);
  assert.equal(r.rascunhoServe(rascunho, '', false), true);
  assert.equal(r.rascunhoServe(rascunho, 'geladeira|', true), true);
});
