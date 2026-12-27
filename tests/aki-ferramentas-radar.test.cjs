const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

// Lia: a ferramenta do Radar mostra o pedido, mas não entrega o nome de quem comprou (nem com plano).
const lib = () => carregar('src/lib/aki/ferramentas.ts', { 'next/navigation': {}, '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/headers': {},});

function contexto(acesso) {
  const selects = [];
  const linha = {
    id: 'p1', categoria: 'Casa', titulo: 'Geladeira usada', detalhes: 'duplex', preco_max_centavos: 80000, cidade: 'Corrente',
    urgencia: 'semana', total_propostas: 0, max_propostas: null, criado_em: '2026-12-20', comprador_primeiro_nome: 'Maria', ja_propus: false,
  };
  const consulta = {
    eq() { return consulta; },
    select(colunas) { selects.push(colunas); return consulta; },
    order() { return consulta; },
    limit() { return consulta; },
    then(ok, falha) { return Promise.resolve({ data: [linha], error: null }).then(ok, falha); },
  };
  const db = { rpc: (nome) => (nome === 'radar_feed' ? consulta : Promise.resolve({ data: acesso, error: null })) };
  return {
    selects,
    ctx: { db, userId: 'user_1', regiao: { id: 'r1', slug: 'corrente', nome: 'Corrente' }, cidades: [], cidadePerfil: null,
      rascunhosPermitidos: new Set(), saida: { cartoes: [], acoes: [], usadas: [] }, registrarBuscaVazia: async () => {} },
  };
}

test('Radar da Lia: lista o pedido sem o nome do comprador, mesmo com plano', async () => {
  const { executarFerramenta, FERRAMENTAS } = lib();
  for (const acesso of [true, false]) {
    const { ctx, selects } = contexto(acesso);
    const r = await executarFerramenta('pedidos_radar_da_regiao', {}, ctx);
    const json = JSON.stringify(r);
    assert.match(json, /Geladeira usada/);
    assert.doesNotMatch(json, /Maria/);
    assert.doesNotMatch(json, /comprador/);
    assert.ok(selects.every((colunas) => !/comprador/.test(colunas)), 'a consulta não pede o nome');
  }
  const descricao = FERRAMENTAS.find((f) => f.nome === 'pedidos_radar_da_regiao').descricao;
  assert.doesNotMatch(descricao, /nome do comprador/);
});
