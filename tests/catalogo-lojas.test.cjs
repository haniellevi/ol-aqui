const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const regiao = { id: 'regiao', cidade: 'Corrente', cidadeSede: 'Corrente', nome: 'Extremo Sul' };

test('catálogo: busca por nome vai ao banco antes da paginação e preserva chamada antiga sem busca', async () => {
  const chamadas = [];
  const { lojasCatalogo } = carregar('src/lib/dados/catalogo.ts', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: async (nome, args) => {
      chamadas.push({ nome, args });
      return { data: [], error: null };
    } }) },
  });
  await lojasCatalogo(regiao, 'moveis', 24, 24, false, 'Árvore');
  assert.equal(chamadas[0].nome, 'catalogo_lojas_busca');
  assert.equal(chamadas[0].args.p_busca, 'Árvore');
  assert.equal(chamadas[0].args.p_offset, 24);
  assert.equal(chamadas[0].args.p_nicho, 'moveis');
  await lojasCatalogo(regiao, null, 24);
  assert.equal(chamadas[1].nome, 'catalogo_lojas');
  assert.equal(Object.hasOwn(chamadas[1].args, 'p_busca'), false);
});

async function pagina(params, lojas = [], opcoes = {}) {
  const consultas = [];
  const ler = (dado) => {
    if (dado instanceof Error) throw dado;
    return dado;
  };
  const { default: Catalogo } = carregar('src/app/(publico)/lojas/page.tsx', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/dados/regiao': { regiaoAtual: async () => ler('local' in opcoes ? opcoes.local : regiao) },
    '@/lib/dados/categorias': { listarCategorias: async () => ler(opcoes.menu ?? [{ id:'moveis',slug:'moveis',nome:'Móveis',filhas:[] }]) },
    '@/lib/dados/catalogo': {
      lojasComOferta: async (...args) => { consultas.push(['lojas', args]); return ler(lojas); },
      anunciosCatalogo: async (...args) => { consultas.push(['produtos', args]); return ler(opcoes.produtos ?? []); },
    },
    '@/components/anuncio/grade-anuncios': { GradeAnuncios: ({ voltarHref }) => React.createElement('div',{'data-voltar':voltarHref},'Produtos da região') },
  });
  return { html:render(await Catalogo({ searchParams:Promise.resolve(params) })), consultas };
}
test('catálogo: campo acessível mantém busca e categoria na paginação', async () => {
  const { html, consultas } = await pagina({ q:'  regional   árvore  ', nicho:'moveis',lojas:'2' }, [{id:'loja',slug:'arvore',nome:'Regional Árvore',cidade:'Corrente',logo_url:null,total:70}]);
  assert.match(html, /for="busca-loja"/);
  assert.match(html, /name="q"[^>]*value="regional árvore"/);
  assert.equal(consultas[0][1][5], 'regional árvore');
  assert.equal(consultas[0][1][3], 24);
  assert.match(html, /q=regional\+%C3%A1rvore/);
  assert.match(html, /nicho=moveis/);
  assert.match(html, /Limpar busca/);
  assert.doesNotMatch(html, /Produtos da região/);
});
test('catálogo: busca vazia e parâmetro repetido mantêm catálogo normal de lojas e produtos', async () => {
  for (const q of ['', ['uma','outra']]) {
    const { html, consultas } = await pagina({ q });
    assert.equal(consultas.length, 2);
    assert.match(html, /Produtos da região/);
  }
});
test('catálogo: resultado vazio mostra o termo escapado e permite limpar a busca', async () => {
  const { html } = await pagina({ q:'<loja>' });
  assert.match(html, /Nenhuma loja encontrada/);
  assert.match(html, /&lt;loja&gt;/);
  assert.match(html, /Limpar busca/);
});

test('catálogo: oferta ativa e vazio têm indicação honesta com rota direta',async()=>{
 const {html}=await pagina({},[{id:'a',slug:'cheia',nome:'Cheia',cidade:'Corrente',produtos_ativos:8,total:2},{id:'b',slug:'vazia',nome:'Vazia',cidade:'Corrente',produtos_ativos:0,total:2}]);
 assert.match(html,/8 produtos ativos/);assert.match(html,/Ainda sem produtos ativos/);assert.match(html,/href="\/loja\/vazia"/);
});

test('catálogo usa uma única busca de lojas com categoria e limite iguais aos do servidor', async () => {
  const { html } = await pagina({ q: 'a'.repeat(90), nicho: 'moveis' }, [
    { id: '1', slug: 'ateliê', nome: 'Ateliê', cidade: 'Corrente', produtos_ativos: 1, total: 1 },
  ]);
  assert.equal((html.match(/role="search"/g) || []).length, 1);
  assert.match(html, /<form[^>]*action="\/lojas"[^>]*method="get"[^>]*>[\s\S]*<select[^>]*name="nicho"[^>]*>[\s\S]*<option[^>]*value="moveis"[^>]*selected/);
  assert.match(html, /<input[^>]*maxLength="80"[^>]*value="a{80}"/i);
  assert.match(html, /href="\/lojas\?nicho=moveis"/);
  assert.match(html, />1 loja</);
  assert.doesNotMatch(html, /href="#produtos"/);
});

const flores = { id:'flores', nome:'Flores', slug:'flores', cidade:'Corrente', total:70, produtos_ativos:4, verificada:true };

test('catálogo: filtros independentes também quando o resultado é vazio', async () => {
  for (const lojas of [[], [flores]]) {
    const { html } = await pagina({ q:'Azul & Sol', nicho:'moveis' }, lojas);
    assert.match(html, /href="\/lojas\?nicho=moveis"/);
    assert.match(html, /href="\/lojas\?q=Azul\+%26\+Sol"/);
    assert.match(html, /Limpar categoria/);
    assert.match(html, /Limpar busca/);
  }
});

test('catálogo: terceiro nível, páginas independentes e volta ao trecho dos produtos', async () => {
  const tipo = {id:'mesa',slug:'mesa',nome:'Mesa',filhas:[]};
  const sub = {id:'sala',slug:'sala',nome:'Sala',filhas:[tipo]};
  const menu = [{id:'moveis',slug:'moveis',nome:'Móveis',filhas:[sub]}];
  const { html, consultas } = await pagina({nicho:'mesa',lojas:'2',produtos:'3'}, [flores], {menu,produtos:[{total:100}]});
  assert.equal(consultas[0][1][1], 'mesa');
  assert.equal(consultas[1][1][3], 'mesa');
  assert.equal(consultas[1][1][4], 48);
  assert.match(html, /value="mesa" selected="">Sala › Mesa/);
  assert.match(html, /Loja verificada/);
  assert.match(html, /href="#produtos"/);
  assert.match(html, /href="#lojas"/);
  assert.match(html, /href="\/lojas\?nicho=mesa&amp;lojas=3&amp;produtos=3#lojas"/);
  assert.match(html, /href="\/lojas\?nicho=mesa&amp;lojas=2&amp;produtos=4#produtos"/);
  assert.match(html, /data-voltar="\/lojas\?nicho=mesa&amp;lojas=2&amp;produtos=3#produtos"/);
});

test('catálogo: falhas parciais preservam dados e repetem o GET sem âncora com os filtros', async () => {
  const falha = new Error('falha interna');
  const filtros = {nicho:'moveis',lojas:'2',produtos:'3'};
  const a = await pagina(filtros, falha, {produtos:[{total:60}]});
  assert.match(a.html, /Não foi possível carregar as lojas/);
  assert.match(a.html, /Produtos da região/);
  const b = await pagina(filtros, [flores], {produtos:falha});
  assert.match(b.html, /Não foi possível carregar os produtos/);
  assert.match(b.html, /href="\/loja\/flores"/);
  for (const {html} of [a,b]) {
    assert.doesNotMatch(html, /falha interna|Nenhuma loja/);
    assert.match(html, /<form action="\/lojas" method="get"><input type="hidden" name="nicho" value="moveis"\/><input type="hidden" name="lojas" value="2"\/><input type="hidden" name="produtos" value="3"\/>/);
  }
});

test('catálogo: falha no menu preserva a lista geral sem ampliar uma seleção específica', async () => {
  const menu = new Error('falha interna');
  const livre = await pagina({}, [flores], {menu});
  assert.match(livre.html, /Não foi possível carregar as categorias/);
  assert.match(livre.html, /href="\/loja\/flores"/);
  const filtrada = await pagina({nicho:'moveis'}, [flores], {menu});
  assert.deepEqual(filtrada.consultas, []);
  assert.match(filtrada.html, /name="nicho" value="moveis"/);
  assert.doesNotMatch(filtrada.html, /Nenhuma loja/);
});

test('catálogo: falta de região oferece a escolha e falha de leitura oferece nova tentativa', async () => {
  const sem = await pagina({q:'casa'}, [], {local:null});
  assert.deepEqual(sem.consultas, []);
  assert.match(sem.html, /href="\/cidades\?voltar=%2Flojas%3Fq%3Dcasa/);
  const erro = await pagina({}, [], {local:new Error('região indisponível')});
  assert.deepEqual(erro.consultas, []);
  assert.match(erro.html, /Tentar novamente/);
  assert.doesNotMatch(erro.html, /Nenhuma loja/);
});
