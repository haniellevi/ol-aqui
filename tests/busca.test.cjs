const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const { lerEstadoBusca, manterFiltros, comParametros } = carregar('src/components/busca/parametros.ts');
const campos = [
  { chave: 'ano', rotulo: 'Ano', tipo: 'numero', filtro: true, min: 1900, max: 2100 },
  { chave: 'estado', rotulo: 'Estado', tipo: 'lista', filtro: true, opcoes: ['Novo', 'Usado'] },
  { chave: 'troca', rotulo: 'Aceita troca', tipo: 'sim_nao', filtro: true },
];
const carro = { id: 'carros', slug: 'carros', nome: 'Carros', campos, filhas: [] };
const pai = { id: 'veiculos', slug: 'veiculos', nome: 'Veículos', campos: [], filhas: [carro] };
const encontrada = { categoria: carro, pai, caminho: [pai, carro], filhas: [] };
const sp = { q: 'fiat', categoria: 'carros', cidade: 'Corrente', preco_min: '1.500,50', preco_max: '30.000', ordem: 'menor_preco', c_ano_min: '2015', c_ano_max: '2020', c_estado: ['Novo', 'Usado'], c_troca: 'nao', pagina: '2' };
const cards = { CardAnuncio: ({ anuncio }) => React.createElement('article', null, anuncio.titulo) };
function parametrosDoLink(tag) {
  return new URL(tag.match(/href="([^"]*)"/)[1].replaceAll('&amp;', '&'), 'https://teste.local').searchParams;
}

test('filtros combinados preservam moeda brasileira, zero, lista e booleano falso', () => {
  const e = lerEstadoBusca(sp, campos, true);
  assert.deepEqual(e.erros, {});
  assert.equal(e.precoMin, 150050); assert.equal(e.precoMax, 3000000);
  assert.equal(e.pagina, 2); assert.equal(e.quantos, 7);
  assert.deepEqual(e.filtros, { ano: { min: 2015, max: 2020 }, estado: ['Novo', 'Usado'], troca: false });
  assert.equal(lerEstadoBusca({ preco_min: '0' }).precoMin, 0);
  assert.equal(lerEstadoBusca({ q: [] }).q, '');
});
for (const preco of ['abc', '-1', '1e5', '0x10', '9007199254740992']) {
  test(`preço inválido ${preco} exige correção`, () => {
    const e = lerEstadoBusca({ preco_min: preco });
    assert.ok(e.erros.preco_min); assert.equal(e.precoMinTexto, preco); assert.equal(e.quantos, 1);
  });
}
test('faixas invertidas e números fora dos limites são recusados', () => {
  assert.ok(lerEstadoBusca({ preco_min: '200', preco_max: '100' }).erros.preco_max);
  for (const value of ['0x780', '2e3', 'abc', '1899', '2101']) assert.ok(lerEstadoBusca({ c_ano_min: value }, campos).erros.c_ano_min);
  assert.ok(lerEstadoBusca({ c_ano_min: '2020', c_ano_max: '2015' }, campos).erros.c_ano_max);
  const removido = lerEstadoBusca({ c_estado: ['Novo', 'Novo', 'inexistente'] }, campos);
  assert.deepEqual(removido.filtros.estado, ['Novo']);
  assert.deepEqual(removido.valores.c_estado, ['Novo', 'inexistente']);
  assert.match(removido.erros.c_estado, /indisponíveis no catálogo/);
});
test('trocar termo mantém filtros repetidos e remove página e parâmetros estranhos', () => {
  const manter = manterFiltros({ ...sp, debug: '1' });
  assert.equal(manter.pagina, undefined); assert.equal(manter.q, undefined); assert.equal(manter.debug, undefined);
  assert.deepEqual(manter.c_estado, ['Novo', 'Usado']);
  const { CampoBusca } = carregar('src/components/busca/campo-busca.tsx', { 'next/navigation': {} });
  const html = render(React.createElement(CampoBusca, { valor: 'outro carro', manter: sp, caminho: '/c/veiculos/carros' }));
  assert.match(html, /action="\/c\/veiculos\/carros"/);
  assert.equal((html.match(/name="c_estado"/g) ?? []).length, 2);
  for (const name of ['cidade', 'preco_min', 'preco_max', 'ordem', 'c_ano_min', 'c_ano_max', 'c_troca']) assert.ok(html.includes(`name="${name}"`));
  assert.equal((html.match(/name="q"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /name="pagina"/);
});
test('paginação preserva todos os filtros e alterações voltam à página inicial', () => {
  const proxima = new URL(comParametros('/busca', sp, { pagina: '3' }), 'https://teste.local');
  assert.equal(proxima.searchParams.get('pagina'), '3');
  assert.deepEqual(proxima.searchParams.getAll('c_estado'), ['Novo', 'Usado']);
  const semCidade = new URL(comParametros('/busca', sp, { cidade: null }), 'https://teste.local');
  assert.equal(semCidade.searchParams.get('cidade'), null); assert.equal(semCidade.searchParams.get('pagina'), null);
  assert.equal(semCidade.searchParams.get('preco_max'), '30.000');
});
test('filtros ativos podem ser removidos individualmente sem apagar os outros', () => {
  const { ResultadosBusca } = carregar('src/components/busca/resultados-busca.tsx', { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/headers': {}, '@/components/anuncio/card-anuncio': cards });
  const html = render(React.createElement(ResultadosBusca, { caminho: '/busca', sp, estado: lerEstadoBusca(sp, campos, true), campos, cidades: [], categorias: [pai], nomeCategoria: 'Carros', lugar: 'Corrente e região', anuncios: [{ id: 'a', titulo: 'Carro teste' }], total: 60, vazio: null }));
  const links = html.match(/<a\b[^>]*>/g);
  const cidade = parametrosDoLink(links.find(l => l.includes('aria-label="Remover filtro: Cidade: Corrente"')));
  assert.equal(cidade.get('cidade'), null); assert.equal(cidade.get('preco_min'), '1.500,50');
  assert.equal(cidade.get('pagina'), null); assert.deepEqual(cidade.getAll('c_estado'), ['Novo', 'Usado']);
  const categoria = parametrosDoLink(links.find(l => l.includes('aria-label="Remover filtro: Carros"')));
  assert.equal(categoria.get('categoria'), null); assert.equal(categoria.get('c_ano_min'), null);
  assert.equal(categoria.get('c_estado'), null); assert.equal(categoria.get('cidade'), 'Corrente');
  assert.equal(parametrosDoLink(links.find(l => l.includes('rel="next"'))).get('pagina'), '3');
  assert.equal(parametrosDoLink(links.find(l => l.includes('rel="prev"'))).get('pagina'), null);
  assert.match(html, /Página 2 de 3/);
});
test('busca ampliada empilha a foto, mantém a moeda com o valor e isola a rolagem dos filtros', () => {
  const { ResultadosBusca } = carregar('src/components/busca/resultados-busca.tsx', { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/headers': {} });
  const sp = { preco_min: '12000', preco_max: '75000' };
  const html = render(React.createElement(ResultadosBusca, {
    caminho: '/busca', sp, estado: lerEstadoBusca(sp), campos: [], cidades: [], categorias: [pai],
    lugar: 'Corrente e região', total: 1, vazio: null,
    anuncios: [{ id: '60000000-0000-4000-a000-000000000001', titulo: 'Carro de passeio', preco_centavos: 2997000, cidade: 'Corrente' }],
  }));
  assert.ok(html.includes('>R$\u00a012 mil a R$\u00a075 mil</span>'));
  assert.match(html, /<article [^>]*><a [^>]*@max-2xs\/comprador:flex-col[^>]*><div [^>]*@max-2xs\/comprador:w-full/);
  assert.match(html, /<dialog [^>]*id="filtros"[^>]*>.*relative overflow-y-auto overscroll-contain[^"]*">.*id="filtro-ordem".*<\/fieldset><\/div><div [^>]*>.*Ver anúncios/s);
});

test('lista e grade da categoria mantêm filtros, ordem e página ao alternar', () => {
  const { ResultadosBusca } = carregar('src/components/busca/resultados-busca.tsx', { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/headers': {}, '@/components/anuncio/card-anuncio': cards });
  const caminho = '/c/veiculos/carros';
  const parametros = { ...sp, categoria: undefined, visualizacao: 'grade' };
  const html = render(React.createElement(ResultadosBusca, {
    caminho, sp: parametros, estado: lerEstadoBusca(parametros, campos), campos, cidades: [],
    nomeCategoria: 'Carros', lugar: 'Corrente e região', anuncios: [{ id: 'a', titulo: 'Carro teste' }], total: 60, vazio: null,
  }));
  const links = html.match(/<a\b[^>]*>.*?<\/a>/g);
  const lista = links.find(link => link.includes(' Lista</a>'));
  const grade = links.find(link => link.includes(' Grade</a>'));
  assert.match(grade, /aria-current="true"/);
  assert.equal(parametrosDoLink(grade).get('visualizacao'), 'grade');
  assert.equal(parametrosDoLink(lista).get('visualizacao'), null);
  assert.equal(parametrosDoLink(lista).get('pagina'), '2');
  assert.equal(parametrosDoLink(lista).get('ordem'), sp.ordem);
  assert.deepEqual(parametrosDoLink(lista).getAll('c_estado'), ['Novo', 'Usado']);
  assert.match(html, /<aside[^>]*aria-labelledby="lateral-titulo-filtros"/);
  assert.match(html, /<dialog[^>]*id="filtros"/);
  assert.equal((html.match(/name="visualizacao" value="grade"/g) ?? []).length, 2);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
  assert.equal(ids.length, new Set(ids).size);
  assert.equal(lerEstadoBusca({ visualizacao: 'indevida' }, campos).visualizacao, undefined);
});

test('subcategoria mantém cidade, preço e ordem ao buscar ou trocar de tipo', () => {
  const { CabecalhoCategoria } = carregar('src/components/busca/cabecalho-categoria.tsx', { 'next/navigation': {} });
  const html = render(React.createElement(CabecalhoCategoria, { achada: encontrada, q: 'fiat', sp }));
  assert.match(html, /action="\/c\/veiculos\/carros"/);
  const tudo = (html.match(/<a\b[^>]*>/g) ?? []).find(l => /href="\/c\/veiculos\?/.test(l));
  const filtros = parametrosDoLink(tudo);
  assert.equal(filtros.get('cidade'), 'Corrente'); assert.equal(filtros.get('preco_max'), '30.000');
  assert.equal(filtros.get('q'), 'fiat'); assert.equal(filtros.get('c_estado'), null); assert.equal(filtros.get('pagina'), null);
});
test('filtros inválidos na URL não consultam o banco nem simulam ausência de anúncios', async () => {
  let chamadas = 0;
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/categorias': { listarCategorias: async () => [pai] },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', nome: 'Corrente' }), listarCidades: async () => [] },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => { chamadas++; throw Error('não deveria consultar'); } },
    '@/components/anuncio/card-anuncio': cards,
    '@/components/busca/vazio-busca': { VazioBusca: () => 'VAZIO' },
  });
  for (const parametros of [{ preco_min: 'abc' }, { preco_min: '500', preco_max: '200' }, { categoria: 'inexistente' }]) {
    const html = render(await Listagem({ caminho: '/busca', sp: parametros, categoria: null, categoriaPeloEndereco: false, topo: null }));
    assert.match(html, /Não foi possível aplicar os filtros/); assert.doesNotMatch(html, /Nenhum anúncio|VAZIO/);
  }
  assert.equal(chamadas, 0);
});
test('listagem envia combinação completa e paginação para a consulta real', async () => {
  const consultas = [];
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/categorias': { listarCategorias: async () => [pai] },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', nome: 'Corrente' }), listarCidades: async () => [] },
    '@/lib/dados/anuncios': { buscarAnuncios: async p => { consultas.push(p); return { anuncios: [{ id: 'a', titulo: 'Carro teste' }], total: 25 }; } },
    '@/components/busca/vazio-busca': { VazioBusca: () => null },
  });
  await Listagem({ caminho: '/busca', sp, categoria: encontrada, categoriaPeloEndereco: false, topo: null });
  assert.equal(consultas.length, 1);
  assert.deepEqual(consultas[0], { q: 'fiat', categoria: 'carros', cidade: 'Corrente', precoMin: 150050, precoMax: 3000000, filtros: { ano: { min: 2015, max: 2020 }, estado: ['Novo', 'Usado'], troca: false }, ordem: 'menor_preco', limite: 24, deslocamento: 24 });
});
test('listagem regional envia facetas e mantém selecionadas as opções com zero', async () => {
  const consultas = [];
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', slug: 'corrente-pi', nome: 'Corrente' }), listarCidades: async () => [] },
    '@/lib/dados/anuncios': { buscarAnuncios: async p => {
      consultas.push(p);
      return { anuncios: [{ id: 'a', titulo: 'Carro teste' }], total: 1, facetas: { estado: { opcoes: { Novo: 2 } }, ano: { min: 2015, max: 2020 } } };
    } },
    '@/components/anuncio/card-anuncio': cards,
    '@/components/busca/vazio-busca': { VazioBusca: () => null },
  });
  const html = render(await Listagem({
    caminho: '/c/veiculos/carros', sp: { c_estado: ['Novo', 'Usado'] }, categoria: encontrada, categoriaPeloEndereco: true, topo: null,
  }));
  assert.equal(consultas.length, 1);
  assert.equal(consultas[0].facetas, true);
  assert.equal(consultas[0].regiao, 'corrente-pi');
  assert.deepEqual(consultas[0].filtros, { estado: ['Novo', 'Usado'] });
  assert.match(html, /Novo \(2\)/);
  assert.match(html, /Usado \(0\)/);
  assert.match(html, /aria-label="Remover filtro: Estado: Novo, Usado"/);
  assert.match(html, /Disponível de 2015 a 2020/);
  assert.doesNotMatch(html, /id="filtro-troca"/);
});
test('painel separa catálogo e disponibilidade e mantém o filtro booleano falso', () => {
  const { FolhaFiltros } = carregar('src/components/busca/folha-filtros.tsx');
  const props = { caminho: '/c/veiculos/carros', estado: lerEstadoBusca({ c_troca: 'nao' }, campos), campos, cidades: [] };
  const html = render(React.createElement(FolhaFiltros, { ...props, facetas: { estado: { opcoes: { Novo: 1 } }, troca: { opcoes: { sim: 3 } } } }));
  assert.match(html, /Sim \(3\)/);
  assert.match(html, /Não \(0\)/);
  assert.match(html, /Novo \(1\)/);
  assert.doesNotMatch(html, /value="Usado"|id="filtro-ano"/);
  assert.match(render(React.createElement(FolhaFiltros, { ...props, facetas: null })), /value="Usado"/);
});
test('sugestões priorizam a categoria escolhida antes de ampliar para outras', async () => {
  const consultas = [];
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { '@supabase/supabase-js': {}, 'next/headers': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/categorias': { listarCategorias: async () => [pai] },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', nome: 'Corrente' }), listarCidades: async () => [] },
    '@/lib/dados/anuncios': { buscarAnuncios: async p => {
      consultas.push(p);
      return consultas.length === 1 ? { anuncios: [], total: 0 } : { anuncios: [{ id: 'a', titulo: 'Carro parecido' }], total: 1 };
    } },
    '@/components/busca/vazio-busca': { VazioBusca: () => null },
    'next/server': { after: f => depois.push(f) },
    '@/lib/dados/buscas': { registrarBusca: async (...args) => { buscas.push(args); } },
  });
  const depois = [], buscas = [];
  await Listagem({ caminho: '/busca', sp: { ...sp, pagina: '1' }, categoria: encontrada, categoriaPeloEndereco: false, topo: null });
  assert.equal(consultas.length, 2);
  assert.deepEqual(consultas[1], { q: 'fiat', categoria: 'carros', cidade: 'Corrente', limite: 10 });
  // A busca digitada é contada depois da resposta, com o total da consulta principal (0 = sem resultado).
  assert.equal(depois.length, 1); assert.equal(buscas.length, 0);
  await depois[0]();
  assert.deepEqual(buscas, [['fiat', 'r', 'carros', 0, false]]);
});


test('busca interpretada sem resultados leva o termo original e filtros ao Radar', async () => {
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { '@supabase/supabase-js': {}, 'next/headers': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/categorias': { listarCategorias: async () => [] },
    '@/lib/dados/regiao': { regiaoAtual: async () => null },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => ({ anuncios: [], total: 0 }) },
    '@/components/busca/vazio-busca': { VazioBusca: 'VazioBusca' },
    '@/lib/dados/buscas': {},
    'next/server': { after: () => {} },
  });
  const termoDigitado = 'geladeira inox até 500';
  const tela = await Listagem({
    caminho: '/busca', sp: { q: 'inox', ia: termoDigitado, preco_max: '500' },
    categoria: null, categoriaPeloEndereco: false, topo: null, termoDigitado,
  });
  const vazio = tela.props.children.find((filho) => filho?.props?.vazio).props.vazio.props;
  assert.equal(vazio.termo, termoDigitado);
  assert.equal(vazio.filtros.precoMax, '500');
  const voltar = new URL(vazio.limparHref, 'https://teste.local');
  // Limpar deixa no campo só o que sobrou: sem preço e estado (que já viraram filtro)
  assert.equal(voltar.searchParams.get('q'), 'inox');
  assert.equal(voltar.searchParams.get('sem_ia'), '1');
});

test('Limpar usa as palavras que sobraram da frase, sem preço nem estado', async () => {
  const { lerEstadoBusca, limparFiltros } = carregar('src/components/busca/parametros.ts');
  const ia = 'moto até 10 mil';
  const estado = lerEstadoBusca({ q: 'moto', ia, limpo: 'moto', preco_max: '10000' });
  const voltar = new URL(limparFiltros('/busca', estado, ia, false), 'https://teste.local');
  assert.equal(voltar.searchParams.get('q'), 'moto');
  assert.equal(voltar.searchParams.get('sem_ia'), '1');
  assert.equal(voltar.searchParams.get('preco_max'), null);
});

test('busca inicia os resultados sem aguardar cidades nem categorias', async () => {
  const cidades = Promise.withResolvers();
  const categorias = Promise.withResolvers();
  let consultou = false;
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {}, '@clerk/nextjs/server': {},
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', nome: 'Corrente' }), listarCidades: () => cidades.promise },
    '@/lib/dados/categorias': { listarCategorias: () => categorias.promise },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => {
      consultou = true;
      return { anuncios: [{ id: 'a' }], total: 1 };
    } },
  });
  const tela = Listagem({ caminho: '/busca', sp: {}, categoria: null, categoriaPeloEndereco: false, topo: null });
  await new Promise(setImmediate);
  const emParalelo = consultou;
  cidades.resolve([]);
  categorias.resolve([]);
  await tela;
  assert.ok(emParalelo);
});

test('Limpar no painel deixa as palavras que sobraram, sem pedir a interpretação outra vez', () => {
  const { FolhaFiltros } = carregar('src/components/busca/folha-filtros.tsx');
  const ia = 'geladeira inox até 500';
  const estado = lerEstadoBusca({ q: 'inox', ia, preco_max: '500', cidade: 'Corrente', visualizacao: 'grade', pagina: '3' });
  const html = render(React.createElement(FolhaFiltros, { caminho: '/busca', estado, campos: [], cidades: [], ia }));
  const limpar = (html.match(/<a\b[^>]*>Limpar<\/a>/g) ?? [])[0];
  assert.deepEqual(Object.fromEntries(parametrosDoLink(limpar)), { q: 'inox', visualizacao: 'grade', sem_ia: '1' });
});

test('busca vazia mantém filtros, Radar e Lia, mas só oferece lista e grade se houver anúncios', () => {
  const { VazioBusca } = carregar('src/components/busca/vazio-busca.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/navigation': {},
    '@/components/aki/botao-abrir-aki': { BotaoAbrirAki: ({ children }) => React.createElement('button', null, children) },
  });
  const vazio = React.createElement(VazioBusca, { termo: 'moto', limparHref: '/busca?q=moto' });
  const { ResultadosBusca } = carregar('src/components/busca/resultados-busca.tsx', { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/headers': {} });
  const props = { caminho: '/busca', sp: {}, estado: lerEstadoBusca({}), campos: [], cidades: [], lugar: 'Corrente e região', anuncios: [], total: 0, vazio };
  const html = render(React.createElement(ResultadosBusca, props));
  assert.match(html, /href="#filtros"/);
  assert.match(html, /Pedir no Radar/);
  assert.match(html, /Fale com a Lia/);
  assert.match(html, /Tirar filtros/);
  assert.doesNotMatch(html, /Visualização dos resultados|href="#filtro-ordem"/);
  assert.match(render(React.createElement(ResultadosBusca, { ...props, temParecidos: true })), /Visualização dos resultados/);
});

test('sem região cadastrada não repete a mesma busca nacional', async () => {
  let consultas = 0;
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/regiao': { regiaoAtual: async () => null },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => { consultas++; return { anuncios: [], total: 0 }; } },
    '@/components/busca/vazio-busca': { VazioBusca: () => null },
  });
  await Listagem({ caminho: '/c/veiculos/carros', sp: {}, categoria: encontrada, categoriaPeloEndereco: true, topo: null });
  assert.equal(consultas, 1);
});

test('cidade do cabeçalho limita a categoria, a busca sem resultado e todas as alternativas', async () => {
  const consultas = [];
  const { Listagem } = carregar('src/components/busca/listagem.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/categorias': { listarCategorias: async () => [pai] },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', slug: 'corrente-pi', nome: 'Sul', cidade: 'Bom Jesus' }) },
    '@/lib/dados/anuncios': { buscarAnuncios: async p => {
      consultas.push(p);
      return { anuncios: [], total: 0 };
    } },
    '@/components/busca/vazio-busca': { VazioBusca: ({ lugar }) => lugar },
    'next/server': { after: () => {} },
  });
  for (const caminho of ['/busca', '/c/veiculos/carros']) {
    const html = render(await Listagem({ caminho, sp: { q: 'fiat', preco_min: '100' }, categoria: encontrada, categoriaPeloEndereco: caminho !== '/busca', topo: null }));
    assert.match(html, /Bom Jesus/);
    assert.doesNotMatch(html, /name="cidade"|outras regiões/);
  }
  assert.equal(consultas.length, 6);
  for (const c of consultas) {
    assert.equal(c.cidade, 'Bom Jesus');
    assert.notEqual(c.regiao, null);
  }
});
