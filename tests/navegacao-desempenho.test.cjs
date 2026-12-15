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
    react: { cache: fn => () => {
      if (!render.has(fn)) render.set(fn, fn());
      return render.get(fn);
    } },
    '@clerk/nextjs/server': { auth: async () => ({ getToken: async () => { chamadas++; return sessao; } }) },
    '@supabase/supabase-js': { createClient: (_url, _chave, opcoes) => opcoes },
  });
  const ler = async () => (await createClient()).accessToken();
  assert.deepEqual(await Promise.all([ler(), ler()]), ['primeira', 'primeira']);
  assert.equal(chamadas, 1);
  for (sessao of ['segunda', null]) {
    render = new Map();
    assert.equal(await ler(), sessao);
  }
  assert.equal(chamadas, 3);
});
