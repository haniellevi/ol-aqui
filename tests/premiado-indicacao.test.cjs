const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

const CODIGO = 'ABCD234';
const APARELHO = '80000000-0000-4000-a000-000000000001';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CELULAR = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
const MES = 60 * 60 * 24 * 30;
const ANO = 60 * 60 * 24 * 365;

/** Resposta do banco: aceita .abortSignal() e falha como a rede falharia, se pedido. */
function resposta(r) {
  const p = r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
  p.catch(() => {});
  return Object.assign(p, { abortSignal: () => p });
}

// ---------------------------------------------------------------- regras

test('mais próximo: para cima ou para baixo, empate fica com o maior, sem dar a volta', () => {
  const { maisProximo } = carregar('src/lib/premiado/regras.ts');
  assert.equal(maisProximo(['00010', '00020'], '00015'), '00020');
  assert.equal(maisProximo(['00020', '00010'], '00015'), '00020');
  assert.equal(maisProximo(['99999'], '00000'), '99999');
  assert.equal(maisProximo(['99999', '49999'], '00000'), '49999');
  assert.equal(maisProximo(['00009', '00100'], '00010'), '00009');
  assert.equal(maisProximo(['33701', '33700'], '33701'), '33701');
  assert.equal(maisProximo([], '12345'), null);
});

test('o código tem 7 letras e números, sem os que se confundem, e toda ação tem nome', () => {
  const { CODIGO_INDICACAO, NOME_ACAO } = carregar('src/lib/premiado/regras.ts');
  assert.ok(CODIGO_INDICACAO.test(CODIGO));
  for (const ruim of ['ABCD23', 'ABCD2345', 'ABCD23I', 'ABCD23O', 'ABCD230', 'ABCD231', 'abcd234', `${CODIGO}\n`, '']) {
    assert.equal(CODIGO_INDICACAO.test(ruim), false, JSON.stringify(ruim));
  }
  assert.deepEqual(Object.keys(NOME_ACAO).sort(), ['anuncio', 'captura', 'indicado', 'indicou', 'loja', 'radar', 'vendido']);
  for (const nome of Object.values(NOME_ACAO)) assert.ok(nome.length > 3);
});

// ---------------------------------------------------------------- GET /i/[codigo]

async function abrirLink(codigo, { metodo = 'GET', cabecalhos = {}, cookies = '', banco = { data: true, error: null } } = {}) {
  const { NextRequest } = require('next/server');
  const chamadas = [];
  const { GET } = carregar('src/app/i/[codigo]/route.ts', {
    'next/headers': {}, '@clerk/nextjs/server': {}, 'next/navigation': {}, '@supabase/supabase-js': {},
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: (nome, args) => { chamadas.push([nome, args]); return resposta(banco); } }) },
  });
  const pedido = new NextRequest(`https://site.test/i/${encodeURIComponent(codigo)}?redirect_url=https://fora.test&convite=9`, {
    method: metodo, headers: { 'user-agent': CELULAR, ...(cookies && { cookie: cookies }), ...cabecalhos },
  });
  const r = await GET(pedido, { params: Promise.resolve({ codigo }) });
  return { r, chamadas, destino: r.headers.get('location'), gravados: Object.fromEntries(r.cookies.getAll().map((c) => [c.name, c])) };
}

test('link bom: conta o toque, guarda os dois cookies e vai para a página do programa', async () => {
  for (const escrito of [CODIGO, CODIGO.toLowerCase()]) {
    const { r, chamadas, destino, gravados } = await abrirLink(escrito);
    assert.equal(r.status, 307);
    assert.equal(destino, '/mercado-premiado?convite=1');
    assert.match(r.headers.get('cache-control'), /no-store/);
    assert.deepEqual(chamadas, [['premiado_contar_clique', { p_codigo: CODIGO }]]);
    assert.deepEqual(Object.keys(gravados).sort(), ['mdr_aparelho', 'mdr_indicacao']);
    assert.equal(gravados.mdr_indicacao.value, CODIGO);
    assert.equal(gravados.mdr_indicacao.maxAge, MES);
    assert.match(gravados.mdr_aparelho.value, UUID);
    assert.equal(gravados.mdr_aparelho.maxAge, ANO);
    for (const c of Object.values(gravados)) {
      assert.equal(c.httpOnly, true);
      assert.equal(c.sameSite, 'lax');
      assert.equal(c.path, '/');
    }
  }
});

test('o aparelho já conhecido continua o mesmo; valor estragado vira um novo', async () => {
  assert.equal((await abrirLink(CODIGO, { cookies: `mdr_aparelho=${APARELHO}` })).gravados.mdr_aparelho.value, APARELHO);
  assert.match((await abrirLink(CODIGO, { cookies: 'mdr_aparelho=qualquer-coisa' })).gravados.mdr_aparelho.value, UUID);
});

test('código com formato errado vai para o início sem consultar o banco e sem cookie', async () => {
  for (const ruim of ['ABC', 'ABCD23O', '//fora.test', 'https://fora.test', `${CODIGO}X`]) {
    const { r, chamadas, destino, gravados } = await abrirLink(ruim);
    assert.equal(r.status, 307);
    assert.equal(destino, '/', ruim);
    assert.deepEqual(chamadas, []);
    assert.deepEqual(gravados, {});
  }
});

test('código que não existe ou programa desligado: início, sem cookie', async () => {
  const { r, destino, gravados } = await abrirLink(CODIGO, { banco: { data: false, error: null } });
  assert.equal(r.status, 307);
  assert.equal(destino, '/');
  assert.deepEqual(gravados, {});
});

test('banco fora do ar: a pessoa vai para o início e só a indicação fica guardada, sem o cookie de um ano', async () => {
  for (const banco of [{ data: null, error: { code: '57014' } }, new TypeError('rede')]) {
    const { r, destino, gravados } = await abrirLink(CODIGO, { banco });
    assert.equal(r.status, 307);
    assert.equal(destino, '/');
    assert.deepEqual(Object.keys(gravados), ['mdr_indicacao']);
    assert.equal(gravados.mdr_indicacao.value, CODIGO);
  }
});

test('robô, prévia do WhatsApp, HEAD e abertura antecipada redirecionam sem contar nem gravar', async () => {
  const casos = [
    { cabecalhos: { 'user-agent': 'WhatsApp/2.23.20.0' } },
    { cabecalhos: { 'user-agent': 'facebookexternalhit/1.1' } },
    { cabecalhos: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1)' } },
    { cabecalhos: { 'user-agent': 'Algum crawler' } },
    { cabecalhos: { 'user-agent': 'Baiduspider' } },
    { cabecalhos: { 'user-agent': 'Link Preview' } },
    { metodo: 'HEAD' },
    { cabecalhos: { purpose: 'prefetch' } },
    { cabecalhos: { 'sec-purpose': 'prefetch;prerender' } },
    { cabecalhos: { 'next-router-prefetch': '1' } },
  ];
  for (const caso of casos) {
    const { r, chamadas, destino, gravados } = await abrirLink(CODIGO, caso);
    assert.equal(r.status, 307);
    assert.equal(destino, '/mercado-premiado?convite=1');
    assert.deepEqual(chamadas, [], JSON.stringify(caso));
    assert.deepEqual(gravados, {});
  }
});

// ---------------------------------------------------------------- registrar e compartilhar

function indicacao({ guardados = {}, cabecalhos = { 'cf-connecting-ip': '192.0.2.10' }, banco = { data: 'registrada', error: null }, meuCodigo = { data: CODIGO, error: null }, soLeitura = false } = {}) {
  const chamadas = [];
  const pote = new Map(Object.entries(guardados));
  const recusar = () => { if (soLeitura) throw new Error('Cookies can only be modified in a Server Action or Route Handler'); };
  const modulo = carregar('src/lib/premiado/indicacao.ts', {
    'next/headers': {
      headers: async () => new Headers(cabecalhos),
      cookies: async () => ({
        get: (n) => (pote.has(n) ? { name: n, value: pote.get(n) } : undefined),
        has: (n) => pote.has(n),
        set: (n, v, o) => { recusar(); chamadas.push(['cookie', n, v, o]); pote.set(n, v); },
        delete: (n) => { recusar(); chamadas.push(['apagar', n]); pote.delete(n); },
      }),
    },
    '@clerk/nextjs/server': {}, 'next/navigation': {},
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: (nome, args) => { chamadas.push(['servico', nome, args]); return resposta(banco); } }) },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: (nome, args) => { chamadas.push(['pessoa', nome, args]); return resposta(meuCodigo); } }) },
  });
  return { ...modulo, chamadas, pote, doBanco: () => chamadas.filter(([quem]) => quem === 'servico' || quem === 'pessoa') };
}

test('sem cookie de indicação o banco nem é chamado', async () => {
  const i = indicacao({ guardados: { mdr_aparelho: APARELHO } });
  assert.equal(await i.temIndicacao(), false);
  await i.registrarIndicacao('user_a');
  assert.deepEqual(i.chamadas, []);
});

test('com cookie, registra com código, aparelho e internet, e toda resposta final solta o cookie', async () => {
  for (const data of ['registrada', 'ja_tinha', 'conta_antiga', 'propria', 'invalida', 'desligado']) {
    const i = indicacao({ guardados: { mdr_indicacao: CODIGO, mdr_aparelho: APARELHO }, banco: { data, error: null } });
    assert.equal(await i.temIndicacao(), true);
    await i.registrarIndicacao('user_a');
    assert.deepEqual(i.doBanco(), [['servico', 'premiado_registrar_indicacao', { p_usuario: 'user_a', p_codigo: CODIGO, p_aparelho: APARELHO, p_ip: '192.0.2.10' }]]);
    assert.equal(i.pote.has('mdr_indicacao'), false, data);
    assert.equal(i.pote.get('mdr_aparelho'), APARELHO);
  }
});

test('erro do banco não derruba o cadastro, guarda o cookie e não escreve dado da pessoa no registro', async (t) => {
  const avisos = [];
  t.mock.method(console, 'warn', (...v) => avisos.push(v.join(' ')));
  for (const banco of [{ data: null, error: { code: '55P03', message: `trava ${CODIGO}` } }, { data: null, error: { code: '57014' } }, { data: null, error: null }, new TypeError(`rede ${CODIGO}`)]) {
    const i = indicacao({ guardados: { mdr_indicacao: CODIGO, mdr_aparelho: APARELHO }, banco });
    await i.registrarIndicacao('user_a');
    assert.equal(i.pote.get('mdr_indicacao'), CODIGO);
  }
  assert.ok(avisos.some((a) => a.includes('55P03')));
  for (const a of avisos) for (const segredo of [CODIGO, APARELHO, '192.0.2.10', 'user_a']) assert.ok(!a.includes(segredo), a);
});

test('onde não dá para apagar cookie, o registro vale do mesmo jeito e nada é lançado', async () => {
  const i = indicacao({ guardados: { mdr_indicacao: CODIGO }, soLeitura: true });
  await i.registrarIndicacao('user_a');
  assert.equal(i.doBanco().length, 1);
});

test('cookie estragado não chega ao banco e é descartado', async () => {
  const i = indicacao({ guardados: { mdr_indicacao: 'x; drop' } });
  await i.registrarIndicacao('user_a');
  assert.deepEqual(i.chamadas, [['apagar', 'mdr_indicacao']]);
});

test('internet: vale o endereço que a Cloudflare confirma; ausente ou inválido vai nulo', async () => {
  for (const [cabecalhos, esperado] of [
    [{ 'cf-connecting-ip': '192.0.2.10', 'x-forwarded-for': '198.51.100.9, 192.0.2.10' }, '192.0.2.10'],
    [{ 'cf-connecting-ip': '2001:db8::1' }, '2001:db8::1'],
    [{ 'x-forwarded-for': '198.51.100.9, 10.0.0.1' }, '198.51.100.9'],
    [{ 'cf-connecting-ip': 'nada' }, null],
    [{ 'cf-connecting-ip': 'fe80::1%eth0' }, null],
    [{}, null],
  ]) {
    const i = indicacao({ guardados: { mdr_indicacao: CODIGO, mdr_aparelho: 'estragado' }, cabecalhos });
    await i.registrarIndicacao('user_a');
    assert.equal(i.doBanco()[0][2].p_ip, esperado, JSON.stringify(cabecalhos));
    assert.equal(i.doBanco()[0][2].p_aparelho, null);
  }
});

test('compartilhar: grava aparelho e internet antes de pedir o código, e cria o cookie do aparelho', async () => {
  const i = indicacao({ banco: { data: null, error: null } });
  assert.equal(await i.codigoParaCompartilhar('user_a'), CODIGO);
  const [origem, codigo] = i.doBanco();
  assert.deepEqual(origem.slice(0, 2), ['servico', 'premiado_marcar_origem']);
  assert.deepEqual({ ...origem[2], p_aparelho: '-' }, { p_usuario: 'user_a', p_aparelho: '-', p_ip: '192.0.2.10' });
  assert.match(origem[2].p_aparelho, UUID);
  assert.deepEqual(codigo.slice(0, 2), ['pessoa', 'premiado_meu_codigo']);
  const [, nome, valor, opcoes] = i.chamadas.find(([q]) => q === 'cookie');
  assert.equal(nome, 'mdr_aparelho');
  assert.equal(valor, origem[2].p_aparelho);
  assert.deepEqual({ httpOnly: opcoes.httpOnly, sameSite: opcoes.sameSite, path: opcoes.path, maxAge: opcoes.maxAge }, { httpOnly: true, sameSite: 'lax', path: '/', maxAge: ANO });
});

test('compartilhar: aparelho já conhecido não é trocado', async () => {
  const i = indicacao({ guardados: { mdr_aparelho: APARELHO }, banco: { data: null, error: null } });
  assert.equal(await i.codigoParaCompartilhar('user_a'), CODIGO);
  assert.equal(i.doBanco()[0][2].p_aparelho, APARELHO);
  assert.ok(!i.chamadas.some(([q]) => q === 'cookie'));
});

test('compartilhar: sem a internet da pessoa o código sai, com aviso no registro e sem dado dela', async (t) => {
  const avisos = [];
  t.mock.method(console, 'warn', (...v) => avisos.push(v.join(' ')));
  const banco = { data: null, error: null };
  const i = indicacao({ guardados: { mdr_aparelho: APARELHO }, cabecalhos: { 'cf-connecting-ip': 'nada-valido' }, banco });
  assert.equal(await i.codigoParaCompartilhar('user_a'), CODIGO);
  assert.equal(i.doBanco()[0][2].p_ip, null);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /premiado-indicacao.*internet/);
  for (const segredo of [CODIGO, APARELHO, 'nada-valido', 'user_a']) assert.ok(!avisos[0].includes(segredo), avisos[0]);
  // Com a internet conhecida, nada a avisar
  assert.equal(await indicacao({ guardados: { mdr_aparelho: APARELHO }, banco }).codigoParaCompartilhar('user_a'), CODIGO);
  assert.equal(avisos.length, 1);
});

test('compartilhar: sem origem gravada não há código', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const op of [
    { banco: { data: null, error: { code: '57014' } } },
    { banco: new TypeError('rede') },
    { banco: { data: null, error: null }, soLeitura: true }, // chamada de uma página: o cookie do aparelho não sai
  ]) {
    const i = indicacao(op);
    assert.equal(await i.codigoParaCompartilhar('user_a'), null);
    assert.ok(!i.chamadas.some(([, nome]) => nome === 'premiado_meu_codigo'));
  }
});

test('compartilhar: programa desligado, resposta estranha ou falha na leitura do código devolvem nulo', async (t) => {
  t.mock.method(console, 'warn', () => {});
  for (const meuCodigo of [{ data: null, error: null }, { data: 'estranho', error: null }, { data: null, error: { code: '57014' } }, new TypeError('rede')]) {
    assert.equal(await indicacao({ banco: { data: null, error: null }, meuCodigo }).codigoParaCompartilhar('user_a'), null);
  }
});

// ---------------------------------------------------------------- cadastro

const redirecionar = (url) => { throw new Error(`ir:${url}`); };

async function completarPerfil(parametros, { guardada, semWhatsapp = false }) {
  const passos = [];
  const { default: pagina } = carregar('src/app/completar-perfil/page.tsx', {
    'next/navigation': { redirect: redirecionar },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_a' }) },
    '@/lib/conta-exclusao': { contaEmExclusao: async () => false },
    '@/lib/perfil': { garantirPerfil: async () => { passos.push('perfil'); } },
    '@/lib/premiado/indicacao': { temIndicacao: async () => { passos.push('indicacao'); return guardada; } },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ perfil: semWhatsapp ? {} : { whatsapp: 'teste', whatsapp_verificado_em: 'hoje' } }) },
    '@/lib/dados/paginas': { termosPendentes: async () => [] },
    './botao-aceitar': {},
  });
  const erro = await pagina({ searchParams: Promise.resolve(parametros) }).then(() => null, (e) => e.message);
  return { passos, destino: erro?.replace('ir:', '') };
}

test('completar perfil: com indicação guardada, registra antes do WhatsApp e volta ao mesmo destino', async () => {
  const destino = '/radar/pedir?q=Mesa&cidade=1';
  const r = await completarPerfil({ redirect_url: destino }, { guardada: true, semWhatsapp: true });
  assert.deepEqual(r.passos, ['perfil', 'indicacao']); // o perfil existe antes de registrar
  assert.equal(r.destino, `/completar-perfil/indicacao?redirect_url=${encodeURIComponent(destino)}`);
});

test('completar perfil: sem indicação não há parada, e depois da parada não há volta em círculo', async () => {
  assert.equal((await completarPerfil({ redirect_url: '/busca' }, { guardada: false })).destino, '/busca');
  // Cookie ainda guardado (trava no banco): segue, sem novo desvio.
  assert.equal((await completarPerfil({ redirect_url: '/busca', indicacao: '1' }, { guardada: true })).destino, '/busca');
});

async function paradaDaIndicacao(consulta, userId = 'user_a', { exclusao = async () => false, perfil = async () => {} } = {}) {
  const registros = [];
  const { NextRequest } = require('next/server');
  const { GET } = carregar('src/app/completar-perfil/indicacao/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/conta-exclusao': { contaEmExclusao: async (id) => { registros.push(`exclusao:${id}`); return exclusao(); } },
    '@/lib/perfil': { garantirPerfil: async () => { registros.push('perfil'); return perfil(); } },
    '@/lib/premiado/indicacao': { registrarIndicacao: async (id) => { registros.push(id); } },
  });
  const r = await GET(new NextRequest(`https://site.test/completar-perfil/indicacao${consulta}`));
  return { registros, status: r.status, destino: r.headers.get('location') };
}

test('parada da indicação: registra a conta logada e volta para completar o perfil', async () => {
  const destino = '/radar/pedir?q=Mesa&cidade=1';
  const r = await paradaDaIndicacao(`?redirect_url=${encodeURIComponent(destino)}`);
  assert.deepEqual(r.registros, ['exclusao:user_a', 'perfil', 'user_a']); // aberta direto, o perfil nasce antes do registro
  assert.equal(r.status, 307);
  const volta = new URL(r.destino, 'https://site.test');
  assert.equal(volta.pathname, '/completar-perfil');
  assert.equal(volta.searchParams.get('redirect_url'), destino);
  assert.equal(volta.searchParams.get('indicacao'), '1');
});

test('parada da indicação: sem sessão não registra, e endereço de fora não passa', async () => {
  assert.deepEqual((await paradaDaIndicacao('', null)).registros, []);
  for (const fora of ['https://fora.test', '//fora.test', '/\\fora.test']) {
    const { destino } = await paradaDaIndicacao(`?redirect_url=${encodeURIComponent(fora)}`);
    assert.equal(destino, '/completar-perfil?indicacao=1&redirect_url=%2F');
  }
});

test('parada da indicação: conta em exclusão ou perfil que não nasceu não registra, guarda o cookie e segue o cadastro', async (t) => {
  const avisos = [];
  t.mock.method(console, 'warn', (...v) => avisos.push(v.join(' ')));
  const volta = '/completar-perfil?indicacao=1&redirect_url=%2Fbusca'; // a página confere a exclusão de novo e leva ao aviso dela
  const falha = async () => { throw new Error('Não foi possível criar o perfil de user_a.'); };
  for (const [op, passos] of [
    [{ exclusao: async () => true }, ['exclusao:user_a']],
    [{ exclusao: falha }, ['exclusao:user_a']],
    [{ perfil: falha }, ['exclusao:user_a', 'perfil']],
  ]) {
    const r = await paradaDaIndicacao('?redirect_url=/busca', 'user_a', op);
    assert.deepEqual(r.registros, passos);
    assert.equal(r.status, 307);
    assert.equal(r.destino, volta);
  }
  assert.equal(avisos.length, 2);
  for (const a of avisos) assert.ok(!a.includes('user_a'), a);
});

/**
 * A rota de verdade com o registro de verdade e os cookies do próprio Next: o que ele faz em volta de uma rota
 * (app-route/module.js) é criar o pote gravável a partir do pedido e, no fim, juntar o que mudou à resposta.
 */
async function paradaComCookiesDoNext(banco) {
  const { NextRequest } = require('next/server');
  const { MutableRequestCookiesAdapter, appendMutableCookies } = require('next/dist/server/web/spec-extension/adapters/request-cookies');
  const pedido = new NextRequest('https://site.test/completar-perfil/indicacao?redirect_url=/busca', { headers: { cookie: `mdr_indicacao=${CODIGO}; mdr_aparelho=${APARELHO}` } });
  const pote = MutableRequestCookiesAdapter.wrap(pedido.cookies);
  const { GET } = carregar('src/app/completar-perfil/indicacao/route.ts', {
    'next/headers': { cookies: async () => pote, headers: async () => pedido.headers },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_a' }) }, 'next/navigation': {},
    '@/lib/conta-exclusao': { contaEmExclusao: async () => false }, '@/lib/perfil': { garantirPerfil: async () => 'user_a' },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: () => resposta(banco) }) }, '@/lib/supabase/server': {},
  });
  const r = await GET(pedido);
  const cabecalhos = new Headers(r.headers);
  appendMutableCookies(cabecalhos, pote);
  return { r: new Response(r.body, { status: r.status, headers: cabecalhos }), pote };
}

test('parada da indicação: o navegador recebe a ordem de apagar só o cookie da indicação', async () => {
  const { r } = await paradaComCookiesDoNext({ data: 'registrada', error: null });
  assert.equal(r.status, 307);
  assert.equal(r.headers.get('location'), '/completar-perfil?indicacao=1&redirect_url=%2Fbusca');
  const gravados = r.headers.getSetCookie();
  assert.equal(gravados.length, 1, gravados.join(' | '));
  assert.match(gravados[0], /^mdr_indicacao=;/);
  assert.match(gravados[0], /Path=\/(;|$)/i); // o mesmo caminho com que foi gravado, senão o navegador não apaga
  assert.match(gravados[0], /Expires=Thu, 01 Jan 1970/i);
});

test('parada da indicação: com erro do banco, nenhum cookie muda', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const { r } = await paradaComCookiesDoNext({ data: null, error: { code: '55P03' } });
  assert.equal(r.status, 307);
  assert.deepEqual(r.headers.getSetCookie(), []);
});

test('o Google não abre links de indicação', () => {
  const { default: robots } = carregar('src/app/robots.ts');
  assert.ok(robots().rules.disallow.includes('/i/'));
});
