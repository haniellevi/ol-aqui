const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PassThrough } = require('node:stream');
const { carregar } = require('./carregar.cjs');
const { centavosDoTexto } = carregar('src/lib/formato.ts');
const React = require('react');
const { renderToPipeableStream, renderToStaticMarkup } = require('react-dom/server');
const CATEGORIAS = [
  { id: 'c1', slug: 'veiculos', nome: 'Veículos', icone: 'car', filhas: [] },
  { id: 'c2', slug: 'pet', nome: 'Pet', icone: 'paw-print', filhas: [{ id: 'c21', slug: 'racao', nome: 'Ração', icone: 'bone', filhas: [] }] },
];
function inicio({ regiao = { id: 'r', cidadeSede: 'Corrente', nome: 'Extremo Sul' }, anuncios = [], total = anuncios.length, destaques = [], blocos, lojas = [], categoriasLojas = new Map(), erro = false, categorias = CATEGORIAS } = {}) {
  return carregar('src/app/(publico)/page.tsx', {
    './inicio.module.css': { default: { fundo: 'inicio-fundo', categoria: 'inicio-categoria', vazio: 'inicio-vazio' } },
    // Parte 1d: a página passa a ação do resumo ao painel; o painel em si é testado em painel-anuncio.test.cjs.
    './actions': { resumoDoAnuncio: async () => ({ ok: false, motivo: 'erro' }) },
    '@/components/anuncio/painel-anuncio': { PainelAnuncio: ({ className }) => React.createElement('span', { 'data-painel-anuncio': '', className }) },
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/favoritos': { favoritosEntre: async () => new Set() },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => ({ anuncios: [] }) },
    '@/components/assistente/entrada': { EntradaAssistente: ({ destacarContinuar }) => React.createElement('section', { 'aria-label': 'Assistente de primeiros passos', 'data-destacar-continuar': String(destacarContinuar) }) },
    '@/components/anuncio/salvar-ao-voltar': { SalvarAoVoltar: () => null },
    '@/components/anuncio/vistos-recentemente': { VistosRecentemente: () => null },
    '@/components/busca/campo-busca': { CampoBusca: ({ id, placeholder }) => React.createElement('form', { role: 'search', action: '/busca', method: 'get' }, React.createElement('input', { id, type: 'search', name: 'q', placeholder })) },
    '@/components/vitrine/avatar-vitrine': { AvatarVitrine: ({ nome }) => React.createElement('span', null, nome[0]) },
    '@/lib/dados/regiao': { regiaoAtual: async () => regiao },
    '@/lib/dados/categorias': { listarCategorias: async () => categorias, totaisCategorias: async () => null },
    '@/lib/dados/catalogo': {
      lojasCatalogo: async () => lojas,
      categoriasDasLojas: async () => categoriasLojas,
      anunciosCatalogo: async (r, modo, limite) => {
        assert.equal(r, regiao);
        if (modo === 'patrocinados') return destaques;
        assert.equal(modo, 'feed');
        assert.equal(limite, 24);
        if (erro) throw new Error('Não foi possível consultar os anúncios.');
        return anuncios.map(a => ({ ...a, total }));
      },
    },
    '@/lib/dados/paginas': { blocosHome: async () => blocos ?? ['lojas_regiao', 'destaques', 'radar', 'recentes'].map(chave => ({ chave, ativo: true, titulo: null, texto: null, botao: null })) },
    '@/components/anuncio/card-anuncio': { CardAnuncio: ({ anuncio }) => React.createElement('article', null, anuncio.titulo) },
    '@/components/destaques/lojas-em-destaque': { LojasEmDestaque: () => null },
  });
}
async function htmlInicio(opcoes, params = {}) {
  const pagina = await inicio(opcoes).default({ searchParams: Promise.resolve(params) });
  const destino = new PassThrough();
  const { pipe } = renderToPipeableStream(pagina, { onAllReady: () => pipe(destino), onError: (e) => destino.destroy(e) });
  return Buffer.concat(await destino.toArray()).toString();
}
const LOJAS = [
  { id: 'l1', slug: 'multi', nome: 'Multi', cidade: 'Corrente', logo_url: null, verificada: true },
  { id: 'l2', slug: 'rvs', nome: 'RVS TECNOLOGIA E COMUNICAÇÃO DO EXTREMO SUL', cidade: 'Corrente', logo_url: null, verificada: false },
];
test('início abre com a pergunta: um h1 só, frase de apoio e a busca logo abaixo', async () => {
  const html = await htmlInicio();
  assert.equal((html.match(/<h1/g) ?? []).length, 1);
  assert.match(html, /<h1[^>]*text-vitrine[^>]*>O que você procura\?<\/h1>/);
  assert.match(html, /Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região\./);
  assert.match(html, /placeholder="Ex\.: geladeira, sofá, trator"/);
  assert.ok(html.indexOf('<h1') < html.indexOf('action="/busca"'));
  assert.ok(html.indexOf('action="/busca"') < html.indexOf('<nav aria-label="Categorias"'));
  assert.ok(html.indexOf('<nav aria-label="Categorias"') < html.indexOf('id="titulo-inicio"'));
});
test('início apresenta região, busca GET acessível e destinos das categorias', async () => {
  const html = await htmlInicio();
  assert.match(html, /<h2 id="titulo-inicio"[^>]*>Anúncios em (<!-- -->)?Corrente e região<\/h2>/);
  assert.match(html, /<form[^>]*role="search"[^>]*action="\/busca"/);
  assert.equal((html.match(/<nav aria-label="Categorias"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /aria-label="Categorias de anúncios"/);
  for (const href of ['/c/veiculos', '/c/pet']) assert.ok(html.includes(`href="${href}"`));
  assert.match(html, />Todas</);
});
test('início sem categorias não mostra a fileira e mantém pergunta e busca', async () => {
  const html = await htmlInicio({ categorias: [] });
  assert.doesNotMatch(html, /<nav aria-label="Categorias"/);
  assert.match(html, /<h1[^>]*>O que você procura\?<\/h1>/);
  assert.match(html, /<form[^>]*role="search"[^>]*action="\/busca"/);
});
test('início mantém os destaques regionais no feed, com tipo de loja e um só "Ver todas"', async () => {
  const html = await htmlInicio({ lojas: LOJAS, categoriasLojas: new Map([['l1', ['c21', 'c21']], ['l2', ['c1']]]), anuncios: [{ id: 'a1', titulo: 'Mesa' }] });
  assert.match(html, /id="titulo-lojas"[^>]*>DESTAQUES DA REGIÃO<\/h2><a\b[^>]*href="\/lojas"[^>]*>(<span[^>]*>)?Ver todas<\//);
  assert.equal((html.match(/href="\/lojas"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /busca-loja|Buscar loja/);
  assert.match(html, /role="group" aria-label="Tipo de loja"/);
  for (const nome of ['>Todos os tipos<', '>Pet<', '>Veículos<']) assert.ok(html.includes(nome), nome);
  for (const slug of ['multi', 'rvs']) assert.ok(html.includes(`href="/loja/${slug}"`));
  assert.match(html, />Loja verificada</);
  assert.match(html, /id="lojas-da-regiao"/);
  assert.match(html, /\[overflow-wrap:anywhere\][^>]*>Rvs Tecnologia e Comunicação do Extremo Sul<\/span>/);
  const lojasEm = html.indexOf('titulo-lojas');
  assert.ok(lojasEm > html.indexOf('titulo-recentes'));
  assert.match(html, /lg:col-start-2 lg:row-start-1/);
  assert.match(html, /grid-rows-\[minmax\(0,1fr\)_auto\]/);
  assert.doesNotMatch(html, /Ver todas as lojas/);
});
test('início esconde o filtro de tipo quando as lojas não têm tipos diferentes', async () => {
  const html = await htmlInicio({ lojas: LOJAS });
  assert.doesNotMatch(html, /aria-label="Tipo de loja"/);
  assert.doesNotMatch(html, /busca-loja/);
  const vazio = await htmlInicio({ lojas: [] });
  assert.match(vazio, /id="titulo-lojas"/);
  assert.doesNotMatch(vazio, /busca-loja/);
  assert.equal((vazio.match(/href="\/lojas"/g) ?? []).length, 1);
});
test('início com o bloco de lojas desligado mantém um acesso ao catálogo', async () => {
  const html = await htmlInicio({ regiao: { id: 'r', cidade: 'Bom Jesus', cidadeSede: 'Corrente', nome: 'Extremo Sul' }, blocos: [{ chave: 'recentes', ativo: true }, { chave: 'lojas_regiao', ativo: false }], lojas: LOJAS });
  assert.match(html, /<h2 id="titulo-inicio"[^>]*>Anúncios em (<!-- -->)?Bom Jesus e região<\/h2>/);
  assert.equal((html.match(/href="\/lojas"/g) ?? []).length, 1);
  assert.match(html, /Ver todas as lojas/);
  assert.doesNotMatch(html, /id="titulo-lojas"|href="\/loja\/multi"/);
});
test('início mantém Criar anúncio na barra e guarda a explicação do Radar em um painel fechado', async () => {
  for (const anuncios of [[], [{ id: 'a1', titulo: 'Mesa da região' }]]) {
    const html = await htmlInicio({ anuncios });
    assert.match(html, /<section aria-label="Radar"/);
    assert.equal((html.match(/href="\/radar\/pedir"/g) ?? []).length, 1);
    assert.match(html, /Procurando algo\?/);
    assert.match(html, /<details class="group"><summary aria-label="Como funciona o Radar"/);
    assert.match(html, /href="\/radar\?como-funciona=1"/);
    assert.match(html, /podem responder com ofertas/);
    assert.match(html, />Criar anúncio</);
    assert.doesNotMatch(html, /titulo-vender|>Anunciar<|>Exemplo<|Anunciar grátis|Tem algo parado em casa/);
    assert.ok(html.indexOf('action="/busca"') < html.indexOf('href="/anunciar"'));
    // "Criar anúncio" fica na mesma linha do título: é o irmão seguinte do bloco que tem o h2 (e a contagem).
    assert.match(html, /<h2 id="titulo-inicio"[^>]*>.*?<\/h2>(<p[^>]*>.*?<\/p>)?<\/div><a[^>]*href="\/anunciar"/);
    // Um laranja por tela: no celular é este botão; do tablet para cima ele é secundário (o laranja é o atalho do cabeçalho).
    const criar = (html.match(/<a\b[^>]*>(?=(?:(?!<\/a>).)*Criar anúncio)/g) ?? []).filter(a => a.includes('href="/anunciar"'));
    assert.equal(criar.length, 2);
    assert.match(criar[0], /bg-laranja/);
    assert.match(criar[0], /md:hidden/);
    assert.doesNotMatch(criar[1], /bg-laranja/);
    assert.match(criar[1], /border-beringela/);
    assert.match(criar[1], /(^|[\s"])hidden[\s"]/);
    assert.match(criar[1], /md:inline-flex/);
    // O "Continuar" do assistente não disputa o laranja no Início.
    assert.match(html, /<section aria-label="Assistente de primeiros passos" data-destacar-continuar="false"/);
    assert.ok(html.indexOf('href="/anunciar"') < html.indexOf('titulo-lojas'));
    assert.ok(html.indexOf('href="/anunciar"') < html.indexOf('aria-label="Filtros rápidos"'));
    assert.ok(html.indexOf('aria-label="Filtros rápidos"') < html.indexOf('titulo-recentes'));
  }
});
test('início vazio mostra a grade vazia com saída para anunciar', async () => {
  const html = await htmlInicio();
  assert.match(html, /Seu anúncio pode ser o primeiro/);
  assert.match(html, /id="titulo-recentes"/);
  assert.doesNotMatch(html, /<article/);
});
test('início filtrado sem resultado oferece o Radar sem um segundo laranja', async () => {
  const html = await htmlInicio({}, { ate: '100' });
  assert.match(html, /Nada com esses filtros/);
  const pedir = html.match(/<a\b[^>]*>(?=(?:(?!<\/a>).)*Pedir no Radar)/g) ?? [];
  // Um no bloco do Radar e outro na tela vazia; o laranja da página continua sendo só o "Criar anúncio" do celular.
  assert.equal(pedir.length, 2);
  for (const a of pedir) assert.doesNotMatch(a, /bg-laranja/);
  assert.equal((html.match(/<a\b[^>]*bg-laranja/g) ?? []).length, 1);
});
test('início com anúncios mantém destaques e paginação sem mostrar estado vazio', async () => {
  const anuncios = [{ id: 'a1', titulo: 'Mesa da região' }, { id: 'a2', titulo: 'Bicicleta da região' }];
  for (const total of [8, 25]) {
    const html = await htmlInicio({ anuncios, total, destaques: [{ id: 'd1', titulo: 'Destaque da região' }] });
    for (const titulo of ['Destaque da região', 'Mesa da região', 'Bicicleta da região']) assert.ok(html.includes(titulo));
    assert.equal((html.match(/<article/g) ?? []).length, 3);
    assert.equal(html.includes('/?pagina=2#anuncios'), total > 24);
    assert.doesNotMatch(html, /Seu anúncio pode ser o primeiro/);
  }
});
test('início no computador: recentes e destaques são escolhíveis, a grade abre espaço e o painel começa fechado', async () => {
  const html = await htmlInicio({ anuncios: [{ id: 'a1', titulo: 'Mesa da região' }, { id: 'a2', titulo: 'Bicicleta da região' }], destaques: [{ id: 'd1', titulo: 'Destaque da região' }] });
  assert.equal((html.match(/data-escolhivel/g) ?? []).length, 3);
  assert.equal((html.match(/<main/g) ?? []).length, 1);
  const principal = html.match(/<main[^>]*class="([^"]*)"/)[1].split(' ');
  for (const c of ['group/escolha', 'lg:grid-cols-[14rem_minmax(0,1fr)]', 'lg:data-[painel=aberto]:grid-cols-[14rem_minmax(0,1fr)_22rem]']) assert.ok(principal.includes(c), c);
  assert.doesNotMatch(html, /<main[^>]*data-painel/); // fechado até alguém clicar num card
  // Com o painel aberto, a grade de recentes fica com 2 colunas (1024 px) ou 3 (1280 px ou mais).
  const recentes = html.match(/<ul class="([^"]*)"[^>]*>(?=(?:(?!<\/ul>).)*Mesa da região)/)[1].split(' ');
  for (const c of ['xl:grid-cols-4', 'lg:group-data-[painel=aberto]/escolha:grid-cols-2', 'xl:group-data-[painel=aberto]/escolha:grid-cols-3']) assert.ok(recentes.includes(c), c);
  // O painel entra na terceira coluna, por último na ordem da página.
  const painel = html.match(/<span data-painel-anuncio="" class="([^"]*)"/)[1].split(' ');
  for (const c of ['lg:col-start-3', 'lg:row-start-1', 'lg:row-span-3']) assert.ok(painel.includes(c), c);
  assert.ok(html.indexOf('data-painel-anuncio') > html.lastIndexOf('data-escolhivel'));
});
test('início: a lista muda de chave com filtro e página, para o painel fechar', async () => {
  const chaves = [];
  const pagina = (params) => carregar('src/app/(publico)/page.tsx', {
    './inicio.module.css': { default: {} }, './actions': { resumoDoAnuncio: async () => null },
    '@/components/anuncio/painel-anuncio': { PainelAnuncio: () => null },
    '@/components/anuncio/escolha-anuncio': { EscolhaAnuncio: ({ chave, carregar: acao }) => { chaves.push([chave, typeof acao]); return null; }, CardEscolhivel: () => null },
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/dados/favoritos': { favoritosEntre: async () => new Set() },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => ({ anuncios: [] }) },
    '@/components/assistente/entrada': { EntradaAssistente: () => null },
    '@/components/anuncio/salvar-ao-voltar': { SalvarAoVoltar: () => null },
    '@/components/anuncio/vistos-recentemente': { VistosRecentemente: () => null },
    '@/components/busca/campo-busca': { CampoBusca: () => null },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r', cidadeSede: 'Corrente', nome: 'Extremo Sul' }) },
    '@/lib/dados/categorias': { listarCategorias: async () => CATEGORIAS, totaisCategorias: async () => null },
    '@/lib/dados/catalogo': { lojasCatalogo: async () => [], categoriasDasLojas: async () => new Map(), anunciosCatalogo: async () => [] },
    '@/lib/dados/paginas': { blocosHome: async () => [{ chave: 'recentes', ativo: true, titulo: null, texto: null, botao: null }] },
    '@/components/destaques/lojas-em-destaque': { LojasEmDestaque: () => null },
  }).default({ searchParams: Promise.resolve(params) });
  for (const params of [{}, { ate: '100' }, { ate: '100', pagina: '2' }, { pagina: '2' }]) renderToStaticMarkup(await pagina(params));
  assert.equal(new Set(chaves.map(([chave]) => chave)).size, 4);
  for (const [, tipo] of chaves) assert.equal(tipo, 'function');
});
test('início respeita textos, ordem e visibilidade definidos no painel', async () => {
  const blocos = [
    { chave: 'lojas_regiao', ativo: true, titulo: 'Comércio de {lugar}' },
    { chave: 'recentes', ativo: true, titulo: 'Novidades de {lugar}', texto: 'Anuncie em {lugar}.' },
    { chave: 'radar', ativo: true, titulo: 'Pedido em {lugar}?', texto: 'Texto da equipe', botao: 'Criar <pedido>' },
  ];
  const html = await htmlInicio({ blocos });
  assert.match(html, /id="titulo-lojas"[^>]*>Comércio de Corrente e região</);
  assert.match(html, /Novidades de Corrente e região/);
  assert.match(html, /Anuncie em Corrente e região\./);
  assert.match(html, /Pedido em Corrente e região\?/);
  assert.match(html, /Criar &lt;pedido&gt;/);
  assert.ok(html.indexOf('href="/anunciar"') < html.indexOf('href="/radar/pedir"'));
  const oculto = await htmlInicio({ blocos: blocos.map(b => ({ ...b, ativo: b.chave !== 'radar' })) });
  assert.doesNotMatch(oculto, /href="\/radar\/pedir"|Pedido em/);
  assert.match(oculto, />Criar anúncio</);
});
test('início sem região mantém busca e não inventa localização', async () => {
  const pagina = inicio({ regiao: null });
  const html = renderToStaticMarkup(await pagina.default({ searchParams: Promise.resolve({}) }));
  assert.match(html, /Anúncios em sua região/);
  assert.match(html, /action="\/busca"/);
  assert.equal((html.match(/href="\/lojas"/g) ?? []).length, 1);
  const metadata = await pagina.generateMetadata();
  assert.equal(metadata.alternates.canonical, '/');
  assert.equal(metadata.title.absolute, 'Mercado da Região · Compre e venda em sua região');
});
test('falha ao consultar anúncios não vira página inicial falsamente vazia', async () => {
  await assert.rejects(inicio({ erro: true }).default({ searchParams: Promise.resolve({}) }), /Não foi possível consultar os anúncios/);
});
test('tipo de loja sobe até a categoria de cima e ordena pelos que têm mais lojas', () => {
  const { tiposDasLojas } = carregar('src/lib/tipos-de-loja.ts');
  const { porLoja, tipos } = tiposDasLojas(
    [{ id: 'l1' }, { id: 'l2' }, { id: 'l3' }],
    new Map([['l1', ['c21', 'c1', 'c21']], ['l2', ['c21', 'sumiu']], ['l3', []]]),
    CATEGORIAS,
  );
  assert.deepEqual(porLoja.get('l1'), ['pet', 'veiculos']);
  assert.deepEqual(porLoja.get('l2'), ['pet']);
  assert.deepEqual(porLoja.get('l3'), []);
  assert.deepEqual(tipos.map(t => t.slug), ['pet', 'veiculos']);
});
for (const [texto, esperado] of [['1.500,50',150050],['1500.50',150050],['1.500',150000],['49,90',4990],['0',0],['R$ 12,90',1290],['',null],['abc',null],['1e5',null],['-1',null],['0x10',null],['12,345',null]]) {
  test(`preço ${JSON.stringify(texto)}`, () => assert.equal(centavosDoTexto(texto), esperado));
}
test('busca mantém texto, cidade, categoria e orçamento no pedido', () => {
  const { linkPedirRadar } = carregar('src/lib/rotas.ts');
  const url = new URL(linkPedirRadar('Geladeira & fogão', {cidade:'Corrente',categoria:'eletrodomesticos',precoMin:'100',precoMax:'1.500,50'}),'https://teste.local');
  assert.equal(url.pathname,'/radar/pedir');
  assert.deepEqual(Object.fromEntries(url.searchParams),{q:'Geladeira & fogão',categoria:'eletrodomesticos',cidade:'Corrente',preco_min:'100',preco_max:'1.500,50'});
  assert.equal(linkPedirRadar(),'/radar/pedir');
});
const usuario = {id:'user_teste',firstName:'Teste',lastName:null,imageUrl:'',primaryPhoneNumberId:null,phoneNumbers:[]};
function perfil(existente, erroLeitura = null, erroEscrita = null) {
  const gravacoes=[];
  const query = {
    select() { return this; }, eq() { return this; },
    then(resolve) { return Promise.resolve({data:null,error:erroEscrita}).then(resolve); },
    maybeSingle: async () => ({data:gravacoes.length ? {id:usuario.id} : existente && {avatar_url:"",...existente},error:gravacoes.length ? erroEscrita : erroLeitura}),
    update(dados) { gravacoes.push(dados); return this; },
  };
  const mod = carregar('src/lib/perfil.ts', {
    '@/lib/supabase/admin': {supabaseAdmin:()=>({from:()=>query})},
    '@clerk/nextjs/server': {},
  });
  return {...mod,gravacoes};
}
test('telefone removido revoga número e confirmação',async()=>{
  const p=perfil({id:usuario.id,whatsapp:'5589999990000',whatsapp_verificado_em:'2026-01-01'});
  await p.sincronizarPerfil(usuario);
  assert.deepEqual(p.gravacoes,[{whatsapp:null,whatsapp_verificado_em:null}]);
});
test('telefone digitado permitido pelo painel não é apagado por ausência de confirmação',async()=>{
  const p=perfil({id:usuario.id,whatsapp:'5589999990000',whatsapp_verificado_em:null});
  await p.sincronizarPerfil(usuario); assert.equal(p.gravacoes.length,0);
});
test('troca confirmada sincroniza novo telefone',async()=>{
  const p=perfil({id:usuario.id,whatsapp:'5589999990000',whatsapp_verificado_em:'2026-01-01'});
  await p.sincronizarPerfil({...usuario,primaryPhoneNumberId:'phone1',phoneNumbers:[{id:'phone1',phoneNumber:'+5589999991111',verification:{status:'verified'}}]});
  assert.equal(p.gravacoes[0].whatsapp,'5589999991111'); assert.ok(p.gravacoes[0].whatsapp_verificado_em);
});
test('erro ao revogar telefone propaga falha para repetir webhook',async()=>{
  const p=perfil({id:usuario.id,whatsapp:'5589999990000',whatsapp_verificado_em:'2026-01-01'},null,{message:'offline'});
  await assert.rejects(p.sincronizarPerfil(usuario),/atualizar o telefone da conta/);
});
test('erro de leitura não tenta criar ou atualizar perfil',async()=>{
  const p=perfil(null,{message:'offline'});
  await assert.rejects(p.sincronizarPerfil(usuario),/consultar o perfil/); assert.equal(p.gravacoes.length,0);
});
test('pedido, propostas e cota indisponíveis produzem erro recuperável',async()=>{
  const radar=carregar('src/lib/dados/radar.ts',{
    '@clerk/nextjs/server': {},
    '@/lib/dados/config': {},
    '@/lib/supabase/server': {createClient:async()=>({rpc:async()=>({data:null,error:{message:'offline'}})})},
  });
  for (const chamada of [()=>radar.meusPedidos(),()=>radar.minhasPropostas(),()=>radar.acessoRadar(),()=>radar.pedidoRadar('10000000-0000-4000-a000-000000000001'),()=>radar.propostasDoPedido('10000000-0000-4000-a000-000000000001')]) await assert.rejects(chamada,/Não foi possível/);
});
test('criação recusa confirmação indisponível sem gravar pedido',async()=>{
  let consultas=0;
  const actions=carregar('src/app/radar/actions.ts',{
    '@clerk/nextjs/server': {auth:async()=>({userId:'user_teste'}),currentUser:async()=>{throw Error('indisponível');}},
    'next/cache': {revalidatePath:()=>{}},
    '@/lib/supabase/server': {createClient:async()=>{consultas++;throw Error('não deveria consultar');}},
    '@/lib/supabase/admin': {}, '@/lib/perfil': {}, '@/lib/dados/conta': {}, '@/lib/dados/radar': {},
  });
  const resposta=await actions.criarPedido({chaveEnvio:'10000000-0000-4000-a000-000000000001',titulo:'Procuro bicicleta',cidade:'Corrente',categoriaId:'10000000-0000-4000-a000-000000000002',modo:'propostas_prazo',prazoHoras:24,visibilidade:'lojas'});
  assert.equal(resposta.ok,false); assert.match(resposta.erro,/confirmar seus dados/);assert.equal(consultas,0);
});


test('compartilhamento usa o endereço do site e respeita domínio configurado', () => {
  const antigo=process.env.NEXT_PUBLIC_SITE_URL;
  try {
    delete process.env.NEXT_PUBLIC_SITE_URL;
    const f=carregar('src/lib/formato.ts');
    const url=f.urlAbsoluta('/loja/loja-teste');
    assert.equal(url,'https://mercadodaregiao.com.br/loja/loja-teste');
    assert.ok(new URL(f.linkWhatsApp('55109000000002','Teste',url)).searchParams.get('text').includes(url));
    process.env.NEXT_PUBLIC_SITE_URL='https://mercado.example/';
    assert.equal(carregar('src/lib/formato.ts').urlAbsoluta('loja/teste'),'https://mercado.example/loja/teste');
  } finally {
    if (antigo === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL=antigo;
  }
});
test('falha na consulta de termos não equivale a aceite concluído',async()=>{
  const paginas=carregar('src/lib/dados/paginas.ts',{
    '@clerk/nextjs/server':{auth:async()=>({userId:'user_teste'})},
    '@/lib/dados/seguro':{},
    '@/lib/supabase/server':{createClient:async()=>({rpc:async()=>({data:null,error:{message:'offline'}})})},
  });
  await assert.rejects(paginas.termosPendentes(),/consultar os termos/);
});
test('login e cadastro preservam destino passando pela conclusão de perfil',async()=>{
  const pagina=carregar('src/app/entrar/[[...entrar]]/page.tsx',{
    'next/image':{},'next/link':{},'@clerk/nextjs':{SignIn:'ClerkSignIn'},
  });
  for (const valor of ['/radar/pedir?q=Bicicleta&preco_max=1500','https://mercadodaregiao.com.br/radar/pedir?q=Bicicleta']) {
    const tela=await pagina.default({searchParams:Promise.resolve({redirect_url:valor})});
    const login=tela.props.children.find(e=>e.type==='ClerkSignIn');
    const destino=new URL(login.props.forceRedirectUrl,'https://teste.local');
    assert.equal(destino.pathname,'/completar-perfil');
    assert.equal(destino.searchParams.get('redirect_url'),new URL(valor,'https://teste.local').pathname+new URL(valor,'https://teste.local').search);
    assert.equal(login.props.signUpForceRedirectUrl,login.props.forceRedirectUrl);
  }
});
test('perfil sem sessão mantém o destino original ao pedir login',async()=>{
  const pagina=carregar('src/app/completar-perfil/page.tsx',{
    'next/image':{},'next/link':{},'lucide-react':{},
    'next/navigation':{redirect:(url)=>{throw Error(url);}},
    '@clerk/nextjs/server':{auth:async()=>({userId:null})},
    '@/lib/perfil':{},'@/lib/dados/paginas':{},'./botao-aceitar':{},
  });
  await assert.rejects(pagina.default({searchParams:Promise.resolve({redirect_url:'/radar/pedir?q=Bicicleta'})}),e=>e.message==='/entrar?redirect_url=%2Fradar%2Fpedir%3Fq%3DBicicleta');
});
test('Pedir de novo leva detalhes, categoria, preço, área e quem vê para o formulário',async()=>{
  const {linkPedirRadar}=carregar('src/lib/rotas.ts');
  const link=linkPedirRadar('Procuro mesa',{detalhes:'x'.repeat(1500),categoriaId:'cat1',precoMin:'10',precoMax:'20',cidades:['c1','c2'],visibilidade:'todos'});
  const u=new URL(link,'https://teste.local');
  assert.equal(u.searchParams.get('detalhes').length,1000);assert.equal(u.searchParams.get('categoria_id'),'cat1');
  assert.equal(u.searchParams.get('cidades'),'c1,c2');assert.equal(u.searchParams.get('quem'),'todos');assert.equal(u.searchParams.get('preco_max'),'20');
  const pagina=carregar('src/app/radar/pedir/page.tsx',{
    'next/link':{},'lucide-react':{},
    '@clerk/nextjs/server':{auth:async()=>({userId:'user_teste'}),currentUser:async()=>({id:'user_teste'})},
    '@/lib/perfil':{garantirPerfil:async()=>{},sincronizarPerfil:async()=>{}},
    '@/lib/dados/conta':{meuPerfilEVitrine:async()=>({perfil:{microrregiao_id:'r',cidade:null}})},
    '@/lib/dados/categorias':{listarCategorias:async()=>[{id:'cat1',slug:'mesas',nome:'Mesas',filhas:[]}]},
    '@/lib/dados/regiao':{listarCidades:async()=>['Avelino Lopes','Bom Jesus'].map((nome,i)=>({id:`c${i}`,nome,uf:'PI'})),regiaoAtual:async()=>({id:'r',cidade:null,cidadeSede:'Corrente'})},
    '@/lib/dados/radar':{exigeCelularConfirmado:async()=>false,regrasRadar:async()=>({})},
    '@/components/ui/botao':{},'@/components/ui/vazio':{},'@/components/ui/alert':{Alert:'Alert'},'@/components/radar/form-pedido':{FormPedido:'FormPedido'},
  });
  const tela=await pagina.default({searchParams:Promise.resolve({q:'Procuro mesa',detalhes:'Madeira',categoria_id:'cat1',cidades:'c1,c9',quem:'todos',preco_min:'10'})});
  const formulario=tela.props.children;
  const campos=await formulario.type(formulario.props);
  const form=campos.props.children.find(e=>e&&e.type==='FormPedido');
  assert.equal(form.props.detalhesInicial,'Madeira');assert.equal(form.props.categoriaInicial,'cat1');
  assert.deepEqual(form.props.cidadesIniciais,['c1']);assert.equal(form.props.visibilidadeInicial,'todos');assert.equal(form.props.precoMinInicial,'10');
});
test('sem login: escreve o pedido na região do visitante, sem IA, sem WhatsApp e sem retomar',async()=>{
  let perfil=0;
  const dados=(logado)=>carregar('src/app/radar/pedir/page.tsx',{
    'next/link':{},'lucide-react':{},
    '@clerk/nextjs/server':{auth:async()=>({userId:logado?'user_teste':null}),currentUser:async()=>({id:'user_teste'})},
    '@/lib/perfil':{garantirPerfil:async()=>{perfil++;},sincronizarPerfil:async()=>{}},
    '@/lib/dados/conta':{meuPerfilEVitrine:async()=>({perfil:{microrregiao_id:'r-conta',whatsapp:'89999990000',whatsapp_verificado_em:'2026-11-01'}})},
    '@/lib/dados/categorias':{listarCategorias:async()=>[]},
    '@/lib/dados/regiao':{listarCidades:async(id)=>[{id:`${id}-c`,nome:'Corrente',uf:'PI'}],regiaoAtual:async()=>({id:'r-visita',cidade:null,cidadeSede:'Corrente'})},
    '@/lib/dados/radar':{exigeCelularConfirmado:async()=>false,regrasRadar:async()=>({})},
    '@/lib/radar-ia/uso':{estadoRadarIA:async()=>({perguntas:true,parecidos:true})},
    '@/components/ui/botao':{},'@/components/ui/vazio':{},'@/components/ui/alert':{Alert:'Alert'},'@/components/radar/form-pedido':{FormPedido:'FormPedido'},
  });
  const abrir=async(logado)=>{
    const tela=await dados(logado).default({searchParams:Promise.resolve({q:'Mesa',retomar:'1'})});
    const formulario=tela.props.children;
    const campos=await formulario.type(formulario.props);
    return campos.props.children.find(e=>e&&e.type==='FormPedido').props;
  };
  const anonimo=await abrir(false);
  assert.equal(perfil,0);
  assert.equal(anonimo.anonimo,true);assert.equal(anonimo.retomar,false);assert.equal(anonimo.iaNoPedido,false);
  assert.equal(anonimo.pedirWhatsapp,false);assert.equal(anonimo.textoInicial,'Mesa');
  assert.deepEqual(anonimo.cidades,[{id:'r-visita-c',nome:'Corrente'}]);
  const logado=await abrir(true);
  assert.equal(perfil,1);
  assert.equal(logado.anonimo,false);assert.equal(logado.retomar,true);assert.equal(logado.iaNoPedido,true);
  assert.deepEqual(logado.cidades,[{id:'r-conta-c',nome:'Corrente'}]);
});
test('pedido começa em Toda a região, manda as cidades com id e avisa cidade de fora',async()=>{
  for (const [busca,selecionada,avisa] of [['',null,false],['','Bom Jesus',false],['Corrente','Bom Jesus',false],['Outra região',null,true]]) {
    const pagina=carregar('src/app/radar/pedir/page.tsx',{
      'next/link':{},'lucide-react':{},
      '@clerk/nextjs/server':{auth:async()=>({userId:'user_teste'}),currentUser:async()=>({id:'user_teste'})},
      '@/lib/perfil':{garantirPerfil:async()=>{},sincronizarPerfil:async()=>{}},
      '@/lib/dados/conta':{meuPerfilEVitrine:async()=>({perfil:{microrregiao_id:'r',cidade:null}})},
      '@/lib/dados/categorias':{listarCategorias:async()=>[]},
      '@/lib/dados/regiao':{listarCidades:async()=>['Avelino Lopes','Bom Jesus','Corrente'].map((nome,i)=>({id:`c${i}`,nome,uf:'PI'})),regiaoAtual:async()=>({id:'r',cidade:selecionada,cidadeSede:'Corrente'})},
      '@/lib/dados/radar':{exigeCelularConfirmado:async()=>false,regrasRadar:async()=>({})},
      '@/components/ui/botao':{},'@/components/ui/vazio':{},'@/components/ui/alert':{Alert:'Alert'},'@/components/radar/form-pedido':{FormPedido:'FormPedido'},
    });
    const tela=await pagina.default({searchParams:Promise.resolve({cidade:busca})});
    const formulario=tela.props.children;
    const campos=await formulario.type(formulario.props);
    const form=campos.props.children.find(e=>e&&e.type==='FormPedido');
    assert.equal(form.props.cidadesIniciais,undefined);
    assert.deepEqual(form.props.cidades,[{id:'c0',nome:'Avelino Lopes'},{id:'c1',nome:'Bom Jesus'},{id:'c2',nome:'Corrente'}]);
    assert.equal(campos.props.children.some(e=>e&&e.type==='Alert'),avisa);
  }
});

test('confirmação sem sessão retoma o passo e seu destino sem perder a busca', async () => {
  const { default: confirmar } = carregar('src/app/confirmar-celular/page.tsx', {
    'next/image': {},
    'next/navigation': { redirect: (url) => { throw Error(url); } },
    '@clerk/nextjs': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/perfil': {},
    '@/lib/dados/conta': {},
    '@/lib/whatsapp/servico': {},
    '@/components/conta/confirmar-whatsapp': {},
  });
  const destino = '/radar/pedir?q=Mesa&preco_max=500';
  let retorno;
  await assert.rejects(confirmar({ searchParams: Promise.resolve({ destino }) }), (e) => {
    const entrar = new URL(e.message, 'https://teste.local');
    retorno = entrar.searchParams.get('redirect_url');
    const passo = new URL(retorno, 'https://teste.local');
    return entrar.pathname === '/entrar' && passo.pathname === '/confirmar-celular' && passo.searchParams.get('destino') === destino;
  });
  const { default: abrirLogin } = carregar('src/app/entrar/[[...entrar]]/page.tsx', {
    'next/image': {}, 'next/link': {}, '@clerk/nextjs': { SignIn: 'ClerkSignIn' },
  });
  const tela = await abrirLogin({ searchParams: Promise.resolve({ redirect_url: retorno }) });
  const login = tela.props.children.find(e => e.type === 'ClerkSignIn');
  assert.equal(login.props.forceRedirectUrl, retorno);
  assert.equal(login.props.signUpForceRedirectUrl, retorno);
});

test('após confirmar o WhatsApp, a etapa de termos devolve à ação original', async () => {
  const { default: confirmar } = carregar('src/app/confirmar-celular/page.tsx', {
    'next/image': {},
    'next/navigation': {},
    '@clerk/nextjs': {},
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'teste' }) },
    '@/lib/perfil': { garantirPerfil: async () => {} },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => null },
    '@/lib/whatsapp/servico': { configuracaoWhatsapp: () => ({ siteKey: 'teste' }) },
    '@/components/conta/confirmar-whatsapp': { ConfirmarWhatsapp: 'ConfirmarWhatsapp' },
  });
  const destino = '/radar/pedir?q=Mesa&preco_max=500';
  const esperado = '/completar-perfil?redirect_url=' + encodeURIComponent(destino);
  for (const entrada of [destino, esperado]) {
    const tela = await confirmar({ searchParams: Promise.resolve({ destino: entrada }) });
    const formulario = tela.props.children.find(e => e?.type === 'ConfirmarWhatsapp');
    assert.equal(formulario.props.destino, esperado);
  }
});

test('ajuda do Radar explica como pedir para quem já está autenticado', async () => {
  const { default: pagina } = carregar('src/app/radar/page.tsx', {
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_logado' }) },
    '@/lib/perfil': { garantirPerfil: async () => { throw new Error('A ajuda não precisa consultar o perfil'); } },
  });
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({ 'como-funciona': '1' }) }));
  assert.match(html, /Como funciona o Radar/);
  assert.match(html, /href="\/radar\/pedir"/);
  assert.doesNotMatch(html, /Entre na sua conta/);
});
