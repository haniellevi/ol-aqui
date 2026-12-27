const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const { PAPEIS, podeVerTela, podeVerLink } = carregar('src/lib/tipos-equipe.ts');
const caminho = '/admin/anuncios';
const estados = ['ativo', 'pausado', 'rascunho', 'em_analise', 'vendido', 'expirado', 'congelado', 'excluido'];
const anuncios = estados.map(status => ({
  id: status,
  titulo: `Item ${status}`,
  status,
  atualizado_em: '2026-11-10T12:00:00Z',
  cidade: 'Corrente',
  preco_centavos: 12000,
  vitrines_lojas: { nome: 'Loja de teste' },
}));

function ambiente({ linhas = anuncios, error = null } = {}) {
  let filtros = {};
  let titulo;
  const consulta = {
    select() { return this; },
    order() { return this; },
    eq(coluna, valor) { filtros[coluna] = valor; return this; },
    filter(coluna, operador, valor) {
      assert.equal(coluna, 'titulo');
      assert.equal(operador, 'imatch');
      titulo = new RegExp(valor, 'i');
      return this;
    },
    async range(de, ate) {
      const encontrados = linhas.filter(item =>
        Object.entries(filtros).every(([coluna, valor]) => item[coluna] === valor) &&
        (!titulo || item.titulo && titulo.test(item.titulo)));
      return { data: error ? null : encontrados.slice(de, ate + 1), count: encontrados.length, error };
    },
  };
  const { default: pagina } = carregar('src/app/admin/anuncios/page.tsx', {
    '@/components/busca/entrada-com-sugestoes': {},
    'next/navigation': { redirect: url => { throw Error(`redirect:${url}`); } },
    '@/lib/admin/equipe': { exigirTela: async tela => {
      assert.equal(tela, 'anuncios');
      return { supabase: { from: tabela => {
        if (tabela === 'microrregioes') return { select: () => ({ order: async () => ({ data: [] }) }) };
        if (tabela === 'vitrines_lojas') return { select: () => ({ eq: () => ({ maybeSingle: () => ({ data: { nome: 'Loja de teste' } }) }) }) };
        assert.equal(tabela, 'anuncios');
        return consulta;
      } } };
    } },
  });
  return async (sp = {}) => {
    filtros = {};
    titulo = undefined;
    return renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(sp) }));
  };
}

test('painel de anúncios e item do menu ficam restritos ao administrador', () => {
  for (const papel of [...PAPEIS, null]) {
    assert.equal(podeVerTela(papel, 'anuncios'), papel === 'administrador');
    assert.equal(podeVerLink(papel, caminho), papel === 'administrador');
  }
});

test('Todos inclui os demais estados e cada filtro seleciona apenas a situação pedida', async () => {
  const render = ambiente();
  const todos = await render();
  for (const estado of estados) assert.ok(todos.includes(`Item ${estado}</h3>`));
  for (const status of estados) {
    const html = await render({ status });
    const selecionado = html.match(/<option [^>]*selected=""[^>]*>/g);
    assert.equal(selecionado?.length, 2);
    assert.ok(selecionado[0].includes(`value="${status}"`));
    for (const estado of estados) assert.equal(html.includes(`Item ${estado}</h3>`), estado === status);
  }
  assert.equal(await render({ status: ['ativo', 'rascunho'], pagina: '-1' }), todos);
});

test('paginação mantém o filtro e volta à primeira página quando o resultado encolhe', async () => {
  const linhas = Array.from({ length: 31 }, (_, i) => ({
    ...anuncios[1], id: String(i), titulo: `Pausado ${i + 1}`,
  }));
  const render = ambiente({ linhas });
  const primeira = await render({ status: 'pausado' });
  assert.match(primeira, /status=pausado&amp;pagina=2/);
  assert.doesNotMatch(primeira, /Pausado 31<\/h3>/);
  assert.match(await render({ status: 'pausado', pagina: '2' }), /Pausado 31<\/h3>/);
  await assert.rejects(render({ status: 'pausado', pagina: '3' }), /redirect:\/admin\/anuncios\?status=pausado/);
});

test('falha da consulta é visível e se distingue de uma lista vazia', async () => {
  assert.match(await ambiente({ linhas: [] })({ status: 'ativo' }), /Nenhum anúncio nesta situação/);
  const html = await ambiente({ error: { code: '42501' } })();
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /Nenhum anúncio cadastrado/);
});

test('rascunho incompleto tem um título legível no catálogo', async () => {
  const rascunho = { ...anuncios[2], titulo: null, cidade: null, preco_centavos: null };
  const html = await ambiente({ linhas: [rascunho] })({ status: 'rascunho' });
  assert.match(html, /Anúncio sem título<\/h3>/);
  assert.match(html, /Loja de teste<\/p>/);
});

test('busca por título ou ID combina com situação e preserva a pesquisa na navegação', async () => {
  const id = '43000000-0000-4000-a000-000000000001';
  const render = ambiente({ linhas: [{ ...anuncios[0], id, titulo: 'Mesa especial' }, { ...anuncios[1], titulo: 'Item pausado *' }] });
  const titulo = await render({ status: 'ativo', q: 'ESPECIAL' });
  assert.match(titulo, /Mesa especial<\/h3>/);
  assert.match(titulo, /voltar=%2Fadmin%2Fanuncios%3Fstatus%3Dativo%26q%3DESPECIAL/);
  assert.doesNotMatch(titulo, /Item pausado \*<\/h3>/);
  assert.match(await render({ q: id }), /Mesa especial<\/h3>/);
  assert.match(await render({ q: '*' }), /Item pausado \*<\/h3>/);
  assert.doesNotMatch(await render({ q: '*' }), /Mesa especial<\/h3>/);
  assert.match(await render({ status: 'pausado', q: id }), /Nenhum anúncio com estes filtros/);
});

test('busca e filtros no mesmo envio preservam a situação visível e abrem a ficha com a origem', async () => {
  const html = await ambiente()({ status:'em_analise', q:'Item' });
  assert.match(html, /<form [^>]*role="search"[^>]*action="\/admin\/anuncios".*<summary [^>]*>.*Filtros \(1\).*<select [^>]*name="status".*<select [^>]*name="regiao".*Aplicar filtros.*name="q" value="Item".*<\/form>/);
  assert.match(html, /<\/details>.*Em análise<\/p>.*Limpar filtros/);
  assert.match(html, /<li [^>]*><a href="\/admin\/anuncios\/em_analise\?voltar=%2Fadmin%2Fanuncios%3Fstatus%3Dem_analise%26q%3DItem"[^>]*>.*Item em_analise<\/h3>.*Gerenciar.*<\/a><\/li>/);
});

test('filtros de loja, região, situação, texto e página sobrevivem à ida e volta da ficha', async () => {
  const loja = '44000000-0000-4000-a000-000000000001', regiao = '44000000-0000-4000-a000-000000000002';
  const linhas = Array.from({length:31}, (_,i) => ({...anuncios[0], id:String(i), vitrine_id:loja, microrregiao_id:regiao, titulo:'A & B'}));
  const html = await ambiente({linhas})({ loja, regiao, status:'ativo', q:'A & B', pagina:'2' });
  const voltar = `${caminho}?status=ativo&q=A+%26+B&regiao=${regiao}&loja=${loja}&pagina=2`;
  assert.ok(html.includes(`href="${caminho}/30?${new URLSearchParams({voltar})}"`));
  assert.ok(html.includes(`name="loja" value="${loja}"`));
  assert.ok(html.includes(`href="${caminho}?loja=${loja}"`));
  const detalhe = await ficha({voltar});
  assert.ok(detalhe.includes(`href="${voltar.replaceAll('&','&amp;')}"`));
  assert.ok(detalhe.includes(`name="voltar" value="${voltar.replaceAll('&','&amp;')}"`));
  const externos = ['https://exemplo.test', '/admin/anuncios/../usuarios', '//exemplo.test', '/admin/anuncios#destino', ['/admin/anuncios/conversas']];
  for (const valor of externos) {
    assert.equal(carregar('src/app/admin/anuncios/origem.ts').voltarAnuncios(valor), caminho);
  }
});

async function ficha({ status = 'em_analise', dono = false, superAdmin = false, falha = false, voltar, descricao } = {}) {
  const id = '43000000-0000-4000-a000-000000000001';
  const dados = {
    ...anuncios[0], id, status, descricao, fotos: ['https://exemplo.test/item.webp', 'javascript:alert(1)'],
    motivo_analise: 'Conferir descrição', vitrines_lojas: {nome: 'Loja', dono_id: 'vendedor'},
  };
  const db = {
    from(tabela) {
      if (dono) assert.equal(tabela, 'anuncios');
      return {
        select() { return this; }, eq() { return this; },
        maybeSingle() { return { data: tabela === 'anuncios' ? dados : null, error: falha }; },
      };
    },
    rpc(nome) {
      assert.ok(!dono && !falha);
      assert.equal(nome, 'admin_whatsapp_anunciante');
      return {data:null};
    },
  };
  const pagina = carregar('src/app/admin/anuncios/[id]/page.tsx', { 'next/navigation': {},
    '@/lib/admin/equipe': {exigirTela: async tela => {
      assert.equal(tela,'anuncios');
      return {supabase: db, userId: dono ? 'vendedor' : 'equipe'};
    }},
    '@/lib/admin/auth': {eSuperAdmin: async () => superAdmin},
    '@/lib/dados/historico': {lerHistorico: async () => []},
    '@/components/atendimento/conversa': {ConversaAtendimento: () => null},
    './actions': {administrarAnuncio(){}, editarComoEquipe(){}, abrirAtendimento(){}, lixeiraAnuncioEquipe(){}, apagarDeVez(){}},
  }).default;
  return renderToStaticMarkup(await pagina({ params:Promise.resolve({id}), searchParams:Promise.resolve({voltar}) }));
}

test('ficha preserva motivo e imagens da revisão antes da aprovação e exige motivo ao recusar', async () => {
  const html = await ficha();
  assert.match(html, /Conferir descrição.*Ampliar foto 1 de 1.*Aprovar e colocar no ar/);
  assert.doesNotMatch(html, /javascript:alert|Ações restritas|Apagar de vez agora/);
  assert.match(html, /<summary [^>]+>Recusar anúncio.*<textarea [^>]*required=""[^>]*maxLength="280"/);
  assert.match(html, /Abrir conversa privada/);
});

test('ficha protege ações da equipe e não consulta contato do próprio anunciante', async () => {
  const minha = await ficha({status:'ativo',dono:true,superAdmin:true});
  assert.doesNotMatch(minha, /Aprovar e colocar no ar|Contato com o anunciante|Editar anúncio/);
  assert.match(minha, /Retirar do ar para revisão/);
  const excluida = await ficha({status:'excluido',superAdmin:true});
  assert.doesNotMatch(excluida, /Aprovar e colocar no ar|Editar anúncio|Mandar para a lixeira/);
  assert.match(excluida, /Apagar de vez agora.*Digite Item ativo para confirmar/);
  assert.match(await ficha({falha:true}), /role="alert".*Tentar de novo.*Voltar aos anúncios/);
});

test('a descrição longa continua à vista antes da aprovação e fica acessível na ficha ativa', async () => {
  const descricao = 'Detalhes do produto. '.repeat(20);
  const revisao = await ficha({descricao});
  assert.ok(revisao.indexOf(descricao) > 0 && revisao.indexOf(descricao) < revisao.indexOf('Aprovar e colocar no ar'));
  assert.doesNotMatch(revisao, /Descrição do anúncio/);
  const ativa = await ficha({status:'ativo', superAdmin:true, descricao});
  assert.match(ativa, /<summary [^>]*>Descrição do anúncio.*Detalhes do produto/);
  assert.match(ativa, /<summary [^>]*><h2 [^>]*>Ações restritas.*Editar anúncio.*Mandar para a lixeira/);
});

test('atendimentos da equipe abrem a conversa pela linha inteira e voltam à página de origem', async () => {
  const id = '43000000-0000-4000-a000-000000000001';
  const lista = caminho + '/conversas';
  const voltar = lista + '?pagina=2';
  const origem = new URLSearchParams({voltar});
  const mocks = {
    '@/lib/admin/equipe': {exigirTela: async tela => {
      assert.equal(tela, 'anuncios');
      return {supabase:{}};
    }},
    '@/lib/dados/atendimento': {
      ...carregar('src/lib/dados/atendimento.ts'),
      listarAtendimentos: async () => ({data:[{id:'teste', anuncio_id:id, anuncios:{titulo:'Mesa'}}, {id}], count:32}),
      atendimentoCadastro: async () => ({data:{aguarda_equipe:true}}),
    },
    '@/components/atendimento/conversa': { ConversaAtendimento: () => null },
  };
  const { default: atendimentos } = carregar('src/app/admin/anuncios/conversas/page.tsx', { ...mocks, 'next/navigation': {} }, { opcionais: ['@/components/atendimento/conversa'] });
  const html = renderToStaticMarkup(await atendimentos({ searchParams: Promise.resolve({pagina:'2'}) }));
  assert.ok(html.includes(`href="${caminho}/${id}?${origem}#conversa"`));
  assert.ok(html.includes(`href="${lista}/${id}?${origem}"`));
  assert.match(html, /<li [^>]*><a [^>]*min-h-toque[^>]*>.*Mesa.*Gerenciar conversa/);
  const { default: cadastro } = carregar('src/app/admin/anuncios/conversas/[id]/page.tsx', { ...mocks, 'next/navigation': {} });
  const retorno = renderToStaticMarkup(await cadastro({ params: Promise.resolve({id}), searchParams: Promise.resolve({voltar}) }));
  for (const pagina of [retorno, await ficha({voltar})]) {
    assert.ok(pagina.includes(`href="${voltar}"`));
    assert.match(pagina, /Voltar aos atendimentos/);
  }
});

test('a decisão volta à ficha com a origem preservada, sem aceitar links externos', async () => {
  const id = '43000000-0000-4000-a000-000000000001';
  const voltar = caminho + '?status=em_analise&pagina=2';
  const { administrarAnuncio } = carregar('src/app/admin/anuncios/[id]/actions.ts', {
    'next/navigation': {redirect: url => { throw Error('redirect:' + url); }},
    'next/cache': {revalidatePath() {}},
    '@/lib/admin/equipe': {exigirTela: async () => ({supabase:{rpc:async () => ({data:'ativo'})}})},
  });
  const form = new FormData();
  form.set('voltar', voltar);
  await assert.rejects(administrarAnuncio(id, 'em_analise', anuncios[0].atualizado_em, 'aprovar', form), erro =>
    erro.message.startsWith(`redirect:${caminho}/${id}?${new URLSearchParams({voltar})}&ok=`));
  form.set('voltar', 'https://exemplo.test');
  await assert.rejects(administrarAnuncio(id, 'em_analise', anuncios[0].atualizado_em, 'recusar', form), erro =>
    erro.message.startsWith(`redirect:${caminho}/${id}?erro=`) && !erro.message.includes('voltar'));
});
