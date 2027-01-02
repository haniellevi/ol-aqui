const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PassThrough } = require('node:stream');
const React = require('react');
const { renderToStaticMarkup, renderToPipeableStream } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// Mercado Premiado: Meus números, faixa do Início e aviso ao ganhar. Dados sempre inventados.

const REGIAO = '90000000-0000-4000-a000-000000000001';
const FECHA = '2027-02-06T00:00:00-03:00'; // sábado 00:00: o último dia é a sexta, 5 de fevereiro
const ACOES = '@/app/(conta)/minha-conta/numeros/actions';
const turno = () => new Promise((r) => setImmediate(r));
const regras = () => carregar('src/lib/premiado/regras.ts');

const resposta = (r) => {
  const p = r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  p.catch(() => {});
  return Object.assign(p, { abortSignal: () => p });
};
const linha = (numero, acao = 'anuncio', estado = 'valendo') => ({ numero, acao, estado, criado_em: '2027-01-15T12:00:00Z' });
const doBanco = (mais = {}) => ({
  edicao_id: REGIAO, fecha_em: FECHA, situacao_hoje: 'pode', pode_pegar_hoje: true, ja_pegou_hoje: false,
  proximo_dia: '2027-01-08', numeros: [], ...mais,
});
const numero = (n, acao = 'anuncio', estado = 'valendo') => ({ numero: n, acao, estado, criadoEm: '2027-01-15T12:00:00Z' });
const seguidos = (quantos) => Array.from({ length: quantos }, (_, i) => numero(String(i).padStart(5, '0')));
const meus = ({ numeros = [], ...mais } = {}) => ({
  ligado: true, fechaEm: FECHA, situacao: 'pode', proximoDia: '2027-01-08',
  total: numeros.filter((n) => n.estado === 'valendo').length, numeros, esperando: null, ...mais,
});
const DESLIGADO = { ligado: false, fechaEm: null, situacao: null, proximoDia: null, total: 0, numeros: [], esperando: null };
const SEM_RESUMO = { ligado: false, fechaEm: null, premio: null, ultimo: null, esperando: null };

// ---------------------------------------------------------------- datas

test('fechamento: conta os dias do calendário de Fortaleza até a sexta', () => {
  const { quandoFecha, ultimoDiaDaLista } = regras();
  assert.equal(ultimoDiaDaLista(FECHA), 'sexta, 5 de fevereiro');
  for (const [agora, texto] of [
    ['2027-01-31T12:00:00-03:00', 'fecha em 5 dias'],
    ['2027-02-03T23:59:59-03:00', 'fecha em 2 dias'],
    ['2027-02-04T00:00:00-03:00', 'fecha amanhã'],
    ['2027-02-04T22:30:00-03:00', 'fecha amanhã'], // em Londres já é dia 5
    ['2027-02-05T00:00:00-03:00', 'fecha hoje'],
    ['2027-02-05T23:59:59-03:00', 'fecha hoje'],
    ['2027-02-06T00:00:00-03:00', 'fecha hoje'], // página aberta na virada: nunca "em -1 dias"
  ]) assert.equal(quandoFecha(FECHA, new Date(agora)), texto, agora);
});

test('sexta 23:59 e sábado 00:00: o período novo, que o banco manda, conta do zero', () => {
  const { quandoFecha } = regras();
  assert.equal(quandoFecha(FECHA, new Date('2027-02-05T23:59:59-03:00')), 'fecha hoje');
  assert.equal(quandoFecha('2027-03-06T00:00:00-03:00', new Date('2027-02-06T00:00:00-03:00')), 'fecha em 27 dias');
});

test('o próximo dia de pegar número diz o dia da semana, e "próxima" quando é o mesmo de hoje', () => {
  const { voltaEm } = regras();
  const quarta = new Date('2027-01-06T12:00:00-03:00');
  assert.equal(voltaEm('2027-01-08', quarta), 'na sexta');
  assert.equal(voltaEm('2027-01-09', quarta), 'no sábado');
  assert.equal(voltaEm('2027-01-10', quarta), 'no domingo');
  assert.equal(voltaEm('2027-01-07', quarta), 'amanhã');
  assert.equal(voltaEm('2027-01-13', quarta), 'na próxima quarta');
  assert.equal(voltaEm('2027-01-16', new Date('2027-01-09T23:59:00-03:00')), 'no próximo sábado');
});

// ---------------------------------------------------------------- leituras

function dados(rpc, { userId = 'user_a' } = {}) {
  const chamadas = [], falhas = [];
  const modulo = carregar('src/lib/dados/premiado.ts', {
    'next/navigation': { unstable_rethrow() {} },
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/falhas': { registrarFalha: async (tipo) => { falhas.push(tipo); } },
    '@/lib/premiado/indicacao': { ESPERA_MAXIMA_MS: 3000 },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: (nome, args) => { chamadas.push([nome, args]); return typeof rpc === 'function' ? rpc() : resposta(rpc); } }) },
  });
  return { ...modulo, chamadas, falhas };
}

test('meus números: lê a situação, esconde os cancelados e não soma os em análise', async () => {
  const d = dados({ data: doBanco({ situacao_hoje: 'ja_pegou', numeros: [linha('00012'), linha('12345', 'captura'), linha('54321', 'indicou', 'em_analise'), linha('99999', 'radar', 'cancelado')] }), error: null });
  const m = await d.meusNumeros();
  assert.deepEqual(d.chamadas.map(([n]) => n), ['premiado_meus_numeros']);
  assert.deepEqual({ ...m, numeros: null }, { ligado: true, fechaEm: FECHA, situacao: 'ja_pegou', proximoDia: '2027-01-08', total: 2, numeros: null, esperando: null });
  assert.deepEqual(m.numeros.map((n) => [n.numero, n.acao, n.estado]), [['00012', 'anuncio', 'valendo'], ['12345', 'captura', 'valendo'], ['54321', 'indicou', 'em_analise']]);
  assert.deepEqual(d.falhas, []);
});

test('meus números: toda situação do banco é aceita, e só as conhecidas', async () => {
  const sql = fs.readFileSync('supabase/migrations/20270102020000_premiado_acoes.sql', 'utf8');
  const caso = sql.slice(sql.indexOf('v_situacao := case'), sql.indexOf("else 'pode' end;"));
  const doSql = [...caso.matchAll(/(?:then|else) '([a-z_]+)'/g)].map((m) => m[1]).concat('pode');
  assert.deepEqual([...new Set(doSql)].sort(), [...regras().SITUACOES_HOJE].sort());
  for (const situacao_hoje of doSql) assert.equal((await dados({ data: doBanco({ situacao_hoje }), error: null }).meusNumeros()).situacao, situacao_hoje);
});

test('meus números: desligado é diferente de falha, e resposta estranha é falha', async () => {
  const desligado = dados({ data: doBanco({ edicao_id: null, fecha_em: null, situacao_hoje: null, proximo_dia: null }), error: null });
  assert.deepEqual(await desligado.meusNumeros(), DESLIGADO);
  assert.deepEqual(desligado.falhas, []);
  for (const rpc of [
    { data: null, error: { code: '57014' } }, new TypeError('rede'), { data: null, error: null }, { data: [], error: null }, { data: 'x', error: null },
    { data: doBanco({ fecha_em: 'ontem' }), error: null }, { data: doBanco({ numeros: null }), error: null },
    { data: doBanco({ situacao_hoje: 'outra' }), error: null }, { data: doBanco({ situacao_hoje: undefined }), error: null },
    { data: doBanco({ numeros: [linha('123')] }), error: null }, { data: doBanco({ numeros: [linha('12345', 'inventada')] }), error: null },
    { data: doBanco({ numeros: [linha('12345', 'radar', 'outro')] }), error: null },
  ]) {
    const d = dados(rpc);
    assert.equal(await d.meusNumeros(), null, JSON.stringify(rpc));
    assert.deepEqual(d.falhas, ['leitura_banco']);
  }
  const visitante = dados({ data: doBanco(), error: null }, { userId: null });
  assert.equal(await visitante.meusNumeros(), null);
  assert.deepEqual([visitante.chamadas, visitante.falhas], [[], []]);
});

const ultimo = (mais = {}) => ({ sabado: '2027-01-02', status: 'confirmada', extracao_em: '2027-01-06', numero_loteria: '12345', numero_ganhador: '12340', nome: 'Ana', cidade: 'Corrente', foto_url: null, ...mais });
const resumo = (mais = {}) => ({ ligado: true, fecha_em: FECHA, premio: null, ultimo: null, ...mais });
const lerResumo = (data) => dados({ data, error: null }).resumoPremiado(REGIAO);

test('resumo: prêmio, último sorteio com e sem ganhador, e vizinhos', async () => {
  const d = dados({ data: resumo({ premio: { titulo: 'Bicicleta', texto: null, foto_url: 'https://fotos.test/b.webp', loja: { nome: 'Loja Boa', slug: 'loja-boa' } }, ultimo: ultimo() }), error: null });
  assert.deepEqual(await d.resumoPremiado(REGIAO), {
    ligado: true, fechaEm: FECHA,
    premio: { titulo: 'Bicicleta', texto: null, foto: 'https://fotos.test/b.webp', loja: { nome: 'Loja Boa', slug: 'loja-boa' } },
    ultimo: { numeroLoteria: '12345', numeroGanhador: '12340', nome: 'Ana', cidade: 'Corrente', foto: null, extracaoEm: '2027-01-06', vizinhos: [] }, esperando: null,
  });
  assert.deepEqual(d.chamadas, [['premiado_resumo', { p_regiao: REGIAO }]]);
  const sem = await lerResumo(resumo({ ultimo: ultimo({ status: 'sem_ganhador', numero_ganhador: null, nome: null, cidade: null }) }));
  assert.deepEqual([sem.ultimo.numeroGanhador, sem.ultimo.numeroLoteria], [null, '12345']);
  assert.deepEqual((await lerResumo(resumo({ ultimo: ultimo({ vizinhos: ['12341', 'x', '12339'] }) }))).ultimo.vizinhos, ['12341', '12339']);
});

test('resumo: erro vira desligado; pedaço estranho some sem derrubar o resto', async () => {
  for (const rpc of [{ data: null, error: { code: '57014' } }, new TypeError('rede'), { data: null, error: null }, { data: resumo({ fecha_em: 'x' }), error: null }]) {
    const d = dados(rpc);
    assert.deepEqual(await d.resumoPremiado(REGIAO), SEM_RESUMO);
    assert.deepEqual(d.falhas, ['leitura_banco']);
  }
  assert.deepEqual(await lerResumo({ ligado: false, fecha_em: null, premio: null, ultimo: null }), SEM_RESUMO);
  const r = await lerResumo(resumo({ premio: { titulo: 7 }, ultimo: ultimo({ numero_loteria: null }) }));
  assert.deepEqual([r.ligado, r.premio, r.ultimo], [true, null, null]);
  assert.equal((await lerResumo(resumo({ premio: { titulo: 'Rádio', foto_url: 'javascript:alert(1)' } }))).premio.foto, null);
});

test('números novos: inteiro ou null, e nunca anota falha (roda a cada minuto)', async () => {
  for (const [rpc, esperado] of [
    [{ data: 3, error: null }, 3], [{ data: 0, error: null }, 0], [{ data: null, error: null }, null], [{ data: -1, error: null }, null],
    [{ data: '3', error: null }, null], [{ data: null, error: { code: '42883' } }, null], [new TypeError('rede'), null],
  ]) {
    const d = dados(rpc);
    assert.equal(await d.numerosNovos(), esperado);
    assert.deepEqual(d.falhas, []);
  }
});

test('as três leituras desistem no prazo: banco parado vale como erro e não segura o Início', async (t) => {
  const prazos = [];
  t.mock.method(AbortSignal, 'timeout', (ms) => { prazos.push(ms); return AbortSignal.abort(); });
  // Sem abortSignal, a consulta nunca responde.
  const parado = () => Object.assign(new Promise(() => {}), { abortSignal: async (s) => ({ data: null, error: s.aborted ? { code: '20' } : null }) });
  for (const [ler, esperado, falhas] of [
    [(d) => d.meusNumeros(), null, ['leitura_banco']], [(d) => d.resumoPremiado(REGIAO), SEM_RESUMO, ['leitura_banco']], [(d) => d.numerosNovos(), null, []],
  ]) {
    const d = dados(parado);
    assert.deepEqual(await Promise.race([ler(d), turno().then(turno).then(() => 'ficou esperando')]), esperado);
    assert.deepEqual(d.falhas, falhas);
  }
  assert.deepEqual(prazos, [3000, 3000, 3000]);
});

test('a prévia somente leitura deixa passar o resumo, que o Início do visitante usa, e nenhuma escrita', async () => {
  const { criarFetchLeitura } = carregar('src/lib/supabase/leitura.ts');
  let pedidos = 0;
  const consultar = criarFetchLeitura('https://exemplo.supabase.co', 'publica', Date.now() + 60000, async () => { pedidos++; return new Response('{}'); });
  const rpc = (nome) => consultar(`https://exemplo.supabase.co/rest/v1/rpc/${nome}`, { method: 'POST', body: '{}' });
  await rpc('premiado_resumo');
  for (const nome of ['premiado_capturar', 'premiado_marcar_vistos', 'premiado_marcar_origem']) await assert.rejects(rpc(nome));
  assert.equal(pedidos, 1);
});

// ---------------------------------------------------------------- ações

const CONFIRMADO = async () => ({ perfil: { whatsapp_verificado_em: '2026-12-01' } });
function acoes({ userId = 'user_a', capturar, vistos = { data: 1, error: null }, origem = async () => true, codigo = async () => 'ABCD234', conta = CONFIRMADO } = {}) {
  const chamadas = [], paginas = [];
  const pegou = { data: [{ resultado: 'pegou', numero: '12345' }], error: null };
  const modulo = carregar('src/app/(conta)/minha-conta/numeros/actions.ts', {
    'next/cache': { revalidatePath: (p) => paginas.push(p) },
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/premiado/indicacao': {
      marcarOrigem: async (id) => { chamadas.push(['origem', id]); return origem(); },
      codigoParaCompartilhar: async (id) => { chamadas.push(['codigo', id]); return codigo(); },
    },
    '@/lib/dados/conta': { meuPerfilEVitrine: conta },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: (nome, args) => { chamadas.push(args ? [nome, args] : [nome]); return resposta(nome === 'premiado_capturar' ? capturar ?? pegou : vistos); } }) },
  });
  return { ...modulo, chamadas, paginas };
}
const banco = (resultado, n = null) => ({ data: [{ resultado, numero: n }], error: null });

test('pegar número: os sete resultados do banco viram texto em português', async () => {
  const casos = {
    pegou: null, ja_pegou: /^Você já pegou o número de hoje: 12345\.$/, fora_do_dia: /Hoje não é dia/, desligado: /não está recebendo participações/,
    sem_whatsapp: /Confirme seu WhatsApp/, nao_participa: /não participa do sorteio/, esgotado: /Não dá para pegar mais números nesta lista/,
  };
  for (const [resultado, texto] of Object.entries(casos)) {
    const a = acoes({ capturar: banco(resultado, ['pegou', 'ja_pegou'].includes(resultado) ? '12345' : null) });
    const r = await a.pegarNumero();
    if (texto === null) assert.deepEqual(r, { ok: true, numero: '12345' });
    else {
      assert.equal(r.ok, false);
      assert.equal(r.erro, undefined, resultado); // resposta normal do banco, não é falha
      assert.match(r.aviso, texto);
      assert.doesNotMatch(r.aviso, /_|pix|dinheiro/i);
    }
    assert.deepEqual(a.chamadas.map(([n]) => n).sort(), ['origem', 'premiado_capturar']);
    // Desligado: a página daria "não encontrado" por cima do recado.
    assert.deepEqual(a.paginas, resultado === 'desligado' ? [] : ['/minha-conta/numeros', '/minha-conta'], resultado);
  }
});

test('pegar número: vários de uma vez ficam no plural', async () => {
  assert.equal((await acoes({ capturar: banco('ja_pegou', '12345, 00007') }).pegarNumero()).aviso, 'Você já pegou os números de hoje: 12345, 00007.');
  assert.deepEqual(await acoes({ capturar: banco('pegou', '12345, 00007') }).pegarNumero(), { ok: true, numero: '12345, 00007' });
});

test('pegar número: sem sessão não chama o banco; erro e resposta estranha viram recado, nunca exceção', async () => {
  const fora = acoes({ userId: null });
  const semSessao = await fora.pegarNumero();
  assert.match(semSessao.aviso, /Entre na conta/);
  assert.equal(semSessao.erro, true);
  assert.deepEqual(fora.chamadas, []);
  for (const capturar of [{ data: null, error: { code: '55P03' } }, new TypeError('rede'), { data: [], error: null }, banco('novidade'), banco('pegou')]) {
    const a = acoes({ capturar });
    assert.deepEqual(await a.pegarNumero(), { ok: false, erro: true, aviso: 'Não conseguimos pegar seu número agora. Tente de novo.' });
    assert.deepEqual(a.paginas, []);
  }
});

test('pegar número: falha ao gravar a origem não impede', async () => {
  for (const origem of [async () => false, async () => { throw new Error('rede'); }]) {
    assert.deepEqual(await acoes({ origem }).pegarNumero(), { ok: true, numero: '12345' });
  }
});

test('origem: cria o cookie do aparelho, grava com a internet e diz se deu certo, sem lançar', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const pote = new Map(), pedidos = [];
  const abrir = (rpc) => carregar('src/lib/premiado/indicacao.ts', {
    'next/headers': {
      headers: async () => new Headers({ 'cf-connecting-ip': '192.0.2.10' }),
      cookies: async () => ({ get: (n) => (pote.has(n) ? { value: pote.get(n) } : undefined), set: (n, v) => pote.set(n, v) }),
    },
    '@clerk/nextjs/server': {}, 'next/navigation': {}, '@/lib/supabase/server': {},
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: (nome, args) => { pedidos.push([nome, args]); return resposta(rpc); } }) },
  }).marcarOrigem;
  assert.equal(await abrir({ data: null, error: null })('user_a'), true);
  assert.match(pote.get('mdr_aparelho'), /^[0-9a-f-]{36}$/);
  assert.deepEqual(pedidos, [['premiado_marcar_origem', { p_usuario: 'user_a', p_aparelho: pote.get('mdr_aparelho'), p_ip: '192.0.2.10' }]]);
  assert.equal(await abrir({ data: null, error: { code: '57014' } })('user_a'), false);
  assert.equal(await abrir(new TypeError('rede'))('user_a'), false);
});

test('link de indicação: endereço completo, e o motivo certo quando não há código', async () => {
  assert.deepEqual(await acoes().linkDeIndicacao(), { ok: true, url: 'https://mercadodaregiao.com.br/i/ABCD234' });
  const tentar = { ok: false, motivo: 'tentar' }, codigo = async () => null;
  assert.deepEqual(await acoes({ codigo }).linkDeIndicacao(), tentar);
  assert.deepEqual(await acoes({ codigo, conta: async () => ({ perfil: { whatsapp_verificado_em: null } }) }).linkDeIndicacao(), { ok: false, motivo: 'whatsapp' });
  assert.deepEqual(await acoes({ codigo, conta: async () => null }).linkDeIndicacao(), tentar);
  assert.deepEqual(await acoes({ codigo: async () => { throw new Error('rede'); } }).linkDeIndicacao(), tentar);
  const fora = acoes({ userId: null });
  assert.deepEqual(await fora.linkDeIndicacao(), tentar);
  assert.deepEqual(fora.chamadas, []);
});

test('marcar como vistos diz se o banco confirmou', async () => {
  assert.equal(await acoes().marcarNumerosVistos(), true);
  assert.equal(await acoes({ vistos: { data: null, error: { code: '57014' } } }).marcarNumerosVistos(), false);
  assert.equal(await acoes({ vistos: new TypeError('rede') }).marcarNumerosVistos(), false);
  const fora = acoes({ userId: null });
  assert.equal(await fora.marcarNumerosVistos(), false);
  assert.deepEqual(fora.chamadas, []);
});

test('só a indicação lê o código da pessoa: nenhuma tela chama premiado_meu_codigo', () => {
  const achados = [];
  (function andar(pasta) {
    for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
      const caminho = path.join(pasta, e.name);
      if (e.isDirectory()) andar(caminho);
      else if (/\.(ts|tsx)$/.test(e.name) && fs.readFileSync(caminho, 'utf8').includes('premiado_meu_codigo')) achados.push(caminho);
    }
  })('src');
  assert.deepEqual(achados, ['src/lib/premiado/indicacao.ts']);
});

// ---------------------------------------------------------------- Meus números

const CINCO_E_DOIS = { 'premiado.numeros_indicou': 5, 'premiado.numeros_indicado': 2, 'premiado.exigir_acao_real': false };
async function paginaNumeros(numeros, { resumoDaRegiao = SEM_RESUMO, config = CINCO_E_DOIS, pronta = false, chavePush = null } = {}) {
  const { default: Pagina } = carregar('src/app/(conta)/minha-conta/numeros/page.tsx', {
    'next/navigation': { redirect: (para) => { throw Error(`NEXT_REDIRECT:${para}`); } },
    '@/lib/premiado/regras': { ...regras(), PAGINA_PUBLICA_PRONTA: pronta },
    '@/lib/dados/premiado': { meusNumeros: async () => numeros, resumoPremiado: async (r) => { assert.equal(r, REGIAO); return resumoDaRegiao; } },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ perfil: { microrregiao_id: REGIAO } }) },
    '@/lib/dados/config': Object.fromEntries(['lerConfig', 'lerConfigNumero'].map((ler) => [ler, async (chave, r) => { assert.equal(r, REGIAO); return config[chave] ?? null; }])),
    '@/lib/premiado/push': { chavesPush: () => chavePush && { publica: chavePush, privada: 'nunca vai para a tela', contato: '' } },
    [ACOES]: {},
  });
  const html = renderToStaticMarkup(await Pagina());
  assert.doesNotMatch(html, /nunca vai para a tela/);
  return html;
}
const laranjas = (html) => html.split('bg-laranja ').length - 1;

test('Meus números: desligado na região da conta leva à página do programa, que explica', async () => {
  await assert.rejects(paginaNumeros(DESLIGADO), /^Error: NEXT_REDIRECT:\/mercado-premiado$/);
});

test('Meus números: falha de leitura oferece "Tentar de novo" e nunca diz que são 0', async () => {
  const html = await paginaNumeros(null);
  assert.match(html, /Não conseguimos carregar seus números/);
  assert.match(html, /<a[^>]*href="\/minha-conta\/numeros"[^>]*>.*Tentar de novo/);
  assert.doesNotMatch(html, /0 números|ainda não tem|Pegar meu número/);
});

test('Meus números: total só do que vale, singular e plural, e o dia em que fecha', async () => {
  assert.match(await paginaNumeros(meus({ numeros: [numero('00001')] })), /Você tem 1 número · a lista fecha sexta, 5 de fevereiro/);
  const html = await paginaNumeros(meus({ numeros: [numero('00001'), numero('00002', 'captura'), numero('00003', 'indicou', 'em_analise')] }));
  assert.match(html, /Você tem 2 números · a lista fecha sexta, 5 de fevereiro/);
  assert.match(html.replace(/<[^>]+>/g, ' '), /00003\s+Em análise/);
  assert.equal(html.split('>Em análise<').length, 2);
  assert.ok(html.indexOf('Pegou o número do dia') < html.indexOf('Indicou um amigo'));
  assert.ok(html.indexOf('Indicou um amigo') < html.indexOf('Publicou um anúncio'));
  assert.doesNotMatch(html, /Fez um pedido no Radar/);
});

test('Meus números: lista vazia tem saída, e a tela tem um só botão laranja', async () => {
  const html = await paginaNumeros(meus());
  assert.match(html, /Você ainda não tem números · a lista fecha sexta, 5 de fevereiro/);
  assert.match(html, /href="\/radar\/pedir"/);
  assert.match(html, /Pegar meu número/);
  assert.equal(laranjas(html), 1);
});

test('Meus números: cada situação de hoje tem seu texto, e a equipe não lê "Volte"', async () => {
  for (const [situacao, sim, nao] of [
    ['pode', /Pegar meu número/, /Volte/],
    ['ja_pegou', /Você já pegou o número de hoje\. Volte .+ para pegar outro\./, /Pegar meu número/],
    ['fora_do_dia', /Volte .+ para pegar outro\./, /Pegar meu número|já pegou/],
    ['limite', /máximo de números desta lista/, /Pegar meu número|Volte/],
    ['sem_captura', /Você tem 1 número/, /Pegar meu número|Volte/],
    ['sem_whatsapp', /Confirme seu WhatsApp para pegar número\./, /Pegar meu número|Volte|não participa/],
    ['nao_participa', /Esta conta não participa do sorteio/, /Pegar meu número|Volte|Indique/],
  ]) {
    const html = await paginaNumeros(meus({ situacao, numeros: [numero('12345', 'captura')] }));
    assert.match(html, sim, situacao);
    assert.doesNotMatch(html, nao, situacao);
    assert.equal(/Indique um amigo/.test(html), situacao !== 'nao_participa', situacao);
    assert.ok(laranjas(html) <= 1);
    const texto = html.replace(/<[^>]+>/g, ' ');
    assert.doesNotMatch(texto, /\bpix\b|dinheiro|R\$|loading|share/i);
  }
  assert.match(await paginaNumeros(meus({ situacao: 'fora_do_dia' })), /Volte .+ para pegar seu número\./);
  // Equipe sem números: só o aviso, sem convite para ganhar.
  assert.doesNotMatch(await paginaNumeros(meus({ situacao: 'nao_participa' })), /radar\/pedir/);
});

test('Meus números: lista longa mostra os primeiros e diz quantos faltam', async () => {
  const html = await paginaNumeros(meus({ numeros: seguidos(40) }));
  const resto = html.slice(html.indexOf('Ver mais 28 números'));
  assert.ok(resto.length < html.length);
  assert.ok(html.indexOf('00011') < html.indexOf('Ver mais 28 números'));
  for (let i = 12; i < 40; i++) assert.ok(resto.includes(String(i).padStart(5, '0')));
  assert.match(await paginaNumeros(meus({ numeros: seguidos(13) })), /Ver mais 1 número</);
  assert.doesNotMatch(await paginaNumeros(meus({ numeros: seguidos(12) })), /Ver mais/);
});

test('Meus números: as quantidades da indicação vêm do painel; sem leitura ou com zero, sem citar número', async () => {
  assert.match(await paginaNumeros(meus()), /Você ganha 5 números e seu amigo ganha 2 quando ele confirmar o WhatsApp\./);
  assert.match(await paginaNumeros(meus(), { config: { ...CINCO_E_DOIS, 'premiado.numeros_indicou': 1, 'premiado.numeros_indicado': 1 } }), /Você ganha 1 número e seu amigo ganha 1 quando/);
  for (const config of [{}, { ...CINCO_E_DOIS, 'premiado.numeros_indicado': 0 }]) {
    const html = await paginaNumeros(meus(), { config });
    assert.match(html, /Indique um amigo/);
    assert.doesNotMatch(html, /Você ganha|seu amigo ganha/);
  }
});

test('Meus números: com "o amigo precisa usar o site" ligado, a indicação diz o que falta; sem essa leitura, não promete', async () => {
  const exigir = async (valor) => visivel(await paginaNumeros(meus(), { config: { ...CINCO_E_DOIS, 'premiado.exigir_acao_real': valor } }));
  assert.match(await exigir(true), /Você ganha 5 números e seu amigo ganha 2 quando ele confirmar o WhatsApp e anunciar, pedir no Radar ou favoritar um anúncio\./);
  assert.match(await exigir(false), /quando ele confirmar o WhatsApp\./);
  for (const valor of [null, 'x']) {
    const texto = await exigir(valor);
    assert.match(texto, /Mande seu link e convide um amigo/);
    assert.doesNotMatch(texto, /Você ganha|seu amigo ganha|confirmar o WhatsApp/);
  }
});

test('meus números e resumo: o que espera o resultado é conferido; formato estranho nunca some calado', async () => {
  const m = async (esperando) => dados({ data: doBanco({ esperando }), error: null }).meusNumeros();
  assert.deepEqual((await m({ fechou_em: '2027-01-01', numeros: ['00012', '54321'] })).esperando, { fechouEm: '2027-01-01', numeros: ['00012', '54321'] });
  assert.equal((await m(null)).esperando, null);
  for (const ruim of ['x', { fechou_em: 'ontem', numeros: ['00012'] }, { fechou_em: '2027-01-01', numeros: ['12'] }, { fechou_em: '2027-01-01', numeros: null }, { fechou_em: '2027-01-01', numeros: [] }]) assert.equal(await m(ruim), null, JSON.stringify(ruim));
  assert.equal((await lerResumo(resumo({ esperando: '2027-01-01' }))).esperando, '2027-01-01');
  for (const nada of [null, undefined, 'ontem', 7]) assert.equal((await lerResumo(resumo({ esperando: nada }))).esperando, null);
});

test('Meus números: depois de a lista fechar, os números dela continuam à vista até o resultado', async () => {
  const limpo = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const esperaNaRegiao = { ...SEM_RESUMO, ligado: true, fechaEm: FECHA, esperando: '2027-01-01' };
  const html = await paginaNumeros(meus({ esperando: { fechouEm: '2027-01-01', numeros: ['00012', '54321'] } }), { resumoDaRegiao: esperaNaRegiao });
  assert.equal(limpo(html).split('A lista que fechou em 1 de janeiro está esperando a confirmação do resultado.').length, 2, 'uma vez só');
  assert.match(limpo(html), /Seus números nela: 00012 54321/);
  assert.ok(html.indexOf('está esperando') < html.indexOf('Seus números aparecem aqui'));
  const muitos = await paginaNumeros(meus({ esperando: { fechouEm: '2027-01-01', numeros: seguidos(15).map((n) => n.numero) } }));
  assert.match(limpo(muitos), /00011 Ver mais 3 números 00012/);
  const semNumero = limpo(await paginaNumeros(meus(), { resumoDaRegiao: esperaNaRegiao }));
  assert.match(semNumero, /A lista que fechou em 1 de janeiro está esperando/);
  assert.doesNotMatch(semNumero, /Seus números nela/);
  assert.doesNotMatch(limpo(await paginaNumeros(meus())), /está esperando/);
});

test('Meus números: último sorteio com ganhador, sem ganhador e ausente', async () => {
  const base = { numeroLoteria: '12345', numeroGanhador: '12340', nome: 'Ana', cidade: 'Corrente', foto: null, extracaoEm: '2027-01-06', vizinhos: [] };
  const com = async (mais) => (await paginaNumeros(meus(), { resumoDaRegiao: { ligado: true, fechaEm: FECHA, premio: null, ultimo: mais && { ...base, ...mais } } })).replace(/<[^>]+>/g, '');
  const texto = await com({});
  assert.match(texto, /Último sorteio/);
  assert.match(texto, /6 de janeiro/);
  assert.match(texto, /12345/);
  assert.match(texto, /Ana, de Corrente, ganhou com o número 12340/);
  assert.doesNotMatch(texto, /mais próximos/);
  assert.match(await com({ vizinhos: ['12341', '12339'] }), /Ver os 2 números mais próximos.*12341.*12339/s);
  assert.match(await com({ vizinhos: ['12341'] }), /Ver o número mais próximo.*12341/s);
  const sem = await com({ numeroGanhador: null, nome: null, cidade: null });
  assert.match(sem, /12345/);
  assert.match(sem, /Ninguém tinha número valendo neste sorteio\./);
  assert.match(await com({ nome: null, cidade: null }), /O número 12340 ganhou/); // conta apagada depois do sorteio
  assert.doesNotMatch(await com(null), /Último sorteio/);
});

test('Meus números: regras e regulamento só aparecem com a página pública pronta', async () => {
  assert.doesNotMatch(await paginaNumeros(meus()), /mercado-premiado|regulamento/i);
  assert.match(await paginaNumeros(meus(), { pronta: true }), /href="\/mercado-premiado"[^>]*>.*regulamento/i);
});

// ---------------------------------------------------------------- faixa

const faixa = (props, pronta = false) => renderToStaticMarkup(React.createElement(
  carregar('src/components/premiado/faixa-premiado.tsx', { '@/lib/premiado/regras': { ...regras(), PAGINA_PUBLICA_PRONTA: pronta } }).FaixaPremiado,
  { agora: new Date('2027-01-31T12:00:00-03:00'), ...props },
));
const visivel = (html) => html.replace(/<[^>]+>/g, '');

test('faixa de quem tem conta: total, singular, zero, fecha amanhã e fecha hoje', () => {
  const doze = meus({ numeros: [...seguidos(12), numero('99999', 'radar', 'em_analise')] });
  const html = faixa({ conta: doze });
  assert.equal(visivel(html), '12 números da sorte · fecha em 5 dias');
  assert.match(html, /^<a [^>]*href="\/minha-conta\/numeros"/);
  assert.match(html, /min-h-toque/);
  assert.doesNotMatch(html, /laranja(?!-escuro)/);
  assert.equal(visivel(faixa({ conta: meus({ numeros: seguidos(1) }) })), '1 número da sorte · fecha em 5 dias');
  assert.equal(visivel(faixa({ conta: meus() })), 'Pegue seu número da sorte · fecha em 5 dias');
  assert.match(visivel(faixa({ conta: doze, agora: new Date('2027-02-04T12:00:00-03:00') })), / · fecha amanhã$/);
  assert.match(visivel(faixa({ conta: doze, agora: new Date('2027-02-05T23:59:00-03:00') })), / · fecha hoje$/);
});

test('faixa de quem tem conta: só convida a pegar quando dá para pegar, e some para quem não participa', () => {
  for (const situacao of ['ja_pegou', 'fora_do_dia', 'limite', 'sem_captura', 'sem_whatsapp']) {
    assert.equal(visivel(faixa({ conta: meus({ situacao }) })), 'Ganhe números da sorte · fecha em 5 dias', situacao);
    assert.equal(visivel(faixa({ conta: meus({ situacao, numeros: seguidos(2) }) })), '2 números da sorte · fecha em 5 dias', situacao);
  }
  for (const numeros of [[], seguidos(2)]) assert.equal(faixa({ conta: meus({ situacao: 'nao_participa', numeros }) }, true), '');
});

test('faixa: desligado, falha ou visitante sem a página pública = nada, nem espaço', () => {
  for (const props of [{ conta: null }, { conta: DESLIGADO }, { resumo: SEM_RESUMO }, {}]) assert.equal(faixa(props, true), '');
  assert.equal(faixa({ resumo: { ...SEM_RESUMO, ligado: true, fechaEm: FECHA } }), '');
});

test('faixa do visitante: fala do prêmio e leva à página do programa', () => {
  const r = { ligado: true, fechaEm: FECHA, premio: { titulo: 'uma bicicleta', texto: null, foto: null, loja: null }, ultimo: null };
  const html = faixa({ resumo: r }, true);
  assert.equal(visivel(html), 'Ganhe números e concorra a uma bicicleta');
  assert.match(html, /href="\/mercado-premiado"/);
  assert.equal(visivel(faixa({ resumo: { ...r, premio: null } }, true)), 'Participe do Mercado Premiado');
});

const REGIAO_ATUAL = { id: REGIAO, cidadeSede: 'Corrente', nome: 'Extremo Sul' };
async function inicio({ userId = null, numeros = null, resumoDaRegiao = SEM_RESUMO, pronta = false, regiao = REGIAO_ATUAL } = {}) {
  const lidos = [];
  const vazio = () => null;
  const { default: Inicio } = carregar('src/app/(publico)/page.tsx', {
    '@/lib/falhas': { registrarFalha: async () => {} }, '@/lib/supabase/admin': {}, '@/lib/supabase/server': {},
    'next/cache': { unstable_cache: (f) => f }, 'next/navigation': { unstable_rethrow() {} }, 'next/headers': {},
    './inicio.module.css': { default: {} },
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/premiado/regras': { ...regras(), PAGINA_PUBLICA_PRONTA: pronta },
    '@/lib/dados/premiado': { meusNumeros: async () => { lidos.push('meus'); return numeros; }, resumoPremiado: async (r) => { lidos.push(r); return resumoDaRegiao; } },
    '@/lib/dados/favoritos': { favoritosEntre: async () => new Set() },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => ({ anuncios: [] }) },
    '@/components/anuncio/salvar-ao-voltar': { SalvarAoVoltar: vazio },
    '@/components/anuncio/vistos-recentemente': { VistosRecentemente: vazio },
    '@/components/busca/campo-busca': { CampoBusca: () => React.createElement('form', { role: 'search' }) },
    '@/components/vitrine/avatar-vitrine': { AvatarVitrine: vazio },
    '@/lib/dados/regiao': { regiaoAtual: async () => regiao },
    '@/lib/dados/categorias': { listarCategorias: async () => [], totaisCategorias: async () => null },
    '@/lib/dados/catalogo': { lojasComOferta: async () => [], categoriasDasLojas: async () => new Map(), anunciosCatalogo: async () => [] },
    '@/lib/dados/paginas': { atalhoPrecoInicio: async () => null, blocosHome: async () => [] },
    '@/components/anuncio/card-anuncio': { CardAnuncio: vazio },
    '@/components/destaques/lojas-em-destaque': { LojasEmDestaque: vazio },
  });
  const pagina = await Inicio({ searchParams: Promise.resolve({}) });
  const destino = new PassThrough();
  const { pipe } = renderToPipeableStream(pagina, { onAllReady: () => pipe(destino), onError: (e) => destino.destroy(e) });
  return { html: Buffer.concat(await destino.toArray()).toString(), lidos };
}

test('Início: com conta, a faixa fica entre a busca e o título e usa só os números da pessoa', async () => {
  const { html, lidos } = await inicio({ userId: 'user_a', numeros: meus({ numeros: seguidos(1) }) });
  const em = html.indexOf('número da sorte');
  assert.ok(html.indexOf('role="search"') < em && em < html.indexOf('<h1'));
  assert.match(html, /<footer[\s\S]*href="\/mercado-premiado"[^>]*>Mercado Premiado</, 'rodapé leva às regras, com a mesma leitura');
  assert.deepEqual(lidos, ['meus']);
});

test('Início: desligado ou com falha não mostra faixa; visitante só lê o resumo com a página pública pronta', async () => {
  for (const numeros of [null, DESLIGADO]) assert.doesNotMatch((await inicio({ userId: 'user_a', numeros, pronta: true })).html, /da sorte|minha-conta\/numeros|mercado-premiado/);
  const resumoDaRegiao = { ligado: true, fechaEm: FECHA, premio: null, ultimo: null };
  const fechado = await inicio({ resumoDaRegiao });
  assert.deepEqual(fechado.lidos, []);
  assert.doesNotMatch(fechado.html, /Premiado/);
  const aberto = await inicio({ resumoDaRegiao, pronta: true });
  assert.deepEqual(aberto.lidos, [REGIAO]);
  assert.match(aberto.html, /href="\/mercado-premiado"/);
  assert.deepEqual((await inicio({ resumoDaRegiao, pronta: true, regiao: null })).lidos, []);
});

// ---------------------------------------------------------------- Minha conta

async function conta(meusNumeros) {
  const { default: Pagina } = carregar('src/app/(conta)/minha-conta/page.tsx', {
    '@clerk/nextjs': { SignOutButton: ({ children }) => children },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ perfil: { nome: 'Ana' }, vitrine: null, rascunhos: 0 }) },
    '@/lib/dados/navegacao-lojista': { atalhoLoja: async () => null },
    '@/lib/dados/radar': { avisosNaoLidos: async () => 0 },
    '@/lib/dados/conversas': { conversasLigadas: async () => false },
    '@/lib/dados/premiado': { meusNumeros },
  });
  return renderToStaticMarkup(await Pagina());
}

test('Minha conta: Meus números é o primeiro de "Compras e avisos", e some se desligado ou com falha', async () => {
  const html = await conta(async () => meus({ numeros: seguidos(2) }));
  const lista = html.slice(html.indexOf('aria-label="Compras e avisos"'));
  assert.match(lista.slice(lista.indexOf('<ul')), /^<ul[^>]*><li[^>]*><a href="\/minha-conta\/numeros"/);
  assert.match(lista, /Meus números<\/span><span[^>]*>2 números</);
  for (const ler of [async () => null, async () => DESLIGADO]) assert.doesNotMatch(await conta(ler), /Meus números/);
});

// ---------------------------------------------------------------- sino e aviso

test('rota do sino: manda os números novos, e a falha deles não derruba a contagem', async () => {
  const pedir = async (novos, naoLidos = async () => 4) => carregar('src/app/api/notificacoes/resumo/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_a' }) },
    '@/lib/dados/radar': { avisosNaoLidos: naoLidos },
    '@/lib/dados/premiado': { numerosNovos: novos },
  }).GET(new Request('http://localhost/api/notificacoes/resumo'));
  assert.deepEqual(await (await pedir(async () => 3)).json(), { naoLidas: 4, numerosNovos: 3 });
  assert.deepEqual(await (await pedir(async () => 0)).json(), { naoLidas: 4, numerosNovos: 0 });
  const semNovos = await pedir(async () => null);
  assert.equal(semNovos.status, 200);
  assert.deepEqual(await semNovos.json(), { naoLidas: 4 });
  // As duas leituras saem juntas: a dos avisos só termina depois que a dos números começou.
  let soltar;
  const comecou = new Promise((r) => { soltar = r; });
  const r = await pedir(async () => { soltar(); return 1; }, async () => { await comecou; return 2; });
  assert.deepEqual(await r.json(), { naoLidas: 2, numerosNovos: 1 });
});

/** Roda componentes do navegador sem navegador: guarda estado e efeitos entre um desenho e outro. */
function palco(t, elemento) {
  global.window = new EventTarget();
  Object.assign(global.window, { setInterval: () => 1, clearInterval() {}, setTimeout: () => 1, clearTimeout() {} });
  global.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  t.after(() => { delete global.window; delete global.document; });
  const guardado = new Map();
  let onde = '', indice = 0;
  const efeitos = [];
  const caixa = (criar) => {
    const chave = `${onde}#${indice++}`;
    if (!guardado.has(chave)) guardado.set(chave, criar());
    return guardado.get(chave);
  };
  const react = {
    ...React,
    useState(inicial) {
      const c = caixa(() => ({ v: typeof inicial === 'function' ? inicial() : inicial }));
      return [c.v, (v) => { c.v = typeof v === 'function' ? v(c.v) : v; }];
    },
    useRef: (inicial) => caixa(() => ({ current: inicial })),
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn,
    useEffect(fn, deps) {
      const c = caixa(() => ({}));
      if (!c.deps || !deps || deps.some((d, i) => !Object.is(d, c.deps[i]))) { c.deps = deps; efeitos.push([c, fn]); }
    },
    useTransition: () => [false, (fn) => { fn(); }],
  };
  function percorrer(filhos, caminho, nos) {
    React.Children.forEach(filhos, (e, i) => {
      if (typeof e === 'string' || typeof e === 'number') return void nos.push({ texto: String(e) });
      if (!React.isValidElement(e)) return;
      const aqui = `${caminho}/${e.key ?? i}`;
      if (typeof e.type === 'function') {
        onde = aqui;
        indice = 0;
        return percorrer(e.type(e.props), aqui, nos);
      }
      if (typeof e.type === 'string') nos.push({ tipo: e.type, props: e.props });
      percorrer(e.props.children, aqui, nos);
    });
  }
  return {
    react,
    async desenhar() {
      const nos = [];
      percorrer(elemento(), '', nos);
      for (const [c, fn] of efeitos.splice(0)) { c.sair?.(); c.sair = fn(); }
      await turno();
      await turno();
      return {
        nos,
        texto: nos.map((n) => n.texto ?? '').join(' ').replace(/\s+/g, ' '),
        achar: (tipo, teste = () => true) => nos.find((n) => n.tipo === tipo && teste(n.props)),
        /** O controle que mostra exatamente este texto. */
        controle(nome) {
          const i = nos.findIndex((n) => n.texto?.trim() === nome);
          return i < 0 ? undefined : nos.slice(0, i).findLast((n) => n.tipo)?.props;
        },
      };
    },
  };
}

test('sino: aceita resposta sem números novos ou com valor estranho, e conta de novo a mesma quantia', async (t) => {
  let ultima, useContagem, corpo;
  const p = palco(t, () => React.createElement(function Sino() { ultima = useContagem('/api/notificacoes/resumo', 'olaki:avisos', '/minha-conta/notificacoes'); return null; }));
  t.mock.method(global, 'fetch', async () => Response.json(corpo));
  const clerk = {}, router = {};
  ({ useContagem } = carregar('src/hooks/use-contagem.ts', { react: p.react, '@clerk/nextjs': { useClerk: () => clerk }, 'next/navigation': { usePathname: () => '/', useRouter: () => router } }));
  const ler = async (novo) => {
    corpo = novo;
    await p.desenhar();
    window.dispatchEvent(new Event('olaki:avisos'));
    for (let i = 0; i < 5; i++) await turno();
    await p.desenhar();
    return ultima;
  };
  for (const numerosNovos of [undefined, 'x', -1, 1.5]) {
    assert.deepEqual(await ler({ naoLidas: 2, numerosNovos }), { total: 2, falhou: false, numerosNovos: null }, String(numerosNovos));
  }
  // Zero confirmado é diferente de "não deu para saber".
  assert.deepEqual((await ler({ naoLidas: 2, numerosNovos: 0 })).numerosNovos, { quantos: 0 });
  const primeira = (await ler({ naoLidas: 2, numerosNovos: 3 })).numerosNovos;
  const segunda = (await ler({ naoLidas: 2, numerosNovos: 3 })).numerosNovos;
  assert.deepEqual([primeira, segunda], [{ quantos: 3 }, { quantos: 3 }]);
  assert.notEqual(segunda, primeira);
  assert.equal((await ler({ numerosNovos: 3 })).falhou, true); // quem manda no sino continua sendo naoLidas
});

function aviso(t, { marcar = async () => true } = {}) {
  const estado = { caminho: '/', avisos: [], marcados: 0, fechados: [], atualizou: 0 };
  let AvisoNumeros, novos = null;
  const p = palco(t, () => React.createElement(AvisoNumeros, { novos }));
  const gerente = { toasts: estado.avisos, add: (a) => { estado.avisos.push(a); return a.id; }, close: (id) => { estado.fechados.push(id); } };
  ({ AvisoNumeros } = carregar('src/components/premiado/aviso-numeros.tsx', {
    react: p.react,
    'next/link': { __esModule: true, default: 'Link' },
    'next/navigation': { usePathname: () => estado.caminho, useRouter: () => ({ refresh: () => { estado.atualizou++; } }) },
    '@/components/ui/botao': { classesBotao: () => '' },
    '@base-ui/react/toast': { Toast: { Provider: 'Provider', Portal: 'Portal', Viewport: 'Viewport', Root: 'Root', Title: 'Title', useToastManager: () => gerente } },
    [ACOES]: { marcarNumerosVistos: async () => { estado.marcados++; return marcar(); } },
  }));
  return { ...estado, estado, async ler(quantos) { novos = quantos === null ? null : { quantos }; await p.desenhar(); return p.desenhar(); } };
}

test('aviso ao ganhar: diz quantos, leva a Meus números, marca como visto e não repete', async (t) => {
  const a = aviso(t);
  await a.ler(null);
  assert.deepEqual([a.avisos.length, a.estado.marcados], [0, 0]);
  const tela = await a.ler(1);
  assert.deepEqual(a.avisos.map((x) => x.title), ['Você ganhou 1 número da sorte']);
  assert.equal(a.estado.marcados, 1);
  assert.equal(tela.achar('Viewport').props['aria-label'], 'Avisos de números da sorte');
  assert.equal(a.estado.atualizou, 0); // fora de Meus números, a tela não muda
  const ver = tela.achar('Link').props;
  assert.equal(ver.href, '/minha-conta/numeros');
  ver.onClick();
  assert.deepEqual(a.fechados, [a.avisos[0].id]);
  await a.ler(null);
  assert.equal(a.avisos.length, 1);
  await a.ler(3); // ganhou mais depois
  assert.equal(a.avisos[1].title, 'Você ganhou 3 números da sorte');
  assert.equal(a.estado.marcados, 2);
  await a.ler(1); // menos que o último aviso, mas todos novos
  assert.equal(a.avisos.length, 3);
});

test('aviso ao ganhar: se não deu para marcar, tenta de novo sem repetir o aviso', async (t) => {
  for (const marcar of [async () => false, async () => { throw new Error('rede'); }]) {
    const a = aviso(t, { marcar });
    await a.ler(2);
    await a.ler(2);
    assert.deepEqual([a.avisos.length, a.estado.marcados], [1, 2]);
    await a.ler(5);
    assert.equal(a.avisos.length, 2);
  }
});

test('aviso ao ganhar: não marca duas vezes enquanto a primeira não responde', async (t) => {
  const a = aviso(t, { marcar: () => new Promise(() => {}) });
  await a.ler(2);
  await a.ler(2);
  assert.deepEqual([a.avisos.length, a.estado.marcados], [1, 1]);
});

test('aviso ao ganhar: a marca foi guardada mas a resposta se perdeu; o zero confirmado libera o próximo aviso', async (t) => {
  const a = aviso(t, { marcar: async () => false });
  await a.ler(5);
  await a.ler(null); // não deu para saber: continua lembrando dos 5
  await a.ler(5);
  assert.equal(a.avisos.length, 1);
  const marcados = a.estado.marcados;
  await a.ler(0);
  assert.equal(a.estado.marcados, marcados); // nada novo, nada a marcar
  await a.ler(3);
  assert.deepEqual(a.avisos.map((x) => x.title), ['Você ganhou 5 números da sorte', 'Você ganhou 3 números da sorte']);
});

test('aviso ao ganhar: com Meus números aberta, atualiza a tela uma vez por ganho, sem aviso por cima', async (t) => {
  const a = aviso(t);
  a.estado.caminho = '/minha-conta/numeros';
  await a.ler(2);
  assert.deepEqual([a.avisos.length, a.estado.marcados, a.estado.atualizou], [0, 1, 1]);
  await a.ler(0);
  assert.equal(a.estado.atualizou, 1);
  await a.ler(1);
  assert.deepEqual([a.estado.marcados, a.estado.atualizou], [2, 2]);
});

test('aviso ao ganhar: se não deu para marcar, Meus números não atualiza de novo pelos mesmos', async (t) => {
  const a = aviso(t, { marcar: async () => false });
  a.estado.caminho = '/minha-conta/numeros';
  for (const quantos of [2, 2, 2]) await a.ler(quantos);
  assert.deepEqual([a.avisos.length, a.estado.marcados, a.estado.atualizou], [0, 3, 1]);
  await a.ler(3);
  assert.equal(a.estado.atualizou, 2);
});

test('aviso ao ganhar: o número que a pessoa acabou de pegar não atualiza a tela outra vez, mas o do amigo sim', async (t) => {
  const pegar = () => window.dispatchEvent(new CustomEvent('olaki:avisos', { detail: { pegos: 1 } }));
  for (const [lidos, atualizou] of [[1, 0], [6, 1]]) {
    const a = aviso(t);
    a.estado.caminho = '/minha-conta/numeros';
    await a.ler(0);
    window.dispatchEvent(new Event('olaki:avisos')); // das outras telas, sem quantidade
    pegar();
    await a.ler(lidos);
    assert.deepEqual([a.avisos.length, a.estado.marcados, a.estado.atualizou], [0, 1, atualizou], String(lidos));
  }
});

test('o sino entrega os números novos ao aviso', () => {
  const novos = { quantos: 2 };
  const AvisoNumeros = () => null;
  const { SinoAvisos } = carregar('src/components/conta/sino-avisos.tsx', {
    'next/navigation': { usePathname: () => '/' }, '@clerk/nextjs': {}, './botoes-aviso': {},
    '@/hooks/use-contagem': { useContagem: () => ({ total: 1, falhou: false, numerosNovos: novos }) },
    '@/components/premiado/aviso-numeros': { AvisoNumeros },
  });
  const aviso = React.Children.toArray(SinoAvisos().props.children).find((e) => e.type === AvisoNumeros);
  assert.equal(aviso.props.novos, novos);
});

// ---------------------------------------------------------------- pegar número e indicar, no navegador

const PECAS = {
  '@/components/ui/botao': { Botao: 'Botao', classesBotao: () => '' }, '@/components/ui/campo': { Campo: 'Campo' },
  '@/components/ui/skeleton': { Skeleton: 'Skeleton' },
};
const comPecas = (arquivo, mocks) => carregar(arquivo, { ...PECAS, ...mocks }, { opcionais: [...Object.keys(PECAS), 'qrcode'] });
function ouvirSino() {
  const sino = { vezes: 0, pegos: [] };
  window.addEventListener('olaki:avisos', (e) => { sino.vezes++; sino.pegos.push(e.detail?.pegos); });
  return sino;
}

test('botão de pegar número: mostra o número, chama o sino e o recado fica quando a página atualiza', async (t) => {
  let PegarNumero, situacao = 'pode';
  const p = palco(t, () => React.createElement(PegarNumero, { situacao, volta: 'na segunda', temOutro: false }));
  ({ PegarNumero } = comPecas('src/components/premiado/pegar-numero.tsx', { react: p.react, [ACOES]: { pegarNumero: async () => ({ ok: true, numero: '12345' }) } }));
  const sino = ouvirSino();
  const antes = await p.desenhar();
  assert.ok(antes.achar('p', (x) => x.role === 'status')); // já existe antes do toque: o leitor de tela lê a mudança
  antes.controle('Pegar meu número').onClick();
  await turno();
  situacao = 'ja_pegou'; // o que a página nova manda
  const tela = await p.desenhar();
  assert.match(tela.texto, /Seu número é 12345\./);
  assert.match(tela.texto, /Volte na segunda para pegar outro\./);
  assert.ok(!tela.achar('Botao'));
  assert.equal(sino.vezes, 1);
});

test('botão de pegar número: vários no plural; recado do banco e queda de rede aparecem, sem chamar o sino', async (t) => {
  for (const [pegarNumero, texto, vezes, cor] of [
    [async () => ({ ok: true, numero: '12345, 00007' }), /Seus números são 12345, 00007\./, 1, /text-verde-escuro/],
    [async () => ({ ok: false, aviso: 'Hoje não é dia de pegar número.' }), /Hoje não é dia/, 0, /text-texto/],
    [async () => ({ ok: false, erro: true, aviso: 'Não deu. Tente de novo.' }), /Tente de novo/, 0, /text-perigo/],
    [async () => { throw new Error('rede'); }, /Tente de novo/, 0, /text-perigo/],
  ]) {
    let PegarNumero;
    const p = palco(t, () => React.createElement(PegarNumero, { situacao: 'pode', volta: 'na segunda', temOutro: false }));
    ({ PegarNumero } = comPecas('src/components/premiado/pegar-numero.tsx', { react: p.react, [ACOES]: { pegarNumero } }));
    const sino = ouvirSino();
    (await p.desenhar()).controle('Pegar meu número').onClick();
    await turno();
    const tela = await p.desenhar();
    assert.match(tela.texto, texto);
    assert.match(tela.achar('p', (x) => x.role === 'status').props.className, cor);
    assert.equal(sino.vezes, vezes);
    if (vezes) assert.deepEqual(sino.pegos, [2]);
  }
});

test('botão de pegar número: quando ele some, o foco do teclado vai para o recado, sem roubar de outro lugar', async (t) => {
  for (const [perdido, esperado] of [[true, 1], [false, 0]]) {
    let PegarNumero, situacao = 'pode', focos = 0;
    const p = palco(t, () => React.createElement(PegarNumero, { situacao, volta: 'na segunda', temOutro: false }));
    ({ PegarNumero } = comPecas('src/components/premiado/pegar-numero.tsx', { react: p.react, [ACOES]: { pegarNumero: async () => ({ ok: true, numero: '12345' }) } }));
    document.body = {};
    document.activeElement = {};
    const antes = await p.desenhar();
    const recado = antes.achar('p', (x) => x.role === 'status').props;
    assert.equal(recado.tabIndex, -1);
    recado.ref.current = { focus: () => { focos++; } };
    antes.controle('Pegar meu número').onClick();
    await turno();
    await p.desenhar();
    assert.equal(focos, 0); // o botão ainda está na tela
    situacao = 'ja_pegou';
    if (perdido) document.activeElement = document.body;
    await p.desenhar();
    await p.desenhar();
    assert.equal(focos, esperado);
  }
});

const URL_LINK = 'https://mercadodaregiao.com.br/i/ABCD234';
function indicar(t, respostas, { navegador = {}, qr = async () => 'data:image/png;base64,AA' } = {}) {
  let LinkIndicacao;
  const antes = Object.getOwnPropertyDescriptor(global, 'navigator');
  Object.defineProperty(global, 'navigator', { configurable: true, value: navegador });
  t.after(() => Object.defineProperty(global, 'navigator', antes));
  const p = palco(t, () => React.createElement(LinkIndicacao, { indicou: 5, indicado: 2, exigeAcao: false }));
  ({ LinkIndicacao } = comPecas('src/components/premiado/link-indicacao.tsx', { react: p.react, qrcode: { toDataURL: qr }, [ACOES]: { linkDeIndicacao: async () => { const r = respostas.shift(); if (r instanceof Error) throw r; return r; } } }));
  return p;
}
const comLink = () => [{ ok: true, url: URL_LINK }];

test('indicar: busca o link ao abrir, com esqueleto, e compartilha na hora do toque', async (t) => {
  const enviados = [];
  const p = indicar(t, comLink(), { navegador: { share: async (d) => { enviados.push(d); } } });
  const primeira = await p.desenhar();
  const esperando = (x) => x['aria-label'] === 'Preparando seu link';
  assert.ok(primeira.achar('div', esperando));
  assert.ok(!primeira.achar('Botao'));
  const tela = await p.desenhar();
  assert.ok(!tela.achar('div', esperando));
  tela.controle('Compartilhar').onClick();
  assert.deepEqual(enviados.map((e) => e.url), [URL_LINK]); // sem nenhuma espera no meio
  await turno();
  assert.doesNotMatch((await p.desenhar()).texto, /Copie/);
});

test('indicar: cancelar não é erro; copia; sem área de transferência o link aparece num campo', async (t) => {
  const cancelou = indicar(t, comLink(), { navegador: { share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } } });
  await cancelou.desenhar();
  (await cancelou.desenhar()).controle('Compartilhar').onClick();
  await turno();
  assert.ok(!(await cancelou.desenhar()).achar('Campo'));

  const copiados = [];
  const copia = indicar(t, comLink(), { navegador: { clipboard: { writeText: async (x) => { copiados.push(x); } } } });
  await copia.desenhar();
  (await copia.desenhar()).controle('Copiar link').onClick();
  await turno();
  assert.match((await copia.desenhar()).texto, /Link copiado\./);
  assert.deepEqual(copiados, [URL_LINK]);

  const sem = indicar(t, comLink());
  await sem.desenhar();
  (await sem.desenhar()).controle('Copiar link').onClick();
  await turno();
  const campo = (await sem.desenhar()).achar('Campo').props;
  assert.deepEqual([campo.value, campo.readOnly], [URL_LINK, true]);
});

test('indicar: sem código, diz o motivo; "Tentar de novo" busca outra vez', async (t) => {
  const zap = indicar(t, [{ ok: false, motivo: 'whatsapp' }]);
  await zap.desenhar();
  assert.match((await zap.desenhar()).texto, /Confirme seu WhatsApp para indicar amigos/);
  for (const primeira of [{ ok: false, motivo: 'tentar' }, new Error('rede')]) {
    const p = indicar(t, [primeira, ...comLink()]);
    await p.desenhar();
    (await p.desenhar()).controle('Tentar de novo').onClick();
    await p.desenhar();
    assert.ok((await p.desenhar()).controle('Compartilhar'));
  }
});

test('indicar: o QR só é feito quando a pessoa abre, e dá para tentar de novo se falhar', async (t) => {
  const feitos = [];
  let falha = true;
  const p = indicar(t, comLink(), { qr: async (u) => { feitos.push(u); if (falha) throw new Error('x'); return 'data:image/png;base64,AA'; } });
  await p.desenhar();
  const fechado = await p.desenhar();
  assert.deepEqual(feitos, []);
  fechado.achar('details').props.onToggle({ currentTarget: { open: true } });
  await p.desenhar();
  await turno();
  assert.deepEqual(feitos, [URL_LINK]);
  falha = false;
  (await p.desenhar()).controle('Gerar de novo').onClick();
  await p.desenhar();
  await turno();
  assert.match((await p.desenhar()).achar('img').props.src, /^data:image/);
});

// ---------------------------------------------------------------- quem ganha número chama o sino

test('marcar como vendido chama o sino; pausar e venda que falhou, não', async (t) => {
  const menu = { DropdownMenu: 'Menu', DropdownMenuContent: 'Conteudo', DropdownMenuItem: 'Item', DropdownMenuTrigger: 'Mais' };
  for (const [ok, botao, vezes] of [[true, 'Sim, vendi pelo Mercado da Região', 1], [true, 'Não, vendi por fora', 1], [false, 'Sim, vendi pelo Mercado da Região', 0]]) {
    let AcoesAnuncio;
    const p = palco(t, () => React.createElement(AcoesAnuncio, { id: 'a', status: 'ativo', titulo: 'Mesa' }));
    const retorno = (status) => async () => (ok ? { ok: true, dados: status } : { ok: false, erro: { mensagem: 'não deu' } });
    ({ AcoesAnuncio } = comPecas('src/components/conta/acoes-anuncio.tsx', {
      react: p.react, 'next/link': { __esModule: true, default: 'Link' }, 'next/navigation': { useRouter: () => ({ replace() {} }) },
      '@/components/anunciar/fila-local': {}, '@/components/ui/dropdown-menu': menu, '@/components/ui/alert': { Alert: 'Alert' },
      '@/app/(conta)/minha-conta/anuncios/actions': { marcarVendido: retorno('vendido'), pausarAnuncio: retorno('pausado') },
    }));
    const sino = ouvirSino();
    (await p.desenhar()).achar('Item', (x) => x.onClick && !x.variant).props.onClick();
    (await p.desenhar()).controle('Pausar anúncio').onClick();
    await turno();
    assert.equal(sino.vezes, 0);
    (await p.desenhar()).controle('Vendi').onClick();
    (await p.desenhar()).controle(botao).onClick();
    await turno();
    assert.equal(sino.vezes, vezes, botao);
  }
});

test('chegar na tela de sucesso chama o sino uma vez', async (t) => {
  let AvisarSino;
  const p = palco(t, () => React.createElement(AvisarSino));
  ({ AvisarSino } = carregar('src/components/premiado/avisar-sino.tsx', { react: p.react }));
  const sino = ouvirSino();
  await p.desenhar();
  await p.desenhar();
  assert.equal(sino.vezes, 1);
});

test('anúncio publicado e pedido no ar chamam o sino; em análise, não', async () => {
  const AvisarSino = () => React.createElement('i', { 'data-sino': true });
  const id = '80000000-0000-4000-8000-000000000001';
  for (const [status, esperado] of [['ativo', true], ['em_analise', false]]) {
    const { default: Pronto } = carregar('src/app/(conta)/anunciar/pronto/page.tsx', {
      '@clerk/nextjs/server': {}, 'next/navigation': { notFound() {}, redirect() {} }, '@/lib/supabase/server': {},
      '@/components/assistente/retomar': {}, '@/components/anunciar/botao-novo-rascunho': { BotaoNovoRascunho: () => null },
      '@/lib/dados/anuncios': { anuncioDaLoja: async () => ({ id, status, titulo: 'Mesa', vitrine_id: 'v' }) },
      '@/lib/dados/conta': { contaDaLoja: async () => null },
      '@/components/premiado/avisar-sino': { AvisarSino },
    });
    assert.equal(renderToStaticMarkup(await Pronto({ searchParams: Promise.resolve({ id }) })).includes('data-sino'), esperado, status);
  }
  for (const [status, novo, esperado] of [['aberto', '1', true], ['aberto', undefined, false], ['em_analise', '1', false]]) {
    const { default: Pedido } = carregar('src/app/radar/pedido/[id]/page.tsx', {
      '@clerk/nextjs/server': {}, 'next/navigation': { notFound() {}, redirect() {} }, '@/components/assistente/retomar': {},
      '@/lib/dados/radar': {
        pedidoRadar: async () => ({ id, sou_comprador: true, titulo: 'Mesa', status, situacao: status, modo_contato: 'propostas_prazo', visibilidade: 'lojas', expira_em: '2027-02-01T00:00:00Z', propostas_ate: null, preco_min_centavos: null, preco_max_centavos: null, cidade: 'Corrente' }),
        propostasDoPedido: async () => [], pedidoArquivado: async () => false, indicacoesDoPedido: async () => [], cidadesDoMeuPedido: async () => [],
      },
      '@/components/radar/propostas-recebidas': { PropostasRecebidas: () => null }, '@/components/radar/acoes-pedido': { AcoesPedido: () => null, DestaquePrazo: () => null },
      '@/components/premiado/avisar-sino': { AvisarSino },
    });
    const html = renderToStaticMarkup(await Pedido({ params: Promise.resolve({ id }), searchParams: Promise.resolve({ novo }) }));
    assert.equal(html.includes('data-sino'), esperado, `${status} ${novo}`);
  }
});

// ---------------------------------------------------------------- lembrete no aparelho

const CHAVE = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]);
const ANDROID = 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const ENDERECO = 'https://web.push.apple.com/teste';

/** Um navegador de mentira. `passos` guarda a ordem do que foi pedido a ele e ao servidor. */
function lembrete(t, { ua = ANDROID, toques = 5, suporte = true, instalado = false, permissao = 'default', resposta = 'granted', inscrito = null, servidor = {}, falhaInscrever = false, demora = null, pronto = true, saida = null } = {}) {
  let LigarLembrete;
  const passos = [];
  const fazerInscricao = (chave) => ({ endpoint: ENDERECO, options: { applicationServerKey: new Uint8Array(chave).buffer }, unsubscribe: async () => { passos.push('sai do navegador'); await saida; atual = null; return true; } });
  let atual = inscrito && fazerInscricao(inscrito);
  const registro = { pushManager: {
    getSubscription: async () => atual,
    subscribe: async (o) => { passos.push('inscreve'); assert.equal(o.userVisibleOnly, true); if (falhaInscrever) throw new Error('serviço fora'); await demora; atual = fazerInscricao(o.applicationServerKey); return atual; },
  } };
  const navegador = { userAgent: ua, maxTouchPoints: toques, standalone: instalado };
  if (suporte) navegador.serviceWorker = { getRegistration: async () => (inscrito ? registro : undefined), register: async (arquivo) => { passos.push(`instala ${arquivo}`); return registro; }, ready: pronto ? Promise.resolve(registro) : new Promise(() => {}) };
  const antes = Object.getOwnPropertyDescriptor(global, 'navigator');
  Object.defineProperty(global, 'navigator', { configurable: true, value: navegador });
  const p = palco(t, () => React.createElement(LigarLembrete, { chave: CHAVE.toString('base64url') }));
  const Notificacao = { permission: permissao, requestPermission: () => { passos.push('pergunta'); return Promise.resolve(resposta).then((r) => { Notificacao.permission = r; return r; }); } };
  window.matchMedia = () => ({ matches: instalado });
  if (suporte) { window.PushManager = function PushManager() {}; window.Notification = Notificacao; global.Notification = Notificacao; }
  document.body = {};
  t.after(() => { Object.defineProperty(global, 'navigator', antes); delete global.Notification; });
  const acao = (nome, padrao) => async (endpoint) => { assert.equal(endpoint, ENDERECO); passos.push(nome); const r = servidor[nome] ?? padrao; if (r instanceof Error) throw r; return r; };
  ({ LigarLembrete } = comPecas('src/components/premiado/ligar-lembrete.tsx', { react: p.react, [ACOES]: { ligarLembrete: acao('guarda', true), desligarLembrete: acao('tira', true), lembreteLigado: acao('confere', true) } }));
  const abrir = async () => { await p.desenhar(); return p.desenhar(); };
  const tocar = async (nome) => { (await p.desenhar()).controle(nome).onClick(); for (let i = 0; i < 4; i++) await turno(); return p.desenhar(); };
  const voltar = async (nova) => { Notificacao.permission = nova; document.dispatchEvent(new Event('visibilitychange')); await turno(); await turno(); return p.desenhar(); };
  return { ...p, passos, abrir, tocar, voltar, inscricao: () => atual };
}
const CONVITE = 'Receba um lembrete nos dias de pegar número.';

test('lembrete: enquanto confere, guarda o lugar do convite sem mostrar, sem foco e sem ler em voz alta', (t) => {
  const { LigarLembrete } = carregar('src/components/premiado/ligar-lembrete.tsx', { [ACOES]: {} });
  const html = renderToStaticMarkup(React.createElement(LigarLembrete, { chave: CHAVE.toString('base64url') }));
  const [, frase] = html.match(/(<p [^>]*>)Receba um lembrete/), [botao] = html.match(/<button [^>]*>/);
  for (const peca of [frase, botao]) {
    assert.match(peca, /aria-hidden="true"/);
    assert.match(peca, /class="[^"]*\binvisible\b/);
  }
  assert.match(botao, /tabindex="-1"/i);
  assert.doesNotMatch(html, /<details/);
});

test('lembrete: desligado convida, sem pedir permissão nem instalar nada ao abrir a tela', async (t) => {
  const l = lembrete(t);
  const tela = await l.abrir();
  assert.match(tela.texto, new RegExp(CONVITE));
  const botao = tela.controle('Ligar lembrete');
  assert.ok(!botao['aria-hidden'] && botao.tabIndex !== -1 && !/invisible/.test(botao.className ?? ''));
  assert.doesNotMatch(tela.texto, /ligado neste aparelho/);
  assert.deepEqual(l.passos, []);
});

test('lembrete: só diz "ligado" se o servidor confirmar este aparelho nesta conta', async (t) => {
  const sim = lembrete(t, { permissao: 'granted', inscrito: CHAVE });
  const tela = await sim.abrir();
  assert.match(tela.texto, /Lembrete ligado neste aparelho\./);
  assert.ok(tela.controle('Desligar') && !tela.controle('Ligar lembrete'));
  for (const mais of [{ servidor: { confere: false } }, { servidor: { confere: new Error('rede') } }, { inscrito: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 9)]) }, { permissao: 'default' }]) {
    const nao = await lembrete(t, { permissao: 'granted', inscrito: CHAVE, ...mais }).abrir();
    assert.ok(nao.controle('Ligar lembrete'), JSON.stringify(mais));
    assert.doesNotMatch(nao.texto, /ligado neste aparelho/);
  }
});

test('lembrete: bloqueado no navegador explica e não mostra botão que não funciona', async (t) => {
  const tela = await lembrete(t, { permissao: 'denied' }).abrir();
  assert.match(tela.texto, /Os avisos deste site estão bloqueados neste aparelho\. Libere nas configurações do navegador e volte aqui\./);
  assert.ok(!tela.achar('Botao'));
});

test('lembrete: quem libera os avisos nas configurações e volta vê a tela atualizada', async (t) => {
  const l = lembrete(t, { resposta: 'denied' });
  await l.abrir();
  assert.match((await l.tocar('Ligar lembrete')).texto, /bloqueados/);
  assert.match((await l.voltar('denied')).texto, /bloqueados/); // voltou sem liberar
  const tela = await l.voltar('default');
  assert.doesNotMatch(tela.texto, /bloqueados/);
  assert.ok(tela.controle('Ligar lembrete'));
  const ligado = lembrete(t, { permissao: 'denied', inscrito: CHAVE });
  await ligado.abrir();
  assert.ok((await ligado.voltar('granted')).controle('Desligar'));
  await ligado.voltar('granted'); // fora do "bloqueado" ninguém fica ouvindo
  assert.deepEqual(ligado.passos, ['confere']);
});

test('lembrete: ligar desiste em 15 segundos, devolve o botão, e a resposta atrasada não muda a tela', async (t) => {
  let chegar;
  const l = lembrete(t, { demora: new Promise((r) => { chegar = r; }) });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.ok((await l.tocar('Ligar lembrete')).achar('Botao').props.carregando);
  t.mock.timers.tick(14_000);
  await turno();
  assert.ok((await l.desenhar()).achar('Botao').props.carregando);
  t.mock.timers.tick(1_500);
  await turno();
  const conferirErro = (tela) => {
    assert.match(tela.texto, /Não conseguimos ligar o lembrete\. Tente de novo\./);
    assert.ok(tela.controle('Ligar lembrete') && !tela.achar('Botao').props.carregando);
  };
  conferirErro(await l.desenhar());
  chegar();
  for (let i = 0; i < 4; i++) await turno();
  conferirErro(await l.desenhar());
  assert.ok(!l.passos.includes('guarda')); // o servidor não manda nada para este aparelho: "desligado" é verdade
  await l.tocar('Ligar lembrete'); // tentar de novo aproveita a que chegou tarde
  assert.match((await l.desenhar()).texto, /Lembrete ligado neste aparelho\./);
});

/** Uma resposta que só chega quando o teste manda. */
function tardia() {
  let chegar;
  const espera = new Promise((r) => { chegar = r; });
  return { espera, chegar: async (valor) => { chegar(valor); for (let i = 0; i < 6; i++) await turno(); } };
}
/** Passa o tempo dos relógios do teste e deixa o que dependia deles acontecer. */
async function passar(t, ms) { t.mock.timers.tick(ms); for (let i = 0; i < 6; i++) await turno(); }
const NAO_LIGOU = /Não conseguimos ligar o lembrete\. Tente de novo\./;
const NAO_DESLIGOU = /Não conseguimos desligar o lembrete\. Tente de novo\./;

test('lembrete: se o navegador nunca fica pronto, ligar para em 15 segundos com o erro e o botão de volta', async (t) => {
  const l = lembrete(t, { pronto: false });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await l.tocar('Ligar lembrete');
  await passar(t, 14_500);
  assert.ok((await l.desenhar()).achar('Botao').props.carregando);
  await passar(t, 1_000);
  const tela = await l.desenhar();
  assert.match(tela.texto, NAO_LIGOU);
  assert.ok(tela.controle('Ligar lembrete') && !tela.achar('Botao').props.carregando);
  assert.deepEqual(l.passos, ['pergunta', 'instala /sw.js']); // nem inscreveu, nem guardou
});

test('lembrete: se o servidor não responde ao ligar, para em 15 segundos, desfaz no navegador e, se ele guardar depois, tira', async (t) => {
  const guarda = tardia();
  const l = lembrete(t, { servidor: { guarda: guarda.espera } });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await l.tocar('Ligar lembrete');
  await passar(t, 14_500);
  assert.ok((await l.desenhar()).achar('Botao').props.carregando);
  await passar(t, 1_000);
  const conferirErro = (tela) => {
    assert.match(tela.texto, NAO_LIGOU);
    assert.ok(tela.controle('Ligar lembrete') && !tela.achar('Botao').props.carregando);
  };
  conferirErro(await l.desenhar());
  assert.equal(l.inscricao(), null, 'o navegador não recebe mais nada');
  assert.ok(!l.passos.includes('tira'));
  await guarda.chegar(true);
  assert.deepEqual(l.passos.slice(-2), ['sai do navegador', 'tira'], 'o que ficou guardado tarde sai do servidor');
  conferirErro(await l.desenhar());
});

test('lembrete: a resposta atrasada de uma tentativa não desfaz a seguinte, que deu certo', async (t) => {
  const guarda = tardia();
  const servidor = { guarda: guarda.espera };
  const l = lembrete(t, { servidor });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await l.tocar('Ligar lembrete');
  await passar(t, 15_500);
  servidor.guarda = true;
  await l.tocar('Ligar lembrete');
  assert.match((await l.desenhar()).texto, /Lembrete ligado neste aparelho\./);
  await guarda.chegar(true);
  assert.ok(!l.passos.includes('tira') && l.inscricao());
  assert.ok((await l.desenhar()).controle('Desligar'));
});

test('lembrete: se nem o navegador desfaz, o botão volta assim mesmo', async (t) => {
  const l = lembrete(t, { servidor: { guarda: false }, saida: new Promise(() => {}) });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  assert.ok((await l.tocar('Ligar lembrete')).achar('Botao').props.carregando);
  await passar(t, 3_000);
  const tela = await l.desenhar();
  assert.match(tela.texto, NAO_LIGOU);
  assert.ok(!tela.achar('Botao').props.carregando);
});

test('lembrete: se o servidor não responde ao desligar, para em 15 segundos e continua ligado; se tirar depois, a tela diz', async (t) => {
  const tira = tardia();
  const l = lembrete(t, { permissao: 'granted', inscrito: CHAVE, servidor: { tira: tira.espera } });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await l.tocar('Desligar');
  await passar(t, 14_500);
  assert.ok((await l.desenhar()).achar('Botao').props.carregando);
  await passar(t, 1_000);
  let tela = await l.desenhar();
  assert.match(tela.texto, NAO_DESLIGOU);
  assert.ok(tela.controle('Desligar') && !tela.achar('Botao').props.carregando, 'pode ainda receber: a tela não diz desligado');
  await l.tocar('Desligar'); // pode tentar de novo
  await tira.chegar(true);
  tela = await l.desenhar();
  assert.match(tela.texto, /Lembrete desligado neste aparelho\./);
  assert.ok(tela.controle('Ligar lembrete') && !tela.achar('Botao').props.carregando);
  assert.equal(l.inscricao(), null);
});

test('lembrete: desligar que chega tarde, sem outro toque, também corrige a tela; recusa tardia não muda nada', async (t) => {
  for (const [valor, botao, texto] of [[true, 'Ligar lembrete', /Lembrete desligado neste aparelho\./], [false, 'Desligar', NAO_DESLIGOU]]) {
    const tira = tardia();
    const l = lembrete(t, { permissao: 'granted', inscrito: CHAVE, servidor: { tira: tira.espera } });
    await l.abrir();
    t.mock.timers.enable({ apis: ['setTimeout'] });
    await l.tocar('Desligar');
    await passar(t, 15_500);
    assert.match((await l.desenhar()).texto, NAO_DESLIGOU);
    await tira.chegar(valor);
    const tela = await l.desenhar();
    assert.match(tela.texto, texto);
    assert.ok(tela.controle(botao));
    t.mock.timers.reset();
  }
});

test('lembrete: fora do servidor já está desligado, mesmo que o navegador não responda', async (t) => {
  const l = lembrete(t, { permissao: 'granted', inscrito: CHAVE, saida: new Promise(() => {}) });
  await l.abrir();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await l.tocar('Desligar');
  await passar(t, 3_000);
  const tela = await l.desenhar();
  assert.match(tela.texto, /Lembrete desligado neste aparelho\./);
  assert.ok(tela.controle('Ligar lembrete') && !tela.achar('Botao').props.carregando);
});

test('lembrete: iPhone e iPad fora da Tela de Início veem os passos, recolhidos', async (t) => {
  const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Safari/605.1.15';
  for (const ua of [IPHONE, IPAD]) {
    const tela = await lembrete(t, { ua, suporte: false }).abrir();
    const details = tela.achar('details');
    assert.ok(details && !details.props.open, ua);
    assert.match(tela.texto, /Como receber lembrete no iPhone/);
    for (const passo of [/Compartilhar/, /Adicionar à Tela de Início/, /ícone/, /Entre na sua conta/, /Meus números/]) assert.match(tela.texto, passo);
    assert.ok(!tela.achar('Botao'));
  }
  // Aberto pela Tela de Início, o iPhone liga como os outros
  assert.ok((await lembrete(t, { ua: IPHONE, instalado: true }).abrir()).controle('Ligar lembrete'));
});

test('lembrete: onde não funciona, nada aparece', async (t) => {
  for (const [nome, opcoes] of Object.entries({
    instagramAndroid: { ua: `${ANDROID} Instagram 300.0`, suporte: false },
    instagramIphone: { ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0', suporte: false },
    ...Object.fromEntries(['GSA/380.0.1', 'Instagram 300.0', '[FBAN/FBIOS;FBAV/480.0]', '[FBAV/480.0]', 'LinkedInApp/9.30', 'Line/14.1.0', 'Snapchat/12.90', 'BytedanceWebview/d8a21c6', 'musical_ly_35.1.0', 'Pinterest/iOS']
      .map((app) => [app, { ua: IPHONE.replace('Version/18.6', app), suporte: false }])),
    iphoneAntigo: { ua: IPHONE.replace('18_6', '16_3'), suporte: false },
    iphoneAntigoInstalado: { ua: IPHONE.replace('18_6', '16_3'), suporte: false, instalado: true },
    macSemToque: { ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.6 Safari/605.1.15', toques: 0, suporte: false },
  })) {
    const tela = await lembrete(t, opcoes).abrir();
    assert.equal(tela.texto.trim(), '', nome);
    assert.ok(!tela.achar('Botao') && !tela.achar('details'), nome);
  }
});

test('lembrete: ligar pergunta no próprio toque, antes de qualquer espera, e só então instala e guarda', async (t) => {
  const l = lembrete(t);
  const botao = (await l.abrir()).controle('Ligar lembrete');
  botao.onClick();
  assert.deepEqual(l.passos, ['pergunta']); // ainda dentro do toque: o iPhone não aceita depois
  for (let i = 0; i < 4; i++) await turno();
  assert.deepEqual(l.passos, ['pergunta', 'instala /sw.js', 'inscreve', 'guarda']);
  const tela = await l.desenhar();
  assert.match(tela.texto, /Lembrete ligado neste aparelho\./);
  assert.match(tela.achar('p', (x) => x.role === 'status').props.className, /text-sm/); // anunciado, e à vista
  assert.equal(tela.texto.match(/Lembrete ligado/g).length, 1);
  assert.ok(tela.controle('Desligar'));
});

test('lembrete: fechar a pergunta sem responder não é erro; negar explica', async (t) => {
  const fechou = lembrete(t, { resposta: 'default' });
  await fechou.abrir();
  const depois = await fechou.tocar('Ligar lembrete');
  assert.ok(depois.controle('Ligar lembrete'));
  assert.match(depois.texto, new RegExp(CONVITE));
  assert.doesNotMatch(depois.texto, /Não conseguimos|bloqueados/);
  assert.deepEqual(fechou.passos, ['pergunta']);
  const negou = lembrete(t, { resposta: 'denied' });
  await negou.abrir();
  const bloqueado = await negou.tocar('Ligar lembrete');
  assert.match(bloqueado.texto, /bloqueados neste aparelho/);
  assert.equal(bloqueado.texto.match(/bloqueados/g).length, 1);
  assert.ok(!bloqueado.achar('Botao'));
});

test('lembrete: se o servidor não guardar, desfaz no navegador, diz que não deu e o botão continua', async (t) => {
  for (const mais of [{ servidor: { guarda: false } }, { servidor: { guarda: new Error('rede') } }, { falhaInscrever: true }]) {
    const l = lembrete(t, mais);
    await l.abrir();
    const tela = await l.tocar('Ligar lembrete');
    assert.match(tela.texto, /Não conseguimos ligar o lembrete\. Tente de novo\./);
    assert.match(tela.achar('p', (x) => x.role === 'status').props.className, /text-perigo/);
    assert.ok(tela.controle('Ligar lembrete'));
    assert.equal(l.inscricao(), null);
  }
});

test('lembrete: inscrição feita com outra chave é refeita ao ligar', async (t) => {
  const l = lembrete(t, { permissao: 'granted', inscrito: Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 9)]) });
  await l.abrir();
  await l.tocar('Ligar lembrete');
  assert.deepEqual(l.passos, ['pergunta', 'instala /sw.js', 'sai do navegador', 'inscreve', 'guarda']);
  assert.deepEqual(Buffer.from(l.inscricao().options.applicationServerKey), CHAVE);
});

test('lembrete: desligar tira do servidor primeiro; se não der, continua ligado e diz', async (t) => {
  const l = lembrete(t, { permissao: 'granted', inscrito: CHAVE });
  await l.abrir();
  const tela = await l.tocar('Desligar');
  assert.deepEqual(l.passos, ['confere', 'tira', 'sai do navegador']);
  assert.match(tela.texto, /Lembrete desligado neste aparelho\./);
  assert.ok(tela.controle('Ligar lembrete'));
  const ruim = lembrete(t, { permissao: 'granted', inscrito: CHAVE, servidor: { tira: false } });
  await ruim.abrir();
  const erro = await ruim.tocar('Desligar');
  assert.match(erro.texto, /Não conseguimos desligar o lembrete\. Tente de novo\./);
  assert.ok(erro.controle('Desligar') && ruim.inscricao());
});

test('lembrete: o foco do teclado vai para o resultado quando o botão o perde, sem roubar de outro lugar', async (t) => {
  for (const [perdido, esperado] of [[true, 1], [false, 0]]) {
    const l = lembrete(t);
    let focos = 0;
    document.activeElement = {};
    const antes = await l.abrir();
    const recado = antes.achar('p', (x) => x.role === 'status').props;
    assert.equal(recado.tabIndex, -1);
    recado.ref.current = { focus: () => { focos++; } };
    if (perdido) document.activeElement = document.body;
    await l.tocar('Ligar lembrete');
    await l.desenhar();
    assert.equal(focos, esperado);
  }
});

test('Meus números: o lembrete vem logo depois de pegar o número, só para quem participa e com a chave no servidor', async () => {
  const numeros = meus();
  const com = await paginaNumeros(numeros, { chavePush: CHAVE.toString('base64url') });
  assert.ok(com.indexOf('Pegar meu número') < com.indexOf('data-lembrete') && com.indexOf('data-lembrete') < com.indexOf('Indique um amigo'));
  assert.equal(laranjas(com), 1);
  assert.doesNotMatch(await paginaNumeros(numeros), /data-lembrete/); // sem chave
  assert.doesNotMatch(await paginaNumeros(meus({ situacao: 'nao_participa' }), { chavePush: CHAVE.toString('base64url') }), /data-lembrete/);
});

test('ações do lembrete: sem sessão não chamam o banco; erro vira false, nunca exceção', async () => {
  const casos = [['ligarLembrete', 'premiado_salvar_aparelho'], ['desligarLembrete', 'premiado_tirar_aparelho'], ['lembreteLigado', 'premiado_aparelho_ligado']];
  for (const [acao, funcao] of casos) {
    const certo = acoes({ vistos: { data: funcao === 'premiado_aparelho_ligado' ? true : null, error: null } });
    assert.equal(await certo[acao](ENDERECO), true, acao);
    assert.deepEqual(certo.chamadas, [[funcao, { p_endpoint: ENDERECO }]]);
    assert.equal(await acoes({ vistos: { data: null, error: { code: '42501' } } })[acao](ENDERECO), false);
    assert.equal(await acoes({ vistos: new Error('rede') })[acao](ENDERECO), false);
    const visitante = acoes({ userId: null });
    assert.equal(await visitante[acao](ENDERECO), false);
    const estranho = acoes();
    for (const x of [null, {}, 5]) assert.equal(await estranho[acao](x), false);
    assert.deepEqual([visitante.chamadas, estranho.chamadas], [[], []]);
  }
  assert.equal(await acoes({ vistos: { data: false, error: null } }).lembreteLigado(ENDERECO), false);
});
