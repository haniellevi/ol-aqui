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
  const { default: pagina } = carregar('src/app/admin/lojas/page.tsx', { 'next/navigation': {},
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
  assert.doesNotMatch(html, /<details [^>]*open=""/);
  assert.match(html, /Filtros \(3\)/);
  assert.match(html, /Plano em dia · Loja · Corrente/);
  const destino = `/admin/lojas?q=Casa+das+Flores&situacao=ativa&regiao=${regiao}&tipo=loja&pagina=2`;
  for (const sub of ['a', 'nova', 'montar']) {
    assert.ok(html.includes(`href="/admin/lojas/${sub}?${new URLSearchParams({ voltar: destino })}"`));
  }
  assert.ok(html.includes(`href="/admin/lojas?q=Casa+das+Flores&amp;situacao=ativa&amp;regiao=${regiao}&amp;tipo=loja&amp;pagina=3"`));
  assert.match(html, /Abrir ficha de Casa das Flores/);
  assert.match(html, /Loja verificada/);
  assert.match(html, /Limpar filtros/);
});

test('Os atalhos de Hoje encontram as filas, inclusive quando há atraso ou dados alterados', async () => {
  const criado_em = '2026-12-14T13:00:00Z';
  const { html } = await render({ dados: {
    admin_fila_verificacao_pf: [{ id: 'b', nome: 'Ana', dados_atuais: false, criado_em }],
    admin_fila_verificacao_loja: [{ id: 'c', loja_nome: loja.nome, criado_em, status: 'equipe', atrasada: true, cnpj: revisao.cnpj }],
  } });
  for (const id of ['fila-pf', 'fila-lojas']) assert.equal(html.split(`id="${id}"`).length, 2);
  const conferir = (html.match(/<summary\b[^]*?<\/summary>/g) ?? []).filter(resumo => resumo.includes('>Conferir<'));
  assert.equal(conferir.length, 2);
  for (const resumo of conferir) {
    assert.match(resumo, /grid-cols-1[^"]*@3xs\/painel:grid-cols-\[minmax\(0,1fr\)_auto\]/);
    assert.match(resumo, /whitespace-nowrap[^"]*">Conferir/);
  }
  assert.match(html, /<summary[^>]*>[^]*?Dados alterados[^]*?<\/summary>/);
  assert.match(html, /Verificações e avisos \(2\)[^]*1 atrasada/);
  assert.match(html, /Atrasada/);
  assert.match(html, /href="#lista-lojas"/);
  assert.doesNotMatch(html, /Nenhuma verificação ou aviso pendente/);
});

test('Documento de pessoa física na fila: a revisão manual sai da ficha e aponta para a fila', async () => {
  const pedido = { id: 'c', vitrine_id: loja.id, loja_nome: loja.nome, criado_em: '2026-12-24T12:00:00Z', status: 'equipe', motivos_equipe: ['pessoa_fisica'], parecer: [], cnpj: null, titular: 'pf', nome_completo: 'Maria Silva', nascimento: '1980-05-10' };
  const pendente = { ...revisao, estado: 'pendente', cnpj: null };
  const pf = (await render({ dados: { admin_verificacoes_lojas: [{ ...pendente, so_pela_fila: true, documento_na_fila: true }], admin_fila_verificacao_loja: [pedido] } })).html;
  assert.doesNotMatch(pf, /Revisar dados da loja/);
  assert.match(pf, /documento esperando conferência[^]*href="#fila-lojas"[^>]*>Conferir na fila/);
  // Fila que falhou ou passou de 50 pedidos: a ficha não pode dizer que não há pedido.
  const foraDaLista = (await render({ dados: { admin_verificacoes_lojas: [{ ...pendente, so_pela_fila: true, documento_na_fila: true }], admin_fila_verificacao_loja: [] } })).html;
  assert.match(foraDaLista, /documento esperando conferência/);
  assert.doesNotMatch(foraDaLista, /Sem pedido na fila|Pedir correção/);
  const cnpj = (await render({ dados: { admin_verificacoes_lojas: [pendente], admin_fila_verificacao_loja: [{ ...pedido, titular: 'cnpj', cnpj: '11222333000181' }] } })).html;
  assert.match(cnpj, /Revisar dados da loja/);
});

test('Loja sem CNPJ, com ou sem pedido antigo: a ficha não oferece aprovar, só corrigir ou recusar', async () => {
  for (const estado of ['pendente', 'correcao', 'recusada']) {
    const ficha = async (so_pela_fila) => (await render({ dados: { admin_verificacoes_lojas: [{ ...revisao, estado, cnpj: null, so_pela_fila }] } })).html;
    const pf = await ficha(true);
    assert.doesNotMatch(pf, /Aprovar e conceder selo|value="aprovar"|Conferências para aprovar/, estado);
    assert.match(pf, /O selo desta loja só sai pela fila[^]*Pedir correção[^]*Recusar verificação/, estado);
    assert.match(await ficha(false), /Conferências para aprovar[^]*Aprovar e conceder selo/, estado);
  }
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

test('A lista sem pendências abre só os dados essenciais e mantém o plano acessível', async () => {
  const { html } = await render();
  assert.match(html, /Nenhuma verificação ou aviso pendente/);
  assert.match(html, /<summary[^>]*>[^]*?Casa das Flores[^]*?4 anúncios no ar[^]*?Detalhes[^]*?<\/summary>[^]*?Responsável/);
  assert.match(html, /href="\/admin\/lojas\/a"/);
  assert.doesNotMatch(html, /Verificações e avisos/);
});

test('O retorno da ficha aceita só a lista de lojas e seus filtros, mesmo com caracteres especiais', () => {
  const { voltarParaLojas } = carregar('src/app/admin/lojas/voltar.ts');
  const base = '/admin/lojas';
  for (const invalido of [undefined, [], 'https://exemplo.test', '//exemplo.test', '/admin/lojas/nova', '/admin/lojas?excluida=1']) {
    assert.equal(voltarParaLojas(invalido), base);
  }
  assert.equal(voltarParaLojas(base+'?q=Caf%C3%A9+%26+Ch%C3%A1&tipo=loja&pagina=4&excluida=1'), base+'?q=Caf%C3%A9+%26+Ch%C3%A1&tipo=loja&pagina=4');
});

test('Nova loja e montagem preservam a origem, titularidade e campos obrigatórios sem abrir dados opcionais', async () => {
  for (const tela of ['nova', 'montar']) {
    const acesso = [];
    const { default: pagina } = carregar('src/app/admin/lojas/'+tela+'/page.tsx', {
      '@/lib/admin/auth': {
        exigirAdmin: async () => { acesso.push('admin'); return {}; },
        exigirSuperAdmin: async () => { acesso.push('super'); return {}; },
      },
      '@/lib/admin/gestao-dados': { localidadesGestao: async () => ({ regioes: [], cidades: [] }) },
      '@/app/admin/imagens-actions': {}, '@/lib/fotos': {},
      './gestao-actions': { salvarLojaAdmin: () => assert.fail() },
      './montagem-actions': { montarLoja: () => assert.fail() },
    }, { opcionais: ['./montagem-actions', '@/app/admin/imagens-actions', '@/lib/fotos', './gestao-actions'] });
    const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({ voltar: '/admin/lojas?tipo=loja' }) }));
    assert.deepEqual(acesso, [tela === 'nova' ? 'admin' : 'super']);
    assert.match(html, /href="\/admin\/lojas\?tipo=loja"/);
    assert.match(html, /min-h-acao/);
    assert.doesNotMatch(html, /<details [^>]*open=""/);
    const visivel = html.replace(/<details[^]*?<\/details>/g, '');
    for (const campo of ['nome', 'slug', 'microrregiao_id', 'cidade']) assert.ok(visivel.includes(`name="${campo}"`));
    if (tela === 'nova') {
      assert.match(visivel, /name="dono_id"/);
      assert.match(visivel, /name="motivo"/);
      assert.doesNotMatch(visivel, /name="whatsapp"/);
      assert.match(html, /name="whatsapp"/);
    } else assert.doesNotMatch(html, /name="dono_id"/);
  }
});
