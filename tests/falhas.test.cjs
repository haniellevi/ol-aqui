const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { carregar } = require('./carregar.cjs');

// Cliente falso do banco: registra cada chamada de rpc. `resposta` pode ser um valor ou uma função que recebe o sinal de cancelamento.
function clienteFalso(resposta = { data: null, error: null }) {
  const chamadas = [];
  return {
    chamadas,
    rpc(nome, args) {
      const chamada = { nome, args, sinal: null };
      chamadas.push(chamada);
      return {
        abortSignal(sinal) {
          chamada.sinal = sinal;
          return typeof resposta === 'function' ? resposta(sinal) : Promise.resolve(resposta);
        },
      };
    },
  };
}

function carregarFalhas(cliente) {
  return carregar('src/lib/falhas.ts', { '@/lib/supabase/admin': { supabaseAdmin: () => cliente } });
}

const migracao = fs.readFileSync('supabase/migrations/20261227030000_falhas_sistema.sql', 'utf8');

test('a lista de tipos do código é a mesma do banco (tabela e função de registro)', () => {
  const { TIPOS_FALHA } = carregarFalhas(clienteFalso());
  const listasNoBanco = [...migracao.matchAll(/(?:tipo|p_tipo) (?:not )?in \(([^)]*)\)/g)].map((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]));
  assert.equal(listasNoBanco.length, 2);
  for (const lista of listasNoBanco) assert.deepEqual([...lista].sort(), [...TIPOS_FALHA].sort());
  assert.equal(TIPOS_FALHA.length, 15);
});

test('registrar falha manda o tipo ao banco pela função única, com quantidade e estado', async () => {
  const cliente = clienteFalso();
  await carregarFalhas(cliente).registrarFalha('leitura_banco', 2, true);
  assert.equal(cliente.chamadas.length, 1);
  assert.equal(cliente.chamadas[0].nome, 'registrar_falha');
  assert.deepEqual(cliente.chamadas[0].args, { p_tipo: 'leitura_banco', p_quantidade: 2, p_estado: true });
});

test('tipo fora da lista não chega ao banco', async () => {
  const cliente = clienteFalso();
  await carregarFalhas(cliente).registrarFalha('tipo_inventado');
  assert.equal(cliente.chamadas.length, 0);
});

test('registrar falha nunca lança, mesmo quando o banco responde com erro ou o cliente não monta', async () => {
  const comErro = clienteFalso({ data: null, error: { message: 'offline' } });
  await carregarFalhas(comErro).registrarFalha('medicao');
  const semCliente = carregar('src/lib/falhas.ts', { '@/lib/supabase/admin': { supabaseAdmin() { throw new Error('Falta a chave'); } } });
  await semCliente.registrarFalha('medicao');
  const rejeita = clienteFalso(() => Promise.reject(new Error('rede caiu')));
  await carregarFalhas(rejeita).registrarFalha('medicao');
  assert.ok(true);
});

test('registrar falha corta a espera do banco em poucos segundos', async () => {
  const travado = clienteFalso((sinal) => new Promise((_, rejeita) => sinal.addEventListener('abort', () => rejeita(sinal.reason))));
  const inicio = Date.now();
  await carregarFalhas(travado).registrarFalha('funil');
  const gasto = Date.now() - inicio;
  assert.ok(gasto < 3500, `levou ${gasto} ms`);
  assert.ok(travado.chamadas[0].sinal, 'a chamada não recebeu limite de tempo');
});

test('o mesmo tipo de evento não grava mais de uma vez por minuto no mesmo processo', async () => {
  const cliente = clienteFalso();
  const falhas = carregarFalhas(cliente);
  await falhas.registrarFalha('medicao');
  await falhas.registrarFalha('medicao');
  await falhas.registrarFalha('erro_tela');
  assert.deepEqual(cliente.chamadas.map((c) => c.args.p_tipo), ['medicao', 'erro_tela']);
});

test('situação atual (estado) não é barrada pelo intervalo, porque grava o valor do momento', async () => {
  const cliente = clienteFalso();
  const falhas = carregarFalhas(cliente);
  await falhas.registrarFalha('whatsapp_incerta', 1, true);
  await falhas.registrarFalha('whatsapp_incerta', 0, true);
  assert.equal(cliente.chamadas.length, 2);
});

test('erro de tela e de página global só aceitam os dois tipos de tela', async () => {
  const cliente = clienteFalso();
  const acoes = carregar('src/lib/falhas-acoes.ts', { '@/lib/supabase/admin': { supabaseAdmin: () => cliente } });
  await acoes.registrarErroTela('erro_tela');
  await acoes.registrarErroTela('erro_pagina_global');
  await acoes.registrarErroTela('cobranca_webhook');
  assert.deepEqual(cliente.chamadas.map((c) => c.args.p_tipo), ['erro_tela', 'erro_pagina_global']);
});

test('a página de erro e a página global registram a falha sem deixar a tela cair', () => {
  const erro = fs.readFileSync('src/app/error.tsx', 'utf8');
  assert.match(erro, /registrarErroTela\(["']erro_tela["']\)/);
  assert.match(erro, /console\.error/);
  const global = fs.readFileSync('src/app/global-error.tsx', 'utf8');
  assert.match(global, /^"use client";/);
  assert.match(global, /<html lang="pt-BR">/);
  assert.match(global, /<body/);
  assert.match(global, /registrarErroTela\(["']erro_pagina_global["']\)/);
  assert.match(global, /reset\(\)/);
  assert.doesNotMatch(global, /Carregando/);
});

test('leitura que falha no seguro registra leitura_banco e devolve o padrão', async () => {
  const registros = [];
  const seguro = carregar('src/lib/dados/seguro.ts', {
    'next/navigation': { unstable_rethrow() {} },
    '@/lib/falhas': { registrarFalha: async (tipo, q, e) => { registros.push([tipo, q, e]); } },
  }).seguro;
  assert.equal(await seguro(async () => { throw new Error('banco fora'); }, 'padrao'), 'padrao');
  assert.deepEqual(registros.map((r) => r[0]), ['leitura_banco']);
  assert.equal(await seguro(async () => 'ok', 'padrao'), 'ok');
  assert.equal(registros.length, 1, 'leitura certa não pode registrar falha');
});

test('se registrar a falha também falhar, o seguro ainda devolve o padrão', async () => {
  const seguro = carregar('src/lib/dados/seguro.ts', {
    'next/navigation': { unstable_rethrow() {} },
    '@/lib/falhas': { registrarFalha: async () => { throw new Error('registro caiu'); } },
  }).seguro;
  assert.equal(await seguro(async () => { throw new Error('banco fora'); }, 'padrao'), 'padrao');
});

test('Início protege região, categorias e anúncios com seguro e mostra aviso com Tentar de novo', () => {
  const inicio = fs.readFileSync('src/app/(publico)/page.tsx', 'utf8');
  assert.match(inicio, /import \{ seguro \} from "@\/lib\/dados\/seguro"/);
  assert.match(inicio, /seguro\(regiaoAtual, undefined\)/);
  assert.match(inicio, /seguro\(\(\) => listarCategorias\(["']menu["']\), null\)/);
  assert.match(inicio, /seguro\(\(\) => anunciosCatalogo\(/);
  assert.match(inicio, /seguro\(\(\) => buscarAnuncios\(/);
  assert.match(inicio, /Tentar de novo/);
  assert.doesNotMatch(inicio, /Carregando/);
});

// Banco falso para a tela Hoje (mesmos métodos de tests/hoje.test.cjs).
function bancoHoje({ rpc = {} } = {}) {
  return {
    rpc: async (nome) => (nome in rpc ? rpc[nome] : { data: [], error: null }),
    from() {
      const q = {
        select() { return q; }, order() { return q; }, limit() { return q; }, eq() { return q; }, is() { return q; },
        gt() { return q; }, lt() { return q; }, gte() { return q; }, lte() { return q; }, in() { return q; }, not() { return q; },
        then(resolve) { return resolve({ data: [], error: null, count: 0 }); },
      };
      return q;
    },
  };
}

test('Hoje lista as falhas abertas e avisa quando a consulta delas falha', async () => {
  const { tarefasDeHoje } = carregar('src/lib/admin/hoje.ts');
  const agora = new Date('2026-12-27T15:00:00Z');
  const ok = await tarefasDeHoje(bancoHoje({ rpc: {
    admin_falhas_abertas: { data: [{ tipo: 'medicao', dia: '2026-12-27', contagem: 3, primeira_vez: '2026-12-27T10:00:00Z', ultima_vez: '2026-12-27T14:00:00Z' }], error: null },
    admin_falhas_checagem: { data: '2026-12-27T14:35:00Z', error: null },
  } }), agora);
  assert.equal(ok.falhasAbertas.length, 1);
  assert.equal(ok.falhasAbertas[0].tipo, 'medicao');
  assert.equal(ok.ultimaChecagem, '2026-12-27T14:35:00Z');
  assert.equal(ok.erro, false);

  const quebrada = await tarefasDeHoje(bancoHoje({ rpc: { admin_falhas_abertas: { data: null, error: { message: 'offline' } } } }), agora);
  assert.equal(quebrada.erro, true);
  assert.ok(quebrada.falhas.includes('Falhas'));
  assert.deepEqual(quebrada.falhasAbertas, []);
});

test('a tela Hoje mostra o cartão Falhas abertas e a saída Marcar como resolvida', () => {
  const pagina = fs.readFileSync('src/app/admin/hoje/page.tsx', 'utf8');
  assert.match(pagina, /rotulo="Falhas abertas"/);
  assert.match(pagina, /Última checagem/);
  assert.match(pagina, /BotaoResolverFalha/);
  assert.match(fs.readFileSync('src/app/admin/hoje/botoes.tsx', 'utf8'), /Marcar como resolvida/);
  const acoes = fs.readFileSync('src/app/admin/hoje/acoes-falhas.ts', 'utf8');
  assert.match(acoes, /^"use server";/);
  assert.match(acoes, /exigirTela\("hoje"\)/);
  assert.match(acoes, /admin_resolver_falha/);
});

test('a rota de visita anota medição só quando o banco recusa a gravação', async () => {
  const tipos = [];
  const rota = (erro) => carregar('src/app/api/visita/route.ts', {
    'next/server': { NextResponse: { json: (corpo, opcoes) => ({ corpo, status: opcoes?.status ?? 200 }) } },
    '@/lib/metricas/gate-servidor': { permiteEstatistica: async () => true },
    '@/lib/metricas/contrato': { rotaNeutra: () => '/busca', origemPermitida: () => ({ origem: 'busca' }) },
    '@/lib/metricas/aparicoes': { ehBot: () => false },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async () => ({ error: erro }) }) },
    '@/lib/falhas': { registrarFalha: async (tipo) => { tipos.push(tipo); } },
  });
  const uuid = '00000000-0000-4000-8000-000000000001';
  const req = { headers: { get: () => 'x' }, text: async () => JSON.stringify({ visitante: uuid, sessao: uuid, ocorrencia: uuid, caminho: '/busca' }) };
  const falhou = await rota({ message: 'offline' }).POST(req);
  assert.equal(falhou.status, 500);
  assert.deepEqual(tipos, ['medicao']);
  const deuCerto = await rota(null).POST(req);
  assert.equal(deuCerto.status, 200);
  assert.deepEqual(tipos, ['medicao']);
});
