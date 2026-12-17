const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const regiao = '11111111-1111-4111-8111-111111111111';
const loja = {
  id: 'a', nome: 'Casa das Flores', tipo: 'loja', dono_nome: 'Maria', whatsapp: '5589000000000',
  cidade: 'Corrente', situacao: 'ativa', anuncios_ativos: 4, limite_anuncios: 10, total: 1,
};
const revisao = { id: loja.id, estado: 'aprovada', revisao: 1, slug: 'casa-das-flores', cnpj: '00000000000000' };

async function render({ papel = 'administrador', params = {}, dados = {}, falhas = [] } = {}) {
  const chamadas = [];
  const linhas = { admin_lojas: [loja], admin_verificacoes_lojas: [revisao], ...dados };
  function consultar(nome, args) {
    chamadas.push({ nome, args });
    return falhas.includes(nome) ? { data: null, error: {} } : { data: linhas[nome] ?? [], error: null };
  }
  const supabase = {
    rpc: consultar,
    from: nome => ({
      ...consultar(nome), select() { return this; }, order() { return this; }, eq() { return this; },
      neq() { return this; }, limit() { return this; },
    }),
  };
  const { default: pagina } = carregar('src/app/admin/lojas/page.tsx', {
    '@/lib/admin/equipe': { exigirTela: async tela => { assert.equal(tela, 'lojas'); return { papel, supabase }; } },
    '@/lib/admin/auth': { eSuperAdmin: async () => true },
    '@/lib/supabase/admin': {},
    './actions': new Proxy({}, { get: () => () => assert.fail('Lista não deve executar ações') }),
  });
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(params) }));
  return { html, chamadas };
}

test('Lojas mantém a busca única e a paginação com os filtros aplicados', async () => {
  const { html, chamadas } = await render({
    params: { q: '  Casa das Flores  ', tipo: 'loja', situacao: 'ativa', regiao, pagina: '2' },
    dados: { admin_lojas: [{ ...loja, total: 68 }], microrregioes: [{ id: regiao, nome: 'Corrente' }] },
  });
  assert.deepEqual(chamadas.find(c => c.nome === 'admin_lojas').args, {
    p_busca: 'Casa das Flores', p_tipo: 'loja', p_situacao: 'ativa', p_regiao: regiao, p_limite: 30, p_deslocamento: 30,
  });
  assert.equal(html.match(/role="search"/g)?.length, 1);
  assert.match(html, /<details [^>]*open=""/);
  assert.ok(html.includes(`href="/admin/lojas?q=Casa+das+Flores&amp;situacao=ativa&amp;regiao=${regiao}&amp;tipo=loja&amp;pagina=3"`));
  assert.match(html, /Abrir ficha de Casa das Flores/);
  assert.match(html, /Loja verificada/);
  assert.match(html, /Nenhuma verificação ou aviso pendente/);
});

test('Os atalhos de Hoje encontram as filas, inclusive quando há atraso ou dados alterados', async () => {
  const criado_em = '2026-12-14T13:00:00Z';
  const { html } = await render({ dados: {
    admin_fila_verificacao_pf: [{ id: 'b', nome: 'Ana', dados_atuais: false, criado_em }],
    admin_fila_verificacao_loja: [{ id: 'c', loja_nome: loja.nome, criado_em, status: 'equipe', atrasada: true, cnpj: revisao.cnpj }],
  } });
  for (const id of ['fila-pf', 'fila-lojas']) assert.equal(html.split(`id="${id}"`).length, 2);
  assert.match(html, /<summary[^>]*>[^]*?Dados alterados[^]*?<\/summary>/);
  assert.match(html, /Atrasada/);
  assert.match(html, /href="#lista-lojas"/);
  assert.doesNotMatch(html, /Nenhuma verificação ou aviso pendente/);
});

test('Uma falha de consulta não aparece como fila concluída nem como zero vendedores', async () => {
  const { html } = await render({ falhas: ['admin_lojas', 'perfis_verificacoes'] });
  assert.doesNotMatch(html, /Nenhuma verificação ou aviso pendente|0 vendedores|Nenhum vendedor cadastrado/);
  assert.match(html, /Não foi possível carregar as demais verificações/);
  assert.match(html, /Tentar novamente/);
});

test('Franqueado vê o resumo sem contatos, consultas privadas ou ações de administração', async () => {
  const { html, chamadas } = await render({ papel: 'franqueado', params: { regiao } });
  assert.equal(chamadas.find(c => c.nome === 'admin_lojas').args.p_regiao, null);
  assert.deepEqual(chamadas.map(c => c.nome).sort(), ['admin_lojas', 'admin_verificacoes_lojas', 'microrregioes']);
  assert.match(html, /Somente consulta/);
  assert.match(html, /Loja verificada/);
  assert.doesNotMatch(html, /Revisar dados|WhatsApp|CNPJ|\(89\)|00000000000000|Cadastrar loja|Montar loja|name="regiao"/);
});
