const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

test('botão com destino só antecipa a página quando solicitado', () => {
  const { Botao } = carregar('src/components/ui/botao.tsx');
  const props = { href: '/privacidade', children: 'Privacidade' };
  assert.equal(Botao(props).props.prefetch, false);
  assert.equal(Botao({ ...props, prefetch: true }).props.prefetch, true);
  assert.equal(Botao({ children: 'Salvar' }).props.prefetch, undefined);
});

test('conversas só carrega ao abrir, sem perder o link', () => {
  const { IconeConversas } = carregar('src/components/conversas/icone-conversas.tsx', {
    '@/hooks/use-contagem': { useContagem: () => ({ total: 0, falhou: false }) },
  });
  const { props } = IconeConversas();
  assert.equal(props.href, '/conversas');
  assert.equal(props.prefetch, false);
});

test('consultas simultâneas compartilham a sessão só dentro da mesma renderização', async () => {
  let chamadas = 0;
  let render = new Map();
  let sessao = 'primeira';
  const { createClient } = carregar('src/lib/supabase/server.ts', {
    react: { cache: fn => (...args) => {
      if (!render.has(fn)) render.set(fn, new Map());
      const cache = render.get(fn);
      if (!cache.has(args[0])) cache.set(args[0], fn(...args));
      return cache.get(args[0]);
    } },
    '@clerk/nextjs/server': { auth: async () => ({ getToken: async () => { chamadas++; return sessao; } }) },
    '@supabase/supabase-js': { createClient: (_url, _chave, opcoes) => opcoes },
  });
  const ler = async () => (await createClient()).accessToken();
  assert.deepEqual(await Promise.all([ler(), ler()]), ['primeira', 'primeira']);
  assert.equal(chamadas, 1);
  const privado = await createClient();
  const publico = await createClient('publico');
  assert.equal(privado, await createClient());
  assert.equal(publico, await createClient('publico'));
  assert.notEqual(publico, privado);
  assert.equal(await publico.accessToken(), null);
  assert.equal(privado.db.retry, false);
  for (sessao of ['segunda', null]) {
    render = new Map();
    assert.notEqual(privado, await createClient());
    assert.equal(await ler(), sessao);
  }
  assert.equal(chamadas, 3);
});

test('início lê o preço sem esperar a região e prefere o valor regional ao global', async () => {
  const leituras = [];
  const linhas = [
    { chave: 'busca.atalho_centavos', microrregiao_id: null, valor: 12000 },
    { chave: 'busca.atalho_centavos', microrregiao_id: 'b', valor: 34000 },
  ];
  const { atalhoPrecoInicio } = carregar('src/lib/dados/paginas.ts', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': {},
    '@clerk/nextjs/server': {},
    '@/lib/supabase/server': { createClient: async () => ({
      from: () => ({ select: () => ({ in: (_, chaves) => { leituras.push(chaves); return { data: linhas }; } }) }),
    }) },
  });
  const regiao = Promise.withResolvers();
  const preco = atalhoPrecoInicio(regiao.promise);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(leituras, [['busca.atalho_centavos']]);
  regiao.resolve('b');
  assert.equal(await preco, 34000);
  assert.equal(await atalhoPrecoInicio(Promise.resolve('a')), 12000);
  assert.equal(await atalhoPrecoInicio(Promise.resolve(null)), 12000);
  linhas[1].valor = -500;
  assert.equal(await atalhoPrecoInicio(Promise.resolve('b')), null);
});

test('contadores simultâneos compartilham uma renovação e repetem só uma vez', async (t) => {
  const { lerResumo } = carregar('src/hooks/use-contagem.ts', { '@clerk/nextjs': {}, 'next/navigation': {} });
  const signal = new AbortController().signal;
  let renovacoes = 0;
  const session = { getToken: async opcoes => {
    assert.equal(opcoes.skipCache, true);
    renovacoes++;
    return 'teste';
  } };
  const chamadas = [];
  t.mock.method(global, 'fetch', async (url, opcoes) => {
    chamadas.push(url);
    if (chamadas.length <= 2) assert.deepEqual(opcoes, { signal, cache: 'no-store' });
    else assert.deepEqual(opcoes, { signal, cache: 'no-store', mode: 'same-origin', redirect: 'error',
      credentials: 'omit', headers: { Authorization: 'Bearer teste' } });
    return new Response(null, { status: chamadas.length === 3 ? 200 : 401 });
  });
  const urls = ['/api/notificacoes/resumo', '/api/conversas/resumo'];
  const respostas = await Promise.all(urls.map(url => lerResumo(url, signal, { session })));
  assert.deepEqual(respostas.map(r => r.status), [200, 401]);
  assert.equal(renovacoes, 1);
  assert.deepEqual(chamadas, [...urls, ...urls]);
});

test('contadores não repetem outras falhas, sessões ausentes, trocadas ou leituras canceladas', async (t) => {
  const { lerResumo } = carregar('src/hooks/use-contagem.ts', { '@clerk/nextjs': {}, 'next/navigation': {} });
  const controle = new AbortController();
  const ler = clerk => lerResumo('/api/conversas/resumo', controle.signal, clerk);
  let status = 503;
  const pedidos = t.mock.method(global, 'fetch', async () => new Response(null, { status }));
  await ler({ session: { getToken: async () => assert.fail('não renovar para 503') } });
  status = 401;
  await ler({ session: null });
  await ler({ session: { getToken: async () => null } });
  const clerk = { session: { getToken: async () => { clerk.session = null; return 'teste'; } } };
  await ler(clerk);
  await ler({ session: { getToken: async () => { controle.abort(); return 'teste'; } } });
  assert.equal(pedidos.mock.callCount(), 5);
});

test('a conta repete uma verificação transitória, sem liberar acessos ou repetir escritas', async () => {
  let chamadas = 0;
  let motivo;
  const { default: middleware } = carregar('src/middleware.ts', {
    '@clerk/nextjs/server': {
      createRouteMatcher: () => () => true,
      clerkMiddleware: () => () => {
        chamadas++;
        return new Response(null, { status: 307, headers: { 'x-clerk-auth-reason': motivo } });
      },
    },
    '@/lib/chaves-clerk': { chavesConfiguradas: () => undefined, chavesDaInstancia: async () => ['publica'] },
    'next/server': {},
    '@/lib/manutencao': { manutencaoLigada: () => false },
    '@/lib/supabase/leitura': {},
  });
  for (const [method, pathname, causa, n] of [
    ['GET', '/minha-conta/plano', 'jwk-remote-failed-to-load', 2],
    ['GET', '/api/notificacoes/resumo', 'unexpected-error', 2],
    ['GET', '/minha-conta', 'session-token-expired', 1],
    ['GET', '/minha-conta', 'session-token-and-uat-missing', 1],
    ['GET', '/outra', 'unexpected-error', 1],
    ['POST', '/minha-conta', 'unexpected-error', 1],
  ]) {
    chamadas = 0;
    motivo = causa;
    const resposta = await middleware({ method, nextUrl: { pathname } }, {});
    assert.equal(chamadas, n);
    assert.equal(resposta.status, 307);
  }
});

test('a segunda verificação usa apenas as chaves públicas da instância certa, com validade limitada', async t => {
  const { chavesDaInstancia } = carregar('src/lib/chaves-clerk.ts');
  const original = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  t.after(() => {
    if (original === undefined) delete process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = original;
  });
  const { publicKey } = require('node:crypto').generateKeyPairSync('rsa', { modulusLength: 2048 });
  const chave = { ...publicKey.export({ format: 'jwk' }), use: 'sig', alg: 'RS256' };
  let agora = Date.now();
  t.mock.method(Date, 'now', () => agora);
  let status = 200;
  const pedidos = t.mock.method(global, 'fetch', async () => Response.json({
    keys: [chave, { ...chave, use: 'enc' }, { ...chave, alg: 'RS512' }],
  }, { status }));
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = 'pk_test_exemplo';
  assert.equal(await chavesDaInstancia(), undefined);
  assert.equal(pedidos.mock.callCount(), 0);
  process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY = 'pk_live_' + Buffer.from('clerk.mercadodaregiao.com.br$').toString('base64url');
  const esperado = [publicKey.export({ format: 'der', type: 'spki' }).toString('base64')];
  assert.deepEqual(await chavesDaInstancia(), esperado);
  assert.deepEqual(await chavesDaInstancia(), esperado);
  assert.equal(pedidos.mock.callCount(), 1);
  const [url, opcoes] = pedidos.mock.calls[0].arguments;
  assert.equal(url, 'https://clerk.mercadodaregiao.com.br/.well-known/jwks.json');
  assert.equal(opcoes.redirect, 'error');
  assert.equal(opcoes.credentials, 'omit');
  agora += 61000;
  status = 503;
  assert.equal(await chavesDaInstancia(), undefined);
  assert.equal(pedidos.mock.callCount(), 2);
});

test('conta usa chaves locais e consulta o Clerk em rotação sem aceitar assinatura inválida', async () => {
  const usados = [];
  let rotacao = false;
  const { default: middleware } = carregar('src/middleware.ts', {
    '@clerk/nextjs/server': {
      createRouteMatcher: () => () => true,
      clerkMiddleware: (_, opcoes) => () => {
        usados.push(opcoes.jwtKey);
        if (rotacao) return new Response(null, { status: 307, headers: { 'x-clerk-auth-reason': 'token-invalid-signature' } });
        return new Response(null, { status: 200 });
      },
    },
    '@/lib/chaves-clerk': { chavesConfiguradas: () => ['publica'] },
    'next/server': {},
    '@/lib/manutencao': { manutencaoLigada: () => false },
    '@/lib/supabase/leitura': {},
  });
  const ler = pathname => middleware({ method: 'GET', nextUrl: { pathname } }, {});
  assert.equal((await ler('/api/conversas/resumo')).status, 200);
  await ler('/outra');
  rotacao = true;
  assert.equal((await ler('/minha-conta')).status, 307);
  assert.deepEqual(usados, [['publica'], undefined, ['publica'], undefined]);
});
