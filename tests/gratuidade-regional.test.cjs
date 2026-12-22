const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const { duracaoGratuita, fimEm90Dias } = carregar('src/lib/admin/gratuidade.ts');
const id = 'b35c8035-b0b7-4769-a420-499c7b7d08b2';
const periodo = { regiao: id, plano: 'vitrine', inicio: '2096-01-01', fim: '2096-03-30', acao: 'ativar', confirmar: 'on' };

test('período inclui os dois dias, ano bissexto e fim de ano', () => {
  for (const [inicio, fim] of [['2096-01-01', '2096-03-30'], ['2097-01-01', '2097-03-31'], ['2096-12-31', '2097-03-30']]) {
    assert.equal(fimEm90Dias(inicio), fim);
    assert.equal(duracaoGratuita(inicio, fim), 90);
  }
  assert.equal(duracaoGratuita(periodo.inicio, periodo.inicio), 1);
  assert.equal(duracaoGratuita('2097-02-29', '2097-03-03'), 0);
  assert.equal(duracaoGratuita(periodo.fim, periodo.inicio), 0);
  assert.equal(fimEm90Dias(''), '');
});

function salvar(master, error) {
  const rpc = [], rotas = [];
  const { salvarGratuidade } = carregar('src/app/admin/planos/gratuidade-actions.ts', {
    'next/cache': { revalidatePath: rota => rotas.push(rota) },
    '@/lib/admin/auth': { exigirSuperAdmin: async () => {
      if (!master) throw Error('privado');
      return { supabase: { rpc: async (...args) => { rpc.push(args); return { error }; } } };
    } },
  });
  return { rpc, rotas, enviar: (extra = {}) => {
    const form = new FormData();
    for (const [k,v] of Object.entries({ ...periodo, ...extra })) form.set(k, v);
    return salvarGratuidade(null, form);
  } };
}

test('ação exige administrador principal, período, região e confirmação antes de gravar', async () => {
  const restrita = salvar(false);
  assert.match((await restrita.enviar()).erro, /administrador/);
  assert.equal(restrita.rpc.length, 0);
  const { enviar, rpc } = salvar(true);
  for (const invalidos of [{ regiao: '' }, { plano: ' ' }, { acao: 'outro' }, { confirmar: '' },
    { inicio: '2096-02-31' }, { inicio: '2097-01-01' }, { inicio: '2020-01-01', fim: '2020-03-01' }]) {
    assert.ok((await enviar(invalidos)).erro);
  }
  assert.deepEqual(rpc, []);
});

test('configurar e pausar não iniciam cobrança nem alteram outras regiões', async () => {
  const { enviar, rpc, rotas } = salvar(true);
  assert.match((await enviar()).ok, /agendada/);
  assert.match((await enviar({ acao: 'pausar' })).ok, /pausada/);
  assert.deepEqual(rpc, [true,false].map(p_ativa => ['configurar_gratuidade', {
    p_regiao:id, p_inicio:periodo.inicio, p_fim:periodo.fim, p_plano:'vitrine', p_ativa,
  }]));
  assert.ok(rotas.includes('/planos') && rotas.includes('/minha-conta'));
  const erro = salvar(true, { code: 'XX000', message: 'Detalhe interno' });
  assert.doesNotMatch((await erro.enviar()).erro, /interno/);
  assert.equal(erro.rotas.length, 0);
});

test('consulta pública usa a praça selecionada com acesso anônimo, confirmação da conta é pelo servidor', async () => {
  const log = [];
  const db = {
    from(t) { log.push(t); return this; }, select() { return this; },
    eq(k,v) { log.push([k,v]); return this; },
    rpc(...args) { log.push(args); return this; },
    maybeSingle: async () => ({ data: null, error: null }),
  };
  const { gratuidadeRegional, minhaGratuidade } = carregar('src/lib/dados/gratuidade.ts', {
    '@/lib/supabase/server': { createClient: async arg => { log.push(arg); return db; } },
  });
  assert.equal(await gratuidadeRegional(id), null);
  assert.equal(await minhaGratuidade(), null);
  assert.deepEqual(log, ['publico', 'campanhas_gratuidade', ['microrregiao_id',id], ['ativa',true], undefined, ['minha_gratuidade']]);
  db.maybeSingle = async () => ({ error: { code: 'XX000' } });
  await assert.rejects(minhaGratuidade, /gratuidade/);
});
