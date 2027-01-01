const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { carregar } = require('./carregar.cjs');

// Mercado Premiado: leitura da Loteria Federal e a rotina que busca o resultado. Nenhum teste acessa a internet:
// as respostas da Caixa são simuladas, no formato conferido em 01/01/2027.

const AGORA = new Date('2027-01-01T12:00:00-03:00');
const { lerExtracao, primeiraExtracaoDepois } = carregar('src/lib/premiado/loteria.ts');
const ler = (json) => lerExtracao(json, AGORA);

/** Uma resposta da Caixa. Os outros quatro prêmios só completam a lista. */
const caixa = (numero, dataApuracao, primeiro, mais = {}) => ({
  numero, dataApuracao, tipoJogo: 'LOTERIA_FEDERAL', listaDezenas: [primeiro, '061234', '004321', '099999', '000001'], ...mais,
});
const REAIS = [
  caixa(6128, '23/12/2026', '033701'),
  caixa(6114, '01/11/2026', '056338'),
  caixa(6113, '28/10/2026', '003296'),
];

// ---------------------------------------------------------------- uma extração

test('lê os três resultados conferidos: 1º prêmio, só os 5 últimos dígitos', () => {
  assert.deepEqual(REAIS.map(ler), [
    { concurso: 6128, data: '2026-12-23', numero: '33701' },
    { concurso: 6114, data: '2026-11-01', numero: '56338' },
    { concurso: 6113, data: '2026-10-28', numero: '03296' },
  ]);
  assert.equal(ler(caixa(6128, '23/12/2026', '000007')).numero, '00007', 'zeros na frente ficam');
  assert.equal(ler({ ...REAIS[0], listaDezenas: ['033701', '000000', '004321', '099999', '000001'] }).numero, '33701', 'um 2º prêmio 00000 é possível');
  const cinco = { ...REAIS[0], listaDezenas: ['33701', '61234', '04321', '99999', '00001'] };
  assert.equal(ler(cinco).numero, '33701', 'sem o zero na frente também serve');
});

test('formato estranho devolve nulo, nunca um número adivinhado', () => {
  const boa = REAIS[0];
  const ruins = {
    'primeiro dígito que não é zero': { ...boa, listaDezenas: ['133701', ...boa.listaDezenas.slice(1)] },
    'dígitos a menos': { ...boa, listaDezenas: ['3701', ...boa.listaDezenas.slice(1)] },
    'dígitos a mais': { ...boa, listaDezenas: ['0033701', ...boa.listaDezenas.slice(1)] },
    'espaço no número': { ...boa, listaDezenas: [' 33701', ...boa.listaDezenas.slice(1)] },
    'número e não texto': { ...boa, listaDezenas: [33701, ...boa.listaDezenas.slice(1)] },
    'lista vazia': { ...boa, listaDezenas: [] },
    'lista pela metade': { ...boa, listaDezenas: ['033701'] },
    'outro prêmio estragado': { ...boa, listaDezenas: ['033701', '061234', '', '099999', '000001'] },
    'todos os prêmios iguais (resultado ainda não preenchido)': { ...boa, listaDezenas: Array(5).fill('000000') },
    'dois prêmios zerados (preenchido pela metade)': { ...boa, listaDezenas: ['033701', '061234', '004321', '000000', '000000'] },
    'prêmios zerados com e sem o zero na frente': { ...boa, listaDezenas: ['033701', '061234', '004321', '00000', '000000'] },
    '1º prêmio zerado e os outros diferentes': { ...boa, listaDezenas: ['000000', '061234', '004321', '099999', '000001'] },
    '1º prêmio zerado, com 5 números': { ...boa, listaDezenas: ['00000', '61234', '04321', '99999', '00001'] },
    'sem lista': { ...boa, listaDezenas: undefined },
    'lista em texto': { ...boa, listaDezenas: '033701' },
    'dia que não existe': { ...boa, dataApuracao: '31/02/2026' },
    'dia zero': { ...boa, dataApuracao: '00/12/2026' },
    'mês que não existe': { ...boa, dataApuracao: '12/13/2026' },
    'data em outro formato': { ...boa, dataApuracao: '2026-12-23' },
    'data com hora': { ...boa, dataApuracao: '23/12/2026 19:00' },
    'sem data': { ...boa, dataApuracao: null },
    'amanhã': { ...boa, dataApuracao: '02/01/2027' },
    'concurso zero': { ...boa, numero: 0 },
    'concurso negativo': { ...boa, numero: -6128 },
    'concurso com fração': { ...boa, numero: 6128.5 },
    'concurso em texto': { ...boa, numero: '6128' },
    'sem concurso': { ...boa, numero: undefined },
  };
  for (const [caso, json] of Object.entries(ruins)) assert.equal(ler(json), null, caso);
  for (const json of [null, undefined, '', 'texto', 7, true, [], [boa], {}]) assert.equal(ler(json), null, JSON.stringify(json));
});

test('"hoje" é o dia de Fortaleza, não o de Londres', () => {
  const json = caixa(6130, '02/01/2027', '012345');
  assert.equal(lerExtracao(json, new Date('2027-01-02T02:59:59Z')), null, 'em Fortaleza ainda é dia 1');
  assert.equal(lerExtracao(json, new Date('2027-01-02T03:00:00Z')).data, '2027-01-02');
});

// ---------------------------------------------------------------- a primeira depois do fechamento

/** Simula a Caixa. `concursos`: respostas por número; a maior é a mais nova, a não ser que `nova` diga outra. */
function servidor(concursos, { nova, troca = {} } = {}) {
  const porNumero = new Map(concursos.map((c) => [c.numero, c]));
  const topo = nova ?? Math.max(...porNumero.keys());
  const pedidos = [], prazos = [];
  const buscar = async (url, opcoes) => {
    pedidos.push(String(url));
    prazos.push(opcoes?.signal);
    const fim = String(url).match(/^https:\/\/servicebus2\.caixa\.gov\.br\/portaldeloterias\/api\/federal(?:\/(\d+))?$/);
    assert.ok(fim, `endereço inesperado: ${url}`);
    const n = fim[1] ? Number(fim[1]) : topo;
    if (Object.hasOwn(troca, n)) return troca[n]();
    if (!porNumero.has(n)) return new Response('{"message":"não encontrado"}', { status: 404 });
    return new Response(JSON.stringify(porNumero.get(n)), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { buscar, pedidos, prazos };
}
const primeira = (fechamento, s, agora = AGORA) => primeiraExtracaoDepois(fechamento, s.buscar, agora);
/** Concursos seguidos, do mais antigo para o mais novo. */
const seguidos = (primeiroNumero, ...datas) => datas.map((d, i) => caixa(primeiroNumero + i, d, String(10000 + i).padStart(6, '0')));

test('fechou em 30/10: entre 28/10 e 01/11, vale a de 01/11', async () => {
  const s = servidor([REAIS[2], REAIS[1], ...seguidos(6115, '04/11/2026', '08/11/2026')]);
  assert.deepEqual(await primeira('2026-10-30', s), { situacao: 'achou', extracao: { concurso: 6114, data: '2026-11-01', numero: '56338' } });
  assert.deepEqual(s.pedidos.map((p) => p.split('/federal')[1]), ['', '/6115', '/6114', '/6113'], 'de um em um, até ver a de antes do fechamento');
});

test('fechou em 18/12: vale a de sábado, 19/12, e não a mais nova', async () => {
  const s = servidor([...seguidos(6125, '16/12/2026', '19/12/2026', '20/12/2026'), REAIS[0]]);
  const r = await primeira('2026-12-18', s);
  assert.deepEqual([r.situacao, r.extracao.concurso, r.extracao.data], ['achou', 6126, '2026-12-19']);
});

test('extração no próprio dia do fechamento não vale: a lista ainda estava aberta', async () => {
  const s = servidor(seguidos(6200, '16/12/2026', '18/12/2026', '19/12/2026'));
  const r = await primeira('2026-12-18', s);
  assert.equal(r.extracao.data, '2026-12-19');
  assert.deepEqual(await primeira('2026-12-18', servidor(seguidos(6200, '16/12/2026', '18/12/2026'))), { situacao: 'ainda_nao' });
});

test('a mais nova é de antes do fechamento: ainda não saiu, e isso não é falha', async () => {
  const s = servidor([REAIS[2]]);
  assert.deepEqual(await primeira('2026-10-30', s), { situacao: 'ainda_nao' });
  assert.equal(s.pedidos.length, 1);
});

test('sem ver a extração de antes do fechamento, não há prova: falhou', async () => {
  const casos = {
    'concurso de antes não existe': servidor([REAIS[1]]),
    'buraco no meio': servidor([...seguidos(6113, '28/10/2026', '01/11/2026'), caixa(6116, '08/11/2026', '011111')]),
    'HTML no lugar do resultado': servidor(seguidos(6113, '28/10/2026', '01/11/2026'), { troca: { 6113: () => new Response('<html>Manutenção</html>') } }),
    'erro 500 no meio': servidor(seguidos(6113, '28/10/2026', '01/11/2026'), { troca: { 6113: () => new Response('{}', { status: 500 }) } }),
    'rede caiu no meio': servidor(seguidos(6113, '28/10/2026', '01/11/2026'), { troca: { 6113: () => { throw new TypeError('fetch failed'); } } }),
    'resultado certo com status de erro': servidor(seguidos(6113, '28/10/2026', '01/11/2026'), { troca: { 6113: () => new Response(JSON.stringify(REAIS[2]), { status: 503 }) } }),
    'veio outro concurso': servidor(seguidos(6113, '28/10/2026', '01/11/2026'), { troca: { 6113: () => Response.json(caixa(6112, '28/10/2026', '003296')) } }),
    'veio de novo o mais novo': servidor(seguidos(6113, '28/10/2026', '01/11/2026'), { troca: { 6113: () => Response.json(REAIS[1]) } }),
    'datas fora de ordem': servidor([caixa(6113, '28/10/2026', '003296'), caixa(6114, '08/11/2026', '056338'), caixa(6115, '01/11/2026', '011111')]),
    'duas extrações no mesmo dia': servidor([caixa(6113, '28/10/2026', '003296'), caixa(6114, '01/11/2026', '056338'), caixa(6115, '01/11/2026', '011111')]),
  };
  for (const [caso, s] of Object.entries(casos)) assert.deepEqual(await primeira('2026-10-30', s), { situacao: 'falhou' }, caso);
});

test('a primeira leitura também pode falhar: HTML, erro, rede, vazio e formato que mudou', async () => {
  for (const resposta of [() => new Response('<!doctype html>'), () => new Response('', { status: 403 }), () => new Response(''), () => Response.json(null),
    () => Response.json(caixa(6114, '01/11/2026', '156338')), () => { throw new TypeError('fetch failed'); }]) {
    assert.deepEqual(await primeira('2026-10-30', servidor([REAIS[1]], { troca: { 6114: resposta } })), { situacao: 'falhou' });
  }
});

test('volta no máximo 12 concursos', async () => {
  const dia = (n) => `${String(n).padStart(2, '0')}/12/2026`;
  const doze = servidor(seguidos(6200, '01/12/2026', ...Array.from({ length: 12 }, (_, i) => dia(i + 5))));
  const r = await primeira('2026-12-04', doze);
  assert.deepEqual([r.situacao, r.extracao.concurso, r.extracao.data], ['achou', 6201, '2026-12-05']);
  assert.equal(doze.pedidos.length, 13, 'a mais nova e 12 para trás');
  const treze = servidor(seguidos(6200, '01/12/2026', ...Array.from({ length: 13 }, (_, i) => dia(i + 5))));
  assert.deepEqual(await primeira('2026-12-04', treze), { situacao: 'falhou' });
  assert.equal(treze.pedidos.length, 13);
  assert.deepEqual(await primeira('2026-12-04', servidor([caixa(1, '05/12/2026', '012345')])), { situacao: 'falhou' }, 'não pede o concurso zero');
});

test('data do fechamento estranha não busca nada', async () => {
  for (const f of ['', '30/10/2026', '2026-10-30T00:00:00Z', '2026-02-31', null]) {
    const s = servidor([REAIS[1]]);
    assert.deepEqual(await primeira(f, s), { situacao: 'falhou' }, String(f));
    assert.deepEqual(s.pedidos, []);
  }
});

test('cada pedido tem prazo de 8 segundos, e prazo estourado é falha', async (t) => {
  const pedidos = [];
  const original = AbortSignal.timeout.bind(AbortSignal);
  t.mock.method(AbortSignal, 'timeout', (ms) => { pedidos.push(ms); return original(ms > 8000 ? ms : 5); });
  const parada = (url, { signal }) => new Promise((_, falha) => { signal.addEventListener('abort', () => falha(signal.reason)); setTimeout(() => {}, 200); });
  assert.deepEqual(await primeiraExtracaoDepois('2026-10-30', parada, AGORA), { situacao: 'falhou' });
  assert.ok(pedidos.includes(8000));
  assert.ok(Math.max(...pedidos) <= 25000, 'a busca inteira cabe no minuto da rotina');
});

// ---------------------------------------------------------------- rotina

const SEGREDO = 's'.repeat(40);
function rota({ esperando = [], buscar = {}, guardar = true, erros = {}, segredo = SEGREDO } = {}) {
  const chamadas = [], falhas = [], buscas = [];
  const { POST } = carregar('src/app/api/interno/premiado/route.ts', {
    '@/lib/moderacao-ia': { segredoModeracaoConfere: (r) => r === `Bearer ${SEGREDO}` },
    '@/lib/falhas': { registrarFalha: async (tipo) => { falhas.push(tipo); } },
    '@/lib/premiado/loteria': { primeiraExtracaoDepois: async (sexta) => { buscas.push(sexta); return buscar[sexta] ?? { situacao: 'ainda_nao' }; } },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async (nome, args) => {
      chamadas.push([nome, args]);
      if (erros[nome]) return { data: null, error: { code: erros[nome] } };
      return { data: nome === 'premiado_esperando_resultado' ? esperando : nome === 'premiado_guardar_resultado' ? guardar : null, error: null };
    } }) },
  });
  const pedir = async () => {
    const r = await POST(new Request('https://site.test/api/interno/premiado', { method: 'POST', headers: { authorization: `Bearer ${segredo}` } }));
    return { status: r.status, corpo: await r.json() };
  };
  return { pedir, chamadas, falhas, buscas };
}
const A = { edicao_id: 'a', sexta: '2026-10-30' }, B = { edicao_id: 'b', sexta: '2026-10-30' }, C = { edicao_id: 'c', sexta: '2026-12-04' };
const ACHOU = { situacao: 'achou', extracao: { concurso: 6114, data: '2026-11-01', numero: '56338' } };

test('rotina: sem o segredo não lê nada', async () => {
  const r = rota({ esperando: [A], segredo: 'errado' });
  assert.equal((await r.pedir()).status, 401);
  assert.deepEqual([r.chamadas, r.buscas], [[], []]);
});

test('rotina: ninguém esperando, nenhuma busca', async () => {
  const r = rota();
  assert.deepEqual(await r.pedir(), { status: 200, corpo: { ok: true, guardados: 0, esperando: 0, falharam: 0 } });
  assert.deepEqual(r.buscas, []);
});

test('rotina: cada período recebe o resultado da própria sexta, com uma busca por data', async () => {
  const r = rota({ esperando: [A, B, C], buscar: { '2026-10-30': ACHOU } });
  assert.deepEqual(await r.pedir(), { status: 200, corpo: { ok: true, guardados: 2, esperando: 1, falharam: 0 } });
  assert.deepEqual(r.buscas, ['2026-10-30', '2026-12-04']);
  const guardar = (p_edicao) => ['premiado_guardar_resultado', { p_edicao, p_concurso: 6114, p_data: '2026-11-01', p_numero: '56338' }];
  assert.deepEqual(r.chamadas, [['premiado_esperando_resultado', undefined], guardar('a'), guardar('b'), ['premiado_anotar_busca', { p_edicao: 'c', p_falhou: false }]]);
});

test('rotina: Caixa fora do ar anota a falha no período, responde 200 e não grava resultado', async () => {
  const r = rota({ esperando: [A], buscar: { '2026-10-30': { situacao: 'falhou' } } });
  assert.deepEqual(await r.pedir(), { status: 200, corpo: { ok: true, guardados: 0, esperando: 0, falharam: 1 } });
  assert.deepEqual(r.chamadas.slice(1), [['premiado_anotar_busca', { p_edicao: 'a', p_falhou: true }]]);
  assert.deepEqual(r.falhas, []);
});

test('rotina: resultado que o banco recusou fica anotado como falha, para alguém olhar', async () => {
  const r = rota({ esperando: [A], buscar: { '2026-10-30': ACHOU }, guardar: false });
  assert.deepEqual((await r.pedir()).corpo, { ok: true, guardados: 0, esperando: 0, falharam: 1 });
  assert.deepEqual(r.chamadas.at(-1), ['premiado_anotar_busca', { p_edicao: 'a', p_falhou: true }]);
});

test('rotina: erro do nosso banco é 503 e vai para o painel; um período com erro não impede os outros', async () => {
  const r = rota({ esperando: [A], erros: { premiado_esperando_resultado: '57014' } });
  assert.deepEqual(await r.pedir(), { status: 503, corpo: { ok: false } });
  assert.deepEqual([r.falhas, r.buscas], [['rotina_respondeu_erro'], []]);
  const g = rota({ esperando: [A, C], buscar: { '2026-10-30': ACHOU }, erros: { premiado_guardar_resultado: '57014' } });
  assert.equal((await g.pedir()).status, 503);
  assert.deepEqual(g.falhas, ['rotina_respondeu_erro']);
  assert.ok(g.chamadas.some(([n, a]) => n === 'premiado_anotar_busca' && a.p_edicao === 'c'));
});

test('a leitura da Caixa só existe na rotina: nenhuma tela e nenhum navegador chama', () => {
  const fonte = fs.readFileSync('src/lib/premiado/loteria.ts', 'utf8');
  assert.match(fonte, /^import "server-only";/m);
  assert.doesNotMatch(fonte, /process\.env/);
});
