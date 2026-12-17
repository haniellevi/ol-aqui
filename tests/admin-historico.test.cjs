const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const regiao = '91100000-0000-4000-a000-000000000001';
const { Estatisticas } = carregar('src/app/admin/estatisticas.tsx', {
  '@/lib/admin/relatorios': { hojeFortaleza: () => '2026-03-12' },
});
const linha = {
  primeiro_ano: 2024, anuncios_no_ar: 12, anuncios_publicados: 6, usuarios_cadastrados: 98, usuarios_novos: 3,
  clientes_radar_atendidos: 4, pedidos_criados: 8, pedidos_com_proposta: 2, contatos_solicitados: 1,
  propostas_total: 17, propostas_com_valor: 14, propostas_centavos: '90071992547409931',
  receita_centavos: 16345, receita_planos_centavos: 10000, receita_avulsos_centavos: 345, receita_destaques_centavos: 6000,
  recebimentos_sem_origem: 2, recebimentos_sem_origem_centavos: 3500,
};

async function consultar(params, erro) {
  const chamadas = [];
  const supabase = {
    from(tabela) {
      if (tabela === 'microrregioes') return { select: () => ({ order: () => ({ data: [{ id: regiao, nome: 'Região local' }], error: erro === tabela }) }) };
      assert.equal(tabela, 'vitrines_lojas');
      return { select: () => ({ eq() { return this; }, count: 9, error: erro === tabela }) };
    },
    rpc(nome, args) {
      assert.equal(nome, 'admin_estatisticas');
      chamadas.push(args);
      return { data: [linha], error: erro === nome };
    },
  };
  const html = renderToStaticMarkup(await Estatisticas({ params, supabase }));
  return { chamadas, html };
}

test('histórico preserva filtros válidos, recebimentos separados e ofertas com precisão em centavos', async () => {
  const { html, chamadas } = await consultar({ regiao, periodo: 'mes', ano: '2025', mes: '10' });
  assert.deepEqual(chamadas, [{ p_periodo: 'mes', p_referencia: '2025-10-01', p_regiao: regiao }]);
  assert.match(html, /Região local · outubro de 2025/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /R\$\s163,45/);
  assert.match(html, /R\$\s900\.719\.925\.474\.099,31/);
  assert.match(html, /Recebimentos a conferir[\s\S]*35,00[\s\S]*fora do total/);
  assert.match(html, /Sem valor informado<\/dt><dd[^>]*>3<\/dd>/);
});

test('ano e histórico completo omitem os seletores sem uso', async () => {
  for (const periodo of ['ano', 'historico']) {
    const { html, chamadas } = await consultar({ periodo, ano: '2025' });
    assert.doesNotMatch(html, /name="mes"/);
    assert.equal(html.includes('name="ano"'), periodo === 'ano');
    assert.equal(chamadas[0].p_referencia, periodo === 'ano' ? '2025-01-01' : null);
  }
});

test('falhas de consulta e região inválida oferecem recuperação sem inventar totais', async () => {
  const invalida = await consultar({ regiao: 'inválida' });
  assert.deepEqual(invalida.chamadas, []);
  assert.match(invalida.html, /aria-expanded="true"/);
  assert.match(invalida.html, /Região inválida/);
  const falha = await consultar({}, 'admin_estatisticas');
  assert.match(falha.html, /aria-expanded="true"/);
  assert.doesNotMatch(falha.html, /Total recebido/);
  const parcial = await consultar({}, 'vitrines_lojas');
  assert.match(parcial.html, /Indisponível/);
  assert.match(parcial.html, /Total recebido/);
  const regioes = await consultar({ regiao, ano: '2024', mes: '9' }, 'microrregioes');
  assert.ok(regioes.html.includes('href="/admin?periodo=mes&amp;regiao=' + regiao + '&amp;ano=2024&amp;mes=9"'));
});
