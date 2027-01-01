const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { carregar } = require('./carregar.cjs');

// Mercado Premiado, lembrete do número do dia: envio, rotas e o arquivo que roda no aparelho.
// Nada sai para a internet: todo pedido passa por um fetch de mentira. As chaves são feitas na hora e não ficam guardadas.

const FCM = 'https://fcm.googleapis.com/fcm/send/aparelho-1';
const SEGREDO = 'm'.repeat(32);
const base64url = (b) => Buffer.from(b).toString('base64url');

async function novasChaves() {
  const par = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const publica = base64url(await crypto.subtle.exportKey('raw', par.publicKey));
  return { par, publica, privada: (await crypto.subtle.exportKey('jwk', par.privateKey)).d, contato: 'https://site.example.test' };
}
function comRede(t, responder) {
  const pedidos = [], antes = global.fetch;
  global.fetch = async (url, opcoes) => { pedidos.push({ url: String(url), ...opcoes }); return responder(String(url), pedidos.length); };
  t.after(() => { global.fetch = antes; });
  return pedidos;
}
function comAmbiente(t, valores) {
  for (const [nome, valor] of Object.entries(valores)) {
    const antes = process.env[nome];
    if (valor === undefined) delete process.env[nome]; else process.env[nome] = valor;
    t.after(() => { if (antes === undefined) delete process.env[nome]; else process.env[nome] = antes; });
  }
}
const push = () => carregar('src/lib/premiado/push.ts');
const resposta = (status) => new Response(null, { status });

// ---------------------------------------------------------------- envio

test('envio: pedido vazio, com token que a chave pública confere e prazo até o fim do dia em Fortaleza', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2031-03-10T09:30:00-03:00') });
  const pedidos = comRede(t, () => resposta(201));
  const chaves = await novasChaves();
  assert.equal(await push().enviarPush(FCM, chaves), 'ok');
  const [p] = pedidos;
  assert.deepEqual([pedidos.length, p.url, p.method, p.body, p.redirect], [1, FCM, 'POST', undefined, 'manual']);
  assert.ok(p.signal instanceof AbortSignal);
  assert.deepEqual([p.headers.TTL, p.headers.Urgency], [String(14.5 * 3600), 'normal']);
  assert.match(p.headers.Topic, /^[A-Za-z0-9_-]{16}$/);
  const [, token, k] = p.headers.Authorization.match(/^vapid t=([^,]+), ?k=(.+)$/);
  assert.equal(k, chaves.publica);
  const [cabeca, corpo, assinatura] = token.split('.');
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, chaves.par.publicKey, Buffer.from(assinatura, 'base64url'), Buffer.from(`${cabeca}.${corpo}`)));
  assert.deepEqual(JSON.parse(Buffer.from(cabeca, 'base64url')), { typ: 'JWT', alg: 'ES256' });
  const dados = JSON.parse(Buffer.from(corpo, 'base64url'));
  const agora = Date.now() / 1000;
  assert.deepEqual([dados.aud, dados.sub], ['https://fcm.googleapis.com', 'https://site.example.test']);
  assert.ok(dados.exp > agora && dados.exp <= agora + 12 * 3600 && Number.isInteger(dados.exp));
});

test('envio: 404 e 410 mandam apagar; recusa é do aparelho; serviço cheio, com erro ou sem resposta é "fora"', async (t) => {
  const chaves = await novasChaves();
  for (const [status, resultado] of [[200, 'ok'], [202, 'ok'], [404, 'apagar'], [410, 'apagar'], [301, 'recusado'], [307, 'recusado'], [400, 'recusado'], [401, 'recusado'], [403, 'recusado'], [429, 'fora'], [500, 'fora'], [503, 'fora']]) {
    comRede(t, () => resposta(status));
    assert.equal(await push().enviarPush(FCM, chaves), resultado, String(status));
  }
  comRede(t, () => { throw new TypeError('rede'); });
  assert.equal(await push().enviarPush(FCM, chaves), 'fora');
  comRede(t, () => { throw new DOMException('prazo', 'TimeoutError'); });
  assert.equal(await push().enviarPush(FCM, chaves), 'fora');
});

test('envio: cada endereço é de um dos quatro serviços', () => {
  const { servicoDe } = push();
  assert.deepEqual([FCM, 'https://updates.push.services.mozilla.com/a', 'https://wns2-by3p.notify.windows.com/a', 'https://wns2-am3p.notify.windows.com/b', 'https://web.push.apple.com/a'].map(servicoDe),
    ['fcm.googleapis.com', 'push.services.mozilla.com', 'notify.windows.com', 'notify.windows.com', 'push.apple.com']);
});

test('envio: endereço fora da lista nunca recebe pedido, e a lista é a mesma do banco', async (t) => {
  const pedidos = comRede(t, () => resposta(201));
  const chaves = await novasChaves();
  const { enviarPush, enderecoAceito } = push();
  for (const url of ['', 'x', 'http://fcm.googleapis.com/a', 'https://evilpush.apple.com/a', 'https://fcm.googleapis.com.evil.com/a', 'https://outro.googleapis.com/a', 'https://fcm.googleapis.com:8443/a',
    'https://pessoa' + '@' + 'fcm.googleapis.com/a', 'https://fcm.googleapis.com' + '@' + 'evil.com/a', 'https://evil.com/.push.apple.com/a', 'https://evil.com\\.push.apple.com/a', 'https://evil.com#.push.apple.com/a',
    'https://web.push.apple.com/a b', 'https://web.push.apple.com/a\n', 'https://127.0.0.1/a', `https://fcm.googleapis.com/${'a'.repeat(2049 - 27)}`]) {
    assert.equal(enderecoAceito(url), false, url.slice(0, 60));
    assert.equal(await enviarPush(url, chaves), 'recusado');
  }
  assert.equal(pedidos.length, 0);
  for (const url of [FCM, 'https://updates.push.services.mozilla.com/wpush/v2/gAAA', 'https://wns2-by3p.notify.windows.com/w/?token=BQYA%2b', 'https://web.push.apple.com/QGx', `https://fcm.googleapis.com/${'a'.repeat(2048 - 27)}`]) assert.equal(enderecoAceito(url), true, url.slice(0, 60));
  const noBanco = fs.readFileSync('supabase/migrations/20270102060000_premiado_avisos.sql', 'utf8').match(/'(\^https:.+\$)'/)[1];
  const noSite = fs.readFileSync('src/lib/premiado/push.ts', 'utf8').match(/\/(\^https:.+\$)\/;/)[1];
  assert.equal(noSite.replaceAll('\\/', '/'), noBanco);
});

test('chaves: só com as duas no formato certo; o valor errado nunca aparece em erro ou registro', async (t) => {
  const { publica, privada } = await novasChaves();
  const registros = [];
  for (const nome of ['log', 'warn', 'error']) t.mock.method(console, nome, (...a) => registros.push(a.join(' ')));
  comAmbiente(t, { PREMIADO_VAPID_PUBLICA: publica, PREMIADO_VAPID_PRIVADA: privada });
  assert.deepEqual({ ...push().chavesPush(), contato: '' }, { publica, privada, contato: '' });
  assert.match(push().chavesPush().contato, /^https:\/\/[^@]+$/);
  for (const [pub, priv] of [[undefined, privada], [publica, undefined], ['', privada], [publica, ''], [publica.slice(4), privada], [publica, privada + 'AAAA'], [privada, publica], [`A${publica.slice(1)}`, privada], [publica.replace(/.$/, '='), privada], ['segredo errado', 'segredo errado']]) {
    comAmbiente(t, { PREMIADO_VAPID_PUBLICA: pub, PREMIADO_VAPID_PRIVADA: priv });
    assert.equal(push().chavesPush(), null);
  }
  assert.deepEqual(registros, []);
});

// ---------------------------------------------------------------- rota da rotina

function rotaLembrete(t, { aparelhos = [], erroAoPegar = null, erroNoResultado = null, chaves = { publica: 'p', privada: 's', contato: 'c' }, enviar = async () => 'ok' } = {}) {
  comAmbiente(t, { MODERACAO_IA_SECRET: SEGREDO });
  const chamadas = [], falhas = [], enviados = [];
  const { POST } = carregar('src/app/api/interno/premiado/lembrete/route.ts', {
    '@/lib/premiado/push': { chavesPush: () => chaves, servicoDe: push().servicoDe, enviarPush: async (endpoint, c) => { assert.equal(c, chaves); enviados.push(endpoint); return enviar(endpoint); } },
    '@/lib/falhas': { registrarFalha: async (tipo) => { falhas.push(tipo); } },
    '@/lib/moderacao-ia': { segredoModeracaoConfere: (h) => h === `Bearer ${SEGREDO}` },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async (nome, args) => {
      chamadas.push([nome, args]);
      return nome === 'premiado_lembretes_pegar' ? { data: erroAoPegar ? null : aparelhos, error: erroAoPegar } : { data: null, error: erroNoResultado };
    } }) },
  });
  const chamar = (autorizacao = `Bearer ${SEGREDO}`) => POST(new Request('http://localhost/api/interno/premiado/lembrete', { method: 'POST', headers: autorizacao ? { authorization: autorizacao } : {} }));
  return { chamar, chamadas, falhas, enviados };
}
const aparelho = (id) => ({ id, endpoint: `https://web.push.apple.com/${id}` });

test('rota do lembrete: sem o segredo, 401 e nada acontece', async (t) => {
  const r = rotaLembrete(t, { aparelhos: [aparelho('a')] });
  for (const errado of [null, 'Bearer x', SEGREDO]) assert.equal((await r.chamar(errado)).status, 401);
  assert.deepEqual([r.chamadas, r.enviados, r.falhas], [[], [], []]);
});

test('rota do lembrete: sem chave não pega aparelho, para não gastar o envio do dia', async (t) => {
  const r = rotaLembrete(t, { aparelhos: [aparelho('a')], chaves: null });
  assert.equal((await r.chamar()).status, 200);
  assert.deepEqual([r.chamadas, r.enviados, r.falhas], [[], [], []]);
});

test('rota do lembrete: envia o lote e devolve o resultado de uma vez só', async (t) => {
  const r = rotaLembrete(t, { aparelhos: ['a', 'b', 'c', 'd'].map(aparelho), enviar: async (e) => ({ b: 'apagar', c: 'recusado' })[e.slice(-1)] ?? 'ok' });
  const res = await r.chamar();
  assert.deepEqual([res.status, await res.json()], [200, { ok: true, enviados: 2, apagados: 1, falharam: 1 }]);
  assert.deepEqual(r.chamadas, [['premiado_lembretes_pegar', { p_limite: 200 }], ['premiado_lembretes_resultado', { p_ok: ['a', 'd'], p_apagar: ['b'], p_falha: ['c'] }]]);
  assert.deepEqual(r.falhas, []);
});

test('rota do lembrete: ninguém para avisar termina ali; lote inteiro falhando vira falha no painel', async (t) => {
  const vazio = rotaLembrete(t);
  assert.equal((await vazio.chamar()).status, 200);
  assert.deepEqual([vazio.chamadas.length, vazio.falhas], [1, []]);
  const ruim = rotaLembrete(t, { aparelhos: [aparelho('a'), aparelho('b')], enviar: async () => 'recusado' });
  assert.equal((await ruim.chamar()).status, 503);
  assert.deepEqual(ruim.falhas, ['rotina_respondeu_erro']);
  assert.deepEqual(ruim.chamadas[1][1], { p_ok: [], p_apagar: [], p_falha: [] });
  // Só endereços que não existem mais: é limpeza, não é problema da chave
  const antigos = rotaLembrete(t, { aparelhos: [aparelho('a')], enviar: async () => 'apagar' });
  assert.equal((await antigos.chamar()).status, 200);
  assert.deepEqual(antigos.falhas, []);
});

test('rota do lembrete: um serviço que recusa tudo não perde aparelhos calado, mesmo com os outros funcionando', async (t) => {
  const google = (id) => ({ id, endpoint: `https://fcm.googleapis.com/fcm/send/${id}` });
  const rodar = async (aparelhos, respostas) => {
    const r = rotaLembrete(t, { aparelhos, enviar: async (e) => respostas[e.split('/').at(-1)] ?? 'ok' });
    return { status: (await r.chamar()).status, falhas: r.falhas, resultado: r.chamadas[1][1] };
  };
  // A Apple recusa três e não aceita nenhum: nada conta contra os aparelhos, e o painel fica sabendo
  const tres = await rodar([google('g1'), aparelho('a1'), aparelho('a2'), aparelho('a3')], { a1: 'recusado', a2: 'recusado', a3: 'recusado' });
  assert.deepEqual(tres, { status: 503, falhas: ['rotina_respondeu_erro'], resultado: { p_ok: ['g1'], p_apagar: [], p_falha: [] } });
  // Fora do ar também é problema do serviço
  const fora = await rodar([google('g1'), aparelho('a1'), aparelho('a2'), aparelho('a3')], { a1: 'fora', a2: 'fora', a3: 'recusado' });
  assert.deepEqual([fora.falhas, fora.resultado.p_falha], [['rotina_respondeu_erro'], []]);
  // Duas são poucas para acusar o serviço, e ainda assim não contam
  const duas = await rodar([google('g1'), aparelho('a1'), aparelho('a2')], { a1: 'recusado', a2: 'recusado' });
  assert.deepEqual([duas.status, duas.falhas, duas.resultado.p_falha], [200, [], []]);
  // O mesmo serviço aceitou outro: aí a recusa é do aparelho. Serviço cheio ou fora do ar nunca é
  const misto = await rodar([google('g1'), google('g2'), google('g3'), aparelho('a1')], { g2: 'recusado', g3: 'fora', a1: 'recusado' });
  assert.deepEqual([misto.status, misto.resultado], [200, { p_ok: ['g1'], p_apagar: [], p_falha: ['g2'] }]);
  // Nada deu certo, mesmo com um aparelho só
  assert.deepEqual((await rodar([aparelho('a1')], { a1: 'fora' })).falhas, ['rotina_respondeu_erro']);
});

test('rota do lembrete: erro do banco ao pegar ou ao guardar o resultado vira 503 e falha no painel', async (t) => {
  for (const mais of [{ erroAoPegar: { code: '57014' } }, { erroNoResultado: { code: '57014' } }]) {
    const r = rotaLembrete(t, { aparelhos: [aparelho('a')], ...mais });
    assert.equal((await r.chamar()).status, 503);
    assert.deepEqual(r.falhas, ['rotina_respondeu_erro']);
  }
});

test('rota do lembrete: no máximo 6 envios ao mesmo tempo, e para antes de a rotina do banco desistir', async (t) => {
  let juntos = 0, maximo = 0;
  const muitos = rotaLembrete(t, { aparelhos: Array.from({ length: 40 }, (_, i) => aparelho(`n${i}`)), enviar: async () => { maximo = Math.max(maximo, ++juntos); await new Promise((r) => setImmediate(r)); juntos--; return 'ok'; } });
  assert.equal((await (await muitos.chamar()).json()).enviados, 40);
  assert.equal(maximo, 6);
  // Cada envio "demora" 10 segundos: o que não coube fica fora do resultado, sem contar como falha do aparelho
  t.mock.timers.enable({ apis: ['Date'], now: 0 });
  const lento = rotaLembrete(t, { aparelhos: Array.from({ length: 40 }, (_, i) => aparelho(`n${i}`)), enviar: async () => { t.mock.timers.tick(10_000); return 'ok'; } });
  assert.equal((await lento.chamar()).status, 503);
  assert.ok(lento.enviados.length < 15, String(lento.enviados.length));
  const [, [, resultado]] = lento.chamadas;
  assert.deepEqual([resultado.p_ok.length, resultado.p_falha.length], [lento.enviados.length, 0]);
  assert.deepEqual(lento.falhas, ['rotina_respondeu_erro']);
});

// ---------------------------------------------------------------- texto público

test('texto do lembrete: sem banco nem conta, e diz quando é o último dia da lista', async (t) => {
  const { GET } = carregar('src/app/api/premiado/aviso/route.ts'); // sem mocks: se lesse banco, conta ou cookie, não carregaria
  for (const [agora, ultimo] of [
    ['2031-03-10T09:00:00-03:00', false], ['2031-04-03T23:59:59-03:00', false], ['2031-04-04T00:00:00-03:00', true], ['2031-04-04T23:59:59-03:00', true], // em Londres já é sábado
    ['2031-04-05T00:00:00-03:00', false], ['2031-04-11T09:00:00-03:00', false], ['2027-12-31T09:00:00-03:00', true], ['2028-01-07T09:00:00-03:00', false],
  ]) {
    t.mock.timers.reset();
    t.mock.timers.enable({ apis: ['Date'], now: new Date(agora) });
    const r = GET();
    assert.equal(r.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await r.json(), { titulo: 'Mercado Premiado', texto: ultimo ? 'Último dia desta lista: pegue seu número da sorte.' : 'Hoje é dia de pegar seu número da sorte.', link: '/minha-conta/numeros' }, agora);
  }
  const protegidas = fs.readFileSync('src/middleware.ts', 'utf8').match(/exigeLogin = createRouteMatcher\(\[[^]*?\]\)/)[0];
  assert.doesNotMatch(protegidas, /\/api\/premiado|"\/api\(/); // o aparelho pede sem conta
});

// ---------------------------------------------------------------- public/sw.js

const SITE = 'https://site.example.test';
const TEXTO = { titulo: 'Mercado Premiado', texto: 'Último dia desta lista: pegue seu número da sorte.', link: '/minha-conta/numeros' };
function aparelhoCom({ buscar = async () => Response.json(TEXTO), abas = [] } = {}) {
  const ouvintes = {}, mostradas = [], abertas = [], buscas = [];
  const self = {
    location: new URL('/sw.js', SITE),
    addEventListener: (nome, fn) => { ouvintes[nome] = fn; },
    registration: { showNotification: async (titulo, opcoes) => { mostradas.push({ titulo, ...opcoes }); } },
    // Como no Chromium: sem includeUncontrolled só vêm as abas que este arquivo controla, e focar gasta a permissão do toque.
    clients: {
      matchAll: async (o) => { assert.equal(o.type, 'window'); return abas.filter((a) => o.includeUncontrolled || a.controlada); },
      openWindow: async (url) => { if (abas.some((a) => a.passos.includes('foco'))) throw new Error('InvalidAccessError'); abertas.push(url); },
    },
  };
  vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, clients: self.clients, URL, AbortSignal, fetch: async (...a) => { buscas.push(a); return buscar(); } });
  const disparar = async (nome, evento = {}) => { let espera; ouvintes[nome]({ ...evento, waitUntil: (p) => { espera = p; } }); await espera; };
  return { ouvintes, mostradas, abertas, buscas, disparar };
}
const PADRAO = ['Mercado Premiado', 'Hoje é dia de pegar seu número da sorte.', '/minha-conta/numeros'];

test('no aparelho: só ouve o lembrete e o toque; não guarda página nem entra no meio dos pedidos', () => {
  assert.deepEqual(Object.keys(aparelhoCom().ouvintes).sort(), ['notificationclick', 'push']);
  assert.doesNotMatch(fs.readFileSync('public/sw.js', 'utf8'), /caches|importScripts|indexedDB/);
});

test('no aparelho: busca o texto no site e mostra uma notificação com etiqueta fixa', async () => {
  const a = aparelhoCom();
  await a.disparar('push');
  await a.disparar('push');
  assert.equal(a.mostradas.length, 2);
  assert.equal(a.buscas[0][0], '/api/premiado/aviso');
  assert.equal(a.buscas[0][1].credentials, 'omit');
  assert.ok(a.buscas[0][1].signal instanceof AbortSignal);
  const [n, outra] = a.mostradas;
  assert.deepEqual([n.titulo, n.body, n.data.link], [TEXTO.titulo, TEXTO.texto, TEXTO.link]);
  assert.ok(n.tag && n.tag === outra.tag);
  assert.ok(fs.existsSync(`public${n.icon}`));
});

test('no aparelho: sem resposta boa do site, mostra o texto padrão assim mesmo', async () => {
  for (const buscar of [
    async () => { throw new TypeError('sem internet'); }, async () => new Response('x', { status: 503 }), async () => new Response('<html>'), async () => Response.json(null), async () => Response.json([]),
    async () => Response.json({ titulo: 'Só o título' }), async () => Response.json({ titulo: 1, texto: {} }), async () => Response.json({ titulo: ' ', texto: '' }), async () => Response.json({ titulo: 'a'.repeat(500), texto: 'b' }),
  ]) {
    const a = aparelhoCom({ buscar });
    await a.disparar('push');
    assert.deepEqual(a.mostradas.map((n) => [n.titulo, n.body, n.data.link]), [PADRAO]);
  }
});

test('no aparelho: link de fora do site é trocado, na hora de mostrar e na hora do toque', async () => {
  for (const link of ['https://evil.com/x', '//evil.com', '/\\evil.com', 'javascript:alert(1)', 5, null]) {
    const a = aparelhoCom({ buscar: async () => Response.json({ ...TEXTO, link }) });
    await a.disparar('push');
    assert.equal(a.mostradas[0].data.link, '/minha-conta/numeros', String(link));
    await a.disparar('notificationclick', { notification: { close() {}, data: { link } } });
    assert.deepEqual(a.abertas, [`${SITE}/minha-conta/numeros`]);
  }
});

test('no aparelho: o toque só reaproveita a aba que já está em Meus números; nas outras não encosta', async () => {
  const destino = `${SITE}/minha-conta/numeros`;
  const aba = (url, { controlada = true, navega = true, foca = true } = {}) => {
    const passos = [];
    return { url, controlada, passos, focus: async () => { if (!foca) throw new TypeError('aba fechada'); passos.push('foco'); }, navigate: async (para) => { passos.push(para); if (!navega) throw new TypeError('não deixou'); } };
  };
  const tocar = async (abas) => {
    let fechou = 0;
    const a = aparelhoCom({ abas });
    await a.disparar('notificationclick', { notification: { close() { fechou++; }, data: { link: '/minha-conta/numeros' } } });
    assert.equal(fechou, 1);
    return a.abertas;
  };
  assert.deepEqual(await tocar([]), [destino]);
  const anunciar = aba(`${SITE}/anunciar`); // formulário pela metade
  assert.deepEqual(await tocar([anunciar]), [destino]);
  assert.deepEqual(anunciar.passos, []);
  const certa = aba(`${destino}?x=1`);
  assert.deepEqual(await tocar([anunciar, certa]), []);
  assert.deepEqual([anunciar.passos, certa.passos], [[], ['foco', destino]]); // recarregada: a tela de ontem diria que hoje não é dia
  const semControle = aba(destino, { controlada: false });
  assert.deepEqual(await tocar([semControle]), [destino]);
  assert.deepEqual(semControle.passos, []);
  assert.deepEqual(await tocar([aba(destino, { navega: false })]), []); // já está na frente, na tela certa
  assert.deepEqual(await tocar([aba(destino, { foca: false })]), [destino]);
});

// ---------------------------------------------------------------- comando do runbook

test('runbook: o comando diz se as duas chaves são um par, sem mostrar nenhuma', async () => {
  const { execFileSync } = require('node:child_process');
  const linha = fs.readFileSync('docs/runbooks/publicar.md', 'utf8').split('\n').find((l) => l.startsWith('node --env-file'));
  assert.ok(linha, 'o comando existe');
  const comando = linha.replace(/--env-file=\S+/, '');
  const [a, b] = [await novasChaves(), await novasChaves()];
  for (const [publica, privada, combina] of [[a.publica, a.privada, true], [a.publica, b.privada, false], [a.publica, 'estragada', false], [a.publica, '', false]]) {
    const saida = execFileSync('bash', ['-c', `${comando} 2>&1`], { env: { PATH: process.env.PATH, PREMIADO_VAPID_PUBLICA: publica, PREMIADO_VAPID_PRIVADA: privada } }).toString();
    assert.match(saida, combina ? /^As chaves combinam\.\n$/ : /^As chaves NÃO combinam\.\n$/);
    for (const chave of [publica, privada].filter(Boolean)) assert.ok(!saida.includes(chave));
  }
});
