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
    react: { useState: valor => [valor], useEffect() {} },
    'next/navigation': { useRouter: () => ({}), usePathname: () => '/' },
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
  const { atalhoPrecoInicio } = carregar('src/lib/dados/paginas.ts', {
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
