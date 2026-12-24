const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

test('O cabeçalho acompanha a sessão recuperada, a saída e a troca de conta', () => {
  let sessao = { isLoaded: false };
  let atualizacoes = 0;
  const { SessaoCabecalho } = carregar('src/components/conta/avisos-conta.tsx', {
    react: { useEffect: efeito => efeito() },
    'next/dynamic': { default: () => null },
    'next/navigation': { useRouter: () => ({ refresh: () => atualizacoes++ }) },
    '@clerk/nextjs': { useAuth: () => sessao },
  });
  const cabecalho = usuario => SessaoCabecalho({ usuario, visitante: 'Entrar', children: 'Conta' });
  assert.equal(cabecalho('ana'), 'Conta');
  sessao = { isLoaded: true, userId: null };
  assert.equal(cabecalho(null), 'Entrar');
  assert.equal(atualizacoes, 0);
  sessao.userId = 'ana';
  assert.equal(cabecalho(null), 'Conta');
  assert.equal(cabecalho('ana'), 'Conta');
  assert.equal(atualizacoes, 1);
  sessao.userId = 'bia';
  assert.equal(cabecalho('ana'), 'Conta');
  sessao.userId = null;
  assert.equal(cabecalho('bia'), 'Entrar');
  assert.equal(atualizacoes, 3);
});
