const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const filtros = { de: '2026-02-01', ate: '2026-03-31', regiao: '91100000-0000-4000-a000-000000000001' };

async function consultar(dados, params = filtros, falhaRegioes = false) {
  const chamadas = [];
  const supabase = {
    from(tabela) {
      assert.equal(tabela, 'microrregioes');
      const data = falhaRegioes ? null : [{ id: filtros.regiao, nome: 'Centro' }];
      return { select: () => ({ order: () => ({ data, error: falhaRegioes }) }) };
    },
    rpc(nome, args) {
      chamadas.push(args);
      return { data: dados[nome] ?? [], error: dados[nome] === null };
    },
  };
  const pagina = carregar('src/app/admin/relatorios/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase }) },
  }).default;
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(params) }));
  const resumos = Object.fromEntries([...html.matchAll(/<h2 id="rel-([a-z]+)"[^>]*>(.*?)<\/h2>/g)]
    .map(([, id, titulo]) => [id, titulo.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')]));
  return { html, chamadas, resumos };
}

test('o resumo do período permite quebrar a linha entre as datas e conserva cada ano inteiro', async () => {
  const { html } = await consultar({});
  const resumo = html.match(/<summary[^>]*>(.*?)<\/summary>/s)[1];
  const datas = [...resumo.matchAll(/<time dateTime="([^"]+)" class="whitespace-nowrap">([^<]+)<\/time>/gi)];
  assert.deepEqual(datas.map(([, dia, texto]) => [dia, texto]), [[filtros.de, '01/02/2026'], [filtros.ate, '31/03/2026']]);
});

test('os cinco resumos somam os meses, sem duplicar anúncios por cidade ou categoria', async () => {
  const { html, chamadas, resumos } = await consultar({
    relatorio_funil: [{ visualizacoes: 300, cliques_whatsapp: 11, vendidos: 3 }],
    relatorio_anuncios: [
      { categoria: 'Casa', cidade: 'A', no_ar: 10, publicados: 8 },
      { categoria: 'Casa', cidade: 'B', no_ar: 5, publicados: 2 },
      { categoria: 'Móveis', cidade: 'B', no_ar: 7, publicados: 6 },
    ],
    relatorio_conversao_teste: [
      { mes: '2026-02-01', comecaram: 8, pagaram: 1, em_teste: 2, nao_pagaram: 5 },
      { mes: '2026-03-01', comecaram: 2, pagaram: 2 },
    ],
    relatorio_receita: [
      { mes: '2026-02-01', tipo: 'assinatura', quantidade: 2, total_centavos: '19900' },
      { mes: '2026-03-01', tipo: 'destaque', quantidade: 1, total_centavos: '2001' },
    ],
    relatorio_custo_aki: [
      { mes: '2026-02-01', respostas: 33, erros: 1, custo_centavos: 55.7 },
      { mes: '2026-03-01', respostas: 4, erros: 0, custo_centavos: 100.2 },
    ],
  });
  assert.equal(chamadas.length, 5);
  for (const args of chamadas) assert.deepEqual(args, { p_de: filtros.de, p_ate: filtros.ate, p_regiao: filtros.regiao });
  assert.match(resumos.funil, /300 visualizações.*WhatsApp: 11.*Vendidos: 3/);
  assert.match(resumos.anuncios, /22 no ar.*Publicados no período: 16/);
  assert.match(resumos.conversao, /30%.*3 de 10/);
  assert.match(html, /fev\/2026.*12,5%.*mar\/2026.*100%/);
  assert.match(resumos.receita, /R\$ 219,01.*confirmados: 3/);
  assert.match(resumos.aki, /R\$ 1,56.*Respostas: 37.*Com erro: 1/);

  const links = [...html.matchAll(/href="(\/admin\/relatorios[^"]+)"/g)].map(([, href]) => new URL(href.replaceAll('&amp;', '&'), 'https://local.test'));
  const csv = links.filter(url => url.pathname.endsWith('/csv'));
  assert.deepEqual(csv.map(url => url.searchParams.get('r')), ['funil', 'anuncios', 'conversao', 'receita', 'aki']);
  assert.equal(links.length, 9);
  for (const url of links) assert.equal(url.searchParams.get('regiao'), filtros.regiao);
  for (const url of csv) {
    assert.equal(url.searchParams.get('de'), filtros.de);
    assert.equal(url.searchParams.get('ate'), filtros.ate);
  }
});

test('compartilhamentos isolados aparecem e falhas não viram zeros ou resultados vazios', async () => {
  const { resumos, html } = await consultar({
    relatorio_funil: [{ compartilhamentos: 7 }],
    relatorio_receita: null,
  }, { ...filtros, de: filtros.ate, ate: filtros.de }, true);
  assert.match(resumos.funil, /Compartilhamentos: 7/);
  assert.match(resumos.anuncios, /Sem dados/);
  assert.match(resumos.receita, /Falha na consulta/);
  assert.doesNotMatch(resumos.receita, /R\$|Sem dados/);
  assert.match(html, /Tentar de novo/);
  assert.match(html, /trocamos as duas/);
  assert.match(html, /Não foi possível listar as regiões/);
  assert.ok(html.includes(`<option value="${filtros.regiao}" selected="">Região escolhida`));
  assert.doesNotMatch(html, /NaN|Infinity/);
});
