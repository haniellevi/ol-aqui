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

// A lista de tipos mais nova: o Mercado Premiado trocou a tabela e a função para incluir o tipo dele.
const ultimaLista = fs.readFileSync('supabase/migrations/20270102020000_premiado_acoes.sql', 'utf8');

test('a lista de tipos do código é a mesma do banco (tabela e função de registro)', () => {
  const { TIPOS_FALHA } = carregarFalhas(clienteFalso());
  const listasNoBanco = [...ultimaLista.matchAll(/(?:tipo|p_tipo) (?:not )?in \(([^)]*)\)/g)].map((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]));
  assert.equal(listasNoBanco.length, 2);
  for (const lista of listasNoBanco) assert.deepEqual([...lista].sort(), [...TIPOS_FALHA].sort());
  assert.equal(TIPOS_FALHA.length, 16);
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

test('o mesmo tipo de evento não grava de novo dentro de um minuto, e a quantidade soma no próximo registro', async () => {
  const cliente = clienteFalso();
  const falhas = carregarFalhas(cliente);
  const relogio = Date.now;
  let agora = 1_000_000;
  Date.now = () => agora;
  try {
    await falhas.registrarFalha('cobranca_webhook');
    agora += 10_000;
    await falhas.registrarFalha('cobranca_webhook', 1);
    agora += 10_000;
    await falhas.registrarFalha('cobranca_webhook', 3);
    await falhas.registrarFalha('erro_tela');
    agora += 61_000;
    await falhas.registrarFalha('cobranca_webhook', 2);
  } finally {
    Date.now = relogio;
  }
  assert.deepEqual(cliente.chamadas.map((c) => [c.args.p_tipo, c.args.p_quantidade]), [['cobranca_webhook', 1], ['erro_tela', 1], ['cobranca_webhook', 6]]);
});

test('o mesmo tipo dentro de um minuto não grava duas vezes seguidas', async () => {
  const cliente = clienteFalso();
  const falhas = carregarFalhas(cliente);
  await falhas.registrarFalha('medicao');
  await falhas.registrarFalha('medicao');
  assert.deepEqual(cliente.chamadas.map((c) => c.args.p_tipo), ['medicao']);
});

test('situação atual (estado) não é barrada pelo intervalo, porque grava o valor do momento', async () => {
  const cliente = clienteFalso();
  const falhas = carregarFalhas(cliente);
  await falhas.registrarFalha('whatsapp_incerta', 1, true);
  await falhas.registrarFalha('whatsapp_incerta', 0, true);
  assert.equal(cliente.chamadas.length, 2);
});

const cabecalhos = (ip) => ({ headers: async () => ({ get: (nome) => (nome === 'x-forwarded-for' ? ip : null) }) });

test('erro de tela e de página global só aceitam os dois tipos de tela', async () => {
  const anotados = [];
  const acoes = carregar('src/lib/falhas-acoes.ts', { 'next/headers': cabecalhos('10.0.0.1'), '@/lib/falhas': { registrarFalha: async (tipo) => { anotados.push(tipo); } } });
  await acoes.registrarErroTela('erro_tela');
  await acoes.registrarErroTela('erro_pagina_global');
  await acoes.registrarErroTela('cobranca_webhook');
  assert.deepEqual(anotados, ['erro_tela', 'erro_pagina_global']);
});

test('um mesmo endereço só anota uns poucos erros de tela por minuto; o resto é descartado', async () => {
  const anotados = [];
  let ip = '10.0.0.9';
  const acoes = carregar('src/lib/falhas-acoes.ts', { 'next/headers': { headers: async () => ({ get: (nome) => (nome === 'x-forwarded-for' ? ip : null) }) }, '@/lib/falhas': { registrarFalha: async (tipo) => { anotados.push(tipo); } } });
  for (let i = 0; i < 50; i++) await acoes.registrarErroTela('erro_tela');
  assert.ok(anotados.length > 0 && anotados.length <= 10, `anotou ${anotados.length}`);
  ip = '10.0.0.10';
  const antes = anotados.length;
  await acoes.registrarErroTela('erro_tela');
  assert.equal(anotados.length, antes + 1, 'outro endereço não é barrado pelo primeiro');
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
  const { tarefasDeHoje } = carregar('src/lib/admin/hoje.ts', { '@supabase/supabase-js': {} });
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

// Rotas e rotinas: a falha vai para o registro e a resposta HTTP fica igual à de antes.
const respostaJson = { NextResponse: { json: (corpo, init) => ({ corpo, status: init?.status ?? 200 }) } };
const quebra = async () => { throw new Error('banco fora'); };
function registroDeFalhas() {
  const tipos = [];
  return { tipos, registrarFalha: async (tipo, quantidade = 1) => { tipos.push([tipo, quantidade]); } };
}

test('aviso do Asaas que o banco recusa responde 500 igual e registra cobranca_webhook', async () => {
  const registro = registroDeFalhas();
  const rota = carregar('src/app/api/asaas/webhook/route.ts', {
    'next/server': respostaJson,
    '@/lib/ambiente': { travasDeCobrancaLigadas: () => false },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async () => ({ error: { message: 'offline' } }) }) },
    '@/lib/asaas': { ambienteAsaas: async () => 'sandbox', apagarCobranca: async () => {}, asaasConfigurado: () => false, cobrancaNoAmbiente: async () => true, tokenWebhookConfere: () => true },
    '@/lib/falhas': registro,
  });
  const req = { headers: { get: () => 'token' }, json: async () => ({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1' } }) };
  assert.equal((await rota.POST(req)).status, 500);
  assert.deepEqual(registro.tipos, [['cobranca_webhook', 1]]);
});

test('aviso do Asaas com banco fora do ar responde 503 igual e registra cobranca_webhook; aviso bom não registra', async () => {
  const registro = registroDeFalhas();
  const base = {
    'next/server': respostaJson,
    '@/lib/ambiente': { travasDeCobrancaLigadas: () => false },
    '@/lib/asaas': { ambienteAsaas: async () => 'sandbox', apagarCobranca: async () => {}, asaasConfigurado: () => false, cobrancaNoAmbiente: async () => true, tokenWebhookConfere: () => true },
    '@/lib/falhas': registro,
  };
  const semBanco = carregar('src/app/api/asaas/webhook/route.ts', { ...base, '@/lib/supabase/admin': { supabaseAdmin() { throw new Error('sem chave'); } } });
  const req = { headers: { get: () => 'token' }, json: async () => ({ event: 'PAYMENT_RECEIVED', payment: { id: 'pay_1' } }) };
  assert.equal((await semBanco.POST(req)).status, 503);
  assert.deepEqual(registro.tipos, [['cobranca_webhook', 1]]);
  const bom = carregar('src/app/api/asaas/webhook/route.ts', { ...base, '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async () => ({ error: null }) }) } });
  assert.equal((await bom.POST(req)).status, 200);
  assert.equal(registro.tipos.length, 1);
});

test('webhook do WhatsApp que o banco recusa responde 503 igual e registra whatsapp_webhook', async () => {
  const registro = registroDeFalhas();
  const { POST } = carregar('src/app/api/whatsapp/evolution/route.ts', {
    'next/server': respostaJson,
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async () => ({ error: { code: 'XX000' } }) }) },
    '@/lib/whatsapp/evolution': {
      cabecalhoEvolutionConfere: () => true,
      pedidoDeMensagem: () => ({ numero: '5589999910001', intencao: 'duvida', hash: 'h' }),
      saidaSemNumeroLegivel: () => false,
      segredoEvolution: () => 'segredo-de-teste-com-mais-de-32-caracteres',
    },
    '@/lib/falhas': registro,
  });
  assert.equal((await POST({ headers: { get: () => 'x' }, json: async () => ({}) })).status, 503);
  assert.deepEqual(registro.tipos, [['whatsapp_webhook', 1]]);
});

test('webhook de conta que falha ao buscar o usuário responde 500 igual e registra webhook_conta', async () => {
  const registro = registroDeFalhas();
  const mocks = (buscar) => ({
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { getUser: buscar } }) },
    '@clerk/nextjs/webhooks': { verifyWebhook: async () => ({ type: 'user.updated', data: { id: 'user_1' } }) },
    '@/lib/perfil': { sincronizarPerfil: async () => {} },
    '@/lib/conta-exclusao': { apagarConta: async () => {} },
    '@/lib/falhas': registro,
  });
  const falhou = await carregar('src/app/api/webhooks/clerk/route.ts', mocks(quebra)).POST({});
  assert.equal(falhou.status, 500);
  assert.deepEqual(registro.tipos, [['webhook_conta', 1]]);
  const deuCerto = await carregar('src/app/api/webhooks/clerk/route.ts', mocks(async () => ({ id: 'user_1' }))).POST({});
  assert.equal(deuCerto.status, 200);
  assert.equal(registro.tipos.length, 1);
});

test('rotinas do banco que respondem com erro registram rotina_respondeu_erro e seguem com 503', async () => {
  const segredo = 'segredo-de-teste-com-mais-de-32-caracteres';
  const antes = process.env.LIMPEZA_SECRET;
  process.env.LIMPEZA_SECRET = segredo;
  try {
    const rotas = [
      ['src/app/api/interno/categorizacao/route.ts', 'processarFilaCategorizacao'],
      ['src/app/api/interno/moderacao/route.ts', 'processarFilaModeracao'],
      ['src/app/api/interno/radar-novidades/route.ts', 'processarNovidades'],
      ['src/app/api/interno/verificacao-loja/route.ts', 'processarFilaVerificacao'],
      ['src/app/api/interno/verificacao-loja-reconferir/route.ts', 'reconferirLojas'],
      ['src/app/api/interno/limpeza/route.ts', 'executarLimpeza'],
    ];
    const modulos = {
      'next/server': respostaJson,
      '@/lib/moderacao-ia': { segredoModeracaoConfere: () => true, processarFilaModeracao: quebra },
      '@/lib/categorizacao-ia': { processarFilaCategorizacao: quebra },
      '@/lib/radar-ia/novidades': { processarNovidades: quebra },
      '@/lib/verificacao-loja/fila': { processarFilaVerificacao: quebra },
      '@/lib/verificacao-loja/reconferir': { reconferirLojas: quebra },
      '@/lib/limpeza': { executarLimpeza: quebra },
      '@/lib/loja-ia/processar': { processarFilaLojaIa: quebra },
    };
    for (const [arquivo] of rotas) {
      const registro = registroDeFalhas();
      const { POST } = carregar(arquivo, { ...modulos, '@/lib/falhas': registro }, { opcionais: ['@/lib/radar-ia/novidades', '@/lib/verificacao-loja/fila', '@/lib/verificacao-loja/reconferir', '@/lib/limpeza', '@/lib/loja-ia/processar', '@/lib/categorizacao-ia', '@/lib/moderacao-ia'] });
      const r = await POST({ headers: { get: () => `Bearer ${segredo}` } });
      assert.equal(r.status, 503, arquivo);
      assert.deepEqual(registro.tipos, [['rotina_respondeu_erro', 1]], arquivo);
    }
  } finally {
    if (antes === undefined) delete process.env.LIMPEZA_SECRET; else process.env.LIMPEZA_SECRET = antes;
  }
});

test('rotina de loja com IA que termina com erro responde 503 e registra rotina_respondeu_erro; sem erro não registra', async () => {
  const registro = registroDeFalhas();
  const modulos = (erros) => ({
    'next/server': respostaJson,
    '@/lib/moderacao-ia': { segredoModeracaoConfere: () => true },
    '@/lib/loja-ia/processar': { processarFilaLojaIa: async () => ({ erros, processadas: 2 }) },
    '@/lib/falhas': registro,
  });
  const comErro = await carregar('src/app/api/interno/loja-ia/route.ts', modulos(1)).POST({ headers: { get: () => 'x' } });
  assert.equal(comErro.status, 503);
  const semErro = await carregar('src/app/api/interno/loja-ia/route.ts', modulos(0)).POST({ headers: { get: () => 'x' } });
  assert.equal(semErro.status, 200);
  assert.deepEqual(registro.tipos, [['rotina_respondeu_erro', 1]]);
});

test('fila do WhatsApp que não consegue ler a fila responde 503 igual e registra rotina_respondeu_erro', async () => {
  const registro = registroDeFalhas();
  const { POST } = carregar('src/app/api/interno/whatsapp-fila/route.ts', {
    'next/server': respostaJson,
    'node:timers/promises': { setTimeout: async () => {} },
    '@/lib/formato': { SITE: 'https://mercadodaregiao.test' },
    '@/lib/moderacao-ia': { segredoModeracaoConfere: () => true },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async () => ({ data: null, error: { message: 'offline' } }) }) },
    '@/lib/whatsapp/envio': { configuracaoEnvio: () => ({}), enviarTexto: async () => 'enviado' },
    '@/lib/falhas': registro,
  });
  assert.equal((await POST({ headers: { get: () => 'x' } })).status, 503);
  assert.deepEqual(registro.tipos, [['rotina_respondeu_erro', 1]]);
});

test('limpeza: item que falha entra no registro como limpeza_lixeira, e o resultado segue igual', async () => {
  const registro = registroDeFalhas();
  const db = {
    rpc: async (nome, args) => {
      if (nome === 'limpeza_pendente') return { data: { contas: [], lojas: ['loja_1', 'loja_2'], anuncios: [] }, error: null };
      if (nome === 'purgar_loja') return args.p_loja === 'loja_1' ? { error: { message: 'falhou' } } : { error: null };
      return { error: null };
    },
  };
  const { executarLimpeza } = carregar('src/lib/limpeza.ts', {
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { deleteUser: async () => {} } }) },
    '@/lib/supabase/admin': { supabaseAdmin: () => db },
    '@/lib/conta-exclusao': { apagarConta: async () => {}, limparFilaArquivos: async () => {} },
    '@/lib/falhas': registro,
  });
  assert.deepEqual(await executarLimpeza(), { contas: 0, lojas: 1, anuncios: 0, falhas: 1 });
  assert.deepEqual(registro.tipos, [['limpeza_lixeira', 1]]);
});

test('limpeza sem falha não registra nada', async () => {
  const registro = registroDeFalhas();
  const db = { rpc: async (nome) => (nome === 'limpeza_pendente' ? { data: { contas: [], lojas: ['loja_1'], anuncios: [] }, error: null } : { error: null }) };
  const { executarLimpeza } = carregar('src/lib/limpeza.ts', {
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { deleteUser: async () => {} } }) },
    '@/lib/supabase/admin': { supabaseAdmin: () => db },
    '@/lib/conta-exclusao': { apagarConta: async () => {}, limparFilaArquivos: async () => {} },
    '@/lib/falhas': registro,
  });
  assert.equal((await executarLimpeza()).falhas, 0);
  assert.deepEqual(registro.tipos, []);
});

test('limpeza grava cada execução (quantidade e falhas) e também a que termina antes de começar', async () => {
  const gravadas = [];
  const db = {
    rpc: async (nome, args) => {
      if (nome === 'registrar_limpeza') gravadas.push(args);
      if (nome === 'limpeza_pendente') return { data: { contas: [], lojas: ['loja_1', 'loja_2'], anuncios: ['anuncio_1'] }, error: null };
      if (nome === 'purgar_loja') return args.p_loja === 'loja_1' ? { error: { message: 'falhou' } } : { error: null };
      return { error: null };
    },
  };
  const modulos = {
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { deleteUser: async () => {} } }) },
    '@/lib/supabase/admin': { supabaseAdmin: () => db },
    '@/lib/conta-exclusao': { apagarConta: async () => {}, limparFilaArquivos: async () => {} },
    '@/lib/falhas': registroDeFalhas(),
  };
  const { executarLimpeza } = carregar('src/lib/limpeza.ts', modulos);
  await executarLimpeza();
  assert.deepEqual(gravadas, [{ p_quantidade: 2, p_falhas: 1 }]);

  const fila = { rpc: async (nome, args) => {
    if (nome === 'registrar_limpeza') gravadas.push(args);
    return nome === 'limpeza_pendente' ? { data: null, error: { message: 'offline' } } : { error: null };
  } };
  const { executarLimpeza: outra } = carregar('src/lib/limpeza.ts', { ...modulos, '@/lib/supabase/admin': { supabaseAdmin: () => fila } });
  await assert.rejects(outra());
  assert.deepEqual(gravadas[1], { p_quantidade: 0, p_falhas: 1 });
});

test('limpeza: se gravar a execução falhar, a limpeza devolve o mesmo resultado', async () => {
  const db = {
    rpc: async (nome) => {
      if (nome === 'limpeza_pendente') return { data: { contas: [], lojas: ['loja_1'], anuncios: [] }, error: null };
      if (nome === 'registrar_limpeza') throw new Error('banco caiu');
      return { error: null };
    },
  };
  const { executarLimpeza } = carregar('src/lib/limpeza.ts', {
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { deleteUser: async () => {} } }) },
    '@/lib/supabase/admin': { supabaseAdmin: () => db },
    '@/lib/conta-exclusao': { apagarConta: async () => {}, limparFilaArquivos: async () => {} },
    '@/lib/falhas': registroDeFalhas(),
  });
  assert.deepEqual(await executarLimpeza(), { contas: 0, lojas: 1, anuncios: 0, falhas: 0 });
});

test('Hoje mostra a última execução da limpeza, ou avisa que ainda não há registro', async () => {
  const { tarefasDeHoje } = carregar('src/lib/admin/hoje.ts', { '@supabase/supabase-js': {} });
  const agora = new Date('2026-12-27T15:00:00Z');
  const com = await tarefasDeHoje(bancoHoje({ rpc: { admin_ultima_limpeza: { data: [{ executado_em: '2026-12-27T04:00:00Z', quantidade: 3, falhas: 1 }], error: null } } }), agora);
  assert.deepEqual(com.ultimaLimpeza, { executado_em: '2026-12-27T04:00:00Z', quantidade: 3, falhas: 1 });
  assert.equal(com.ultimaLimpezaErro, false);
  const sem = await tarefasDeHoje(bancoHoje(), agora);
  assert.equal(sem.ultimaLimpeza, null);
  const quebrada = await tarefasDeHoje(bancoHoje({ rpc: { admin_ultima_limpeza: { data: null, error: { message: 'offline' } } } }), agora);
  assert.equal(quebrada.ultimaLimpezaErro, true);
  assert.equal(quebrada.ultimaLimpeza, null);
  assert.match(fs.readFileSync('src/app/admin/hoje/page.tsx', 'utf8'), /Última limpeza/);
});

test('Hoje: falha de situação vem marcada, e falha de evento não', async () => {
  const { tarefasDeHoje } = carregar('src/lib/admin/hoje.ts', { '@supabase/supabase-js': {} });
  const agora = new Date('2026-12-27T15:00:00Z');
  const r = await tarefasDeHoje(bancoHoje({ rpc: {
    admin_falhas_abertas: { data: [
      { tipo: 'whatsapp_incerta', dia: '2026-12-27', contagem: 2, primeira_vez: '2026-12-27T10:00:00Z', ultima_vez: '2026-12-27T14:00:00Z' },
      { tipo: 'cobranca_webhook', dia: '2026-12-27', contagem: 1, primeira_vez: '2026-12-27T10:00:00Z', ultima_vez: '2026-12-27T13:00:00Z' },
    ], error: null },
  } }), agora);
  assert.deepEqual(r.falhasAbertas.map((f) => f.situacao), [true, false]);
});

test('Hoje: se a consulta da última checagem falhar, diz que não deu para saber em vez de dizer que nunca houve', async () => {
  const { tarefasDeHoje } = carregar('src/lib/admin/hoje.ts', { '@supabase/supabase-js': {} });
  const agora = new Date('2026-12-27T15:00:00Z');
  const r = await tarefasDeHoje(bancoHoje({ rpc: { admin_falhas_checagem: { data: null, error: { message: 'offline' } } } }), agora);
  assert.equal(r.ultimaChecagemErro, true);
  assert.equal(r.ultimaChecagem, null);
  const ok = await tarefasDeHoje(bancoHoje({ rpc: { admin_falhas_checagem: { data: null, error: null } } }), agora);
  assert.equal(ok.ultimaChecagemErro, false);
});

test('o cartão mostra o não sei da checagem e explica a falha de situação ao lado de Marcar como resolvida', () => {
  const pagina = fs.readFileSync('src/app/admin/hoje/page.tsx', 'utf8');
  assert.match(pagina, /Não deu para saber quando foi a última checagem/);
  assert.match(pagina, /ultimaChecagemErro/);
  const botoes = fs.readFileSync('src/app/admin/hoje/botoes.tsx', 'utf8');
  assert.match(botoes, /volta sozinha enquanto o problema existir/);
  assert.match(pagina, /situacao=\{f\.situacao\}/);
});

test('tipos de situação são todos tipos conhecidos e incluem as checagens de hora em hora', () => {
  const { TIPOS_FALHA, TIPOS_SITUACAO } = carregarFalhas(clienteFalso());
  for (const t of TIPOS_SITUACAO) assert.ok(TIPOS_FALHA.includes(t), t);
  for (const t of ['rotina_nao_rodou', 'whatsapp_incerta', 'whatsapp_travada', 'limpeza_documento_pf', 'limpeza_lixeira']) assert.ok(TIPOS_SITUACAO.includes(t), t);
  assert.ok(!TIPOS_SITUACAO.includes('cobranca_webhook'));
});

test('a tela de erro geral usa "Tentar de novo", letra de 16 px e botão de 44 px, sem classes do site', () => {
  const g = fs.readFileSync('src/app/global-error.tsx', 'utf8');
  assert.match(g, /Tentar de novo/);
  assert.doesNotMatch(g, /Tentar novamente/);
  assert.match(g, /fontSize: "1rem"/);
  assert.match(g, /minHeight: "2\.75rem"/);
  assert.doesNotMatch(g, /className=/);
});

test('a chave de horas do banco fica no grupo "falhas" (minúsculo, como os outros)', () => {
  assert.match(migracao, /'falhas\.rotina_sem_rodar_horas', '48'::jsonb,[\s\S]*?'falhas', false\)/);
  assert.doesNotMatch(migracao, /'Falhas'/);
});

test('o banco liga o registro nas funções que engoliam erro: funil e documento PF', () => {
  const funil = migracao.match(/funil_loja_cadastrada|funil_loja_pagou/g);
  assert.ok(funil, 'migração não recria o funil');
  assert.match(migracao, /registrar_falha\('funil'/);
  assert.match(migracao, /registrar_falha\('limpeza_documento_pf'/);
  assert.match(migracao, /registrar_falha\('whatsapp_travada'/);
});
