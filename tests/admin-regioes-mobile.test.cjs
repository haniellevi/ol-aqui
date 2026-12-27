const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = '43000000-0000-4000-a000-000000000001';
const regiao = {
  id, nome: 'Vale do Sol', ativa: true, cidade_sede: 'Lago Azul', cidades_total: 3,
  cidades_ativas: 2, lojas: 1, vendedores_pf: 2, anuncios_ativos: 8, anuncios_total: 9, pessoas: 12,
};
const base = { uf: 'BA', ativa: true, e_sede: false, lojas: 0, anuncios: 0, pessoas: 0, pedidos: 0 };
const cidades = [
  { ...base, id: '1', nome: 'Lago Azul', e_sede: true },
  { ...base, id: '2', nome: 'Rio Claro', pedidos: 1 },
  { ...base, id: '3', nome: 'Vila Nova', ativa: false, uf: 'PI' },
];

function ambiente(ficha, { regioes = [regiao], lista = cidades, falha, semAcesso } = {}) {
  const supabase = {
    async rpc(nome, args) {
      if (nome === falha) return { data: null, error: { message: 'Falha simulada' } };
      if (nome === 'admin_regioes') return { data: regioes };
      assert.equal(nome, 'admin_cidades');
      assert.deepEqual(args, { p_regiao: id });
      return { data: lista };
    },
  };
  const { default: pagina } = carregar(`src/app/admin/regioes/${ficha ? '[id]/' : ''}page.tsx`, {
    '@/lib/admin/auth': { exigirAdmin: async () => {
      if (semAcesso) throw Error('Sem acesso');
      return { supabase };
    } },
    'next/link': { default: (props) => {
      if (!falha && regioes.length) assert.fail('A abertura de uma região e a volta à lista usam navegação direta');
      return require('react').createElement(require('next/link').default, props);
    } },
    'next/navigation': { notFound: () => { throw Error('Não encontrada'); } },
    './actions': new Proxy({}, { get: () => () => { throw Error('A leitura não deve executar alterações'); } }),
  }, { opcionais: ['next/navigation'] });
  return async (chave = id) => renderToStaticMarkup(await pagina({ params: Promise.resolve({ id: chave }) }));
}

test('lista de regiões mostra sede e totais, com cadastro recolhido se já existem regiões', async () => {
  const html = await ambiente(false)();
  assert.match(html, new RegExp(`href="/admin/regioes/${id}"`));
  assert.match(html, /Sede em Lago Azul · 2 de 3 cidades ativas/);
  assert.match(html, /8 anúncios no ar · 12 contas/);
  assert.match(html, /1 loja · 2 pessoas vendendo/);
  assert.doesNotMatch(html, /<details[^>]*\bopen=""/);
  const vazia = await ambiente(false, { regioes: [] })();
  assert.match(vazia, /Nenhuma região ainda/);
  assert.match(vazia, /<details[^>]*\bopen=""/);
  assert.match(vazia, /Criar região/);
});

test('ficha separa sede, cidade em uso e cidade livre, mantendo a seleção de UF e a edição da sede', async () => {
  const html = await ambiente(true)();
  assert.equal(html.match(/<details\b/g)?.length, 2);
  assert.doesNotMatch(html, /<details[^>]*\bopen=""/);
  const sede = html.match(/<select[^>]*name="cidade_sede".*?<\/select>/)?.[0] || '';
  assert.match(sede, /Lago Azul-BA/);
  assert.match(sede, /Rio Claro-BA/);
  assert.doesNotMatch(sede, /Vila Nova/);
  assert.match(html, /<option value="BA" selected=""/);
  assert.doesNotMatch(html, /aria-label="(?:Remover|Desativar) Lago Azul/);
  assert.match(html, /aria-label="Desativar Rio Claro-BA"/);
  assert.doesNotMatch(html, /aria-label="Remover Rio Claro/);
  assert.match(html, /aria-label="Ativar Vila Nova-PI"/);
  assert.match(html, /aria-label="Remover Vila Nova-PI"/);
  assert.doesNotMatch(html, /Apagar região/);
});

test('somente a região vazia oferece exclusão e abre o cadastro da primeira cidade', async () => {
  const vazia = { ...regiao, cidade_sede: null, cidades_total: 0, cidades_ativas: 0, pessoas: 0, lojas: 0, vendedores_pf: 0, anuncios_ativos: 0, anuncios_total: 0 };
  const html = await ambiente(true, { regioes: [vazia], lista: [] })();
  assert.match(html, /Nenhuma cidade nesta região/);
  assert.match(html, /<details[^>]*\bopen=""/);
  assert.match(html, /Apagar região/);
  const arquivada = await ambiente(true, { regioes: [{ ...vazia, anuncios_total: 1 }], lista: [] })();
  assert.doesNotMatch(arquivada, /Apagar região/);
});

test('falha total ou só de cidades oferece nova tentativa sem cadastro, edição ou exclusão', async () => {
  for (const [ficha, falha] of [[false, 'admin_regioes'], [true, 'admin_regioes'], [true, 'admin_cidades']]) {
    const html = await ambiente(ficha, { falha })();
    assert.match(html, /Tentar de novo/);
    assert.ok(html.includes(`href="/admin/regioes${ficha ? '/' + id : ''}"`));
    assert.doesNotMatch(html, /<form|Nenhuma região|Nenhuma cidade/);
  }
});

test('ambas as telas exigem acesso administrativo e a ficha não abre para id inválido ou ausente', async () => {
  for (const ficha of [false, true]) await assert.rejects(ambiente(ficha, { semAcesso: true })(), /Sem acesso/);
  const render = ambiente(true, { regioes: [] });
  await assert.rejects(render('invalido'), /Não encontrada/);
  await assert.rejects(render(), /Não encontrada/);
});
