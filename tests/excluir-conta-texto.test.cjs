const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// A tela de exclusão começa fechada; aqui ela é aberta de propósito para mostrar a lista de avisos.
function abrirTela(temPagamentos) {
  const hooks = {
    ...React,
    useState: (inicial) => [typeof inicial === 'boolean' ? true : inicial, () => {}],
    useActionState: (_acao, inicial) => [inicial, () => {}, false],
    useEffect: () => {},
  };
  const ExcluirConta = carregar('src/components/conta/excluir-conta.tsx', {
    react: hooks,
    '@clerk/nextjs': { useClerk: () => ({ signOut: async () => {} }) },
    '@/app/(conta)/minha-conta/privacidade/actions': { excluirConta: async () => null },
  }).ExcluirConta;
  return renderToStaticMarkup(React.createElement(ExcluirConta, { temPagamentos }));
}

function avisos(html) {
  return [...html.matchAll(/<li>([^<]*)<\/li>/g)].map((m) => m[1]);
}

test('tela de exclusão diz só o que o site faz: guarda da lei em vez de apagamento total', () => {
  const sem = avisos(abrirTela(false));
  assert.equal(sem.length, 3);
  assert.equal(sem[2], 'Depois de 30 dias, apagamos seus dados, exceto o que a lei manda guardar, como pagamentos, e o conteúdo guardado como prova.');

  const com = avisos(abrirTela(true));
  assert.equal(com.length, 4);
  assert.equal(com[2], sem[2]);
  assert.equal(com[3], 'Registros de pagamento da sua loja ficam guardados pelo prazo da lei.');
});

test('a frase da tela não promete apagar dados que o site guarda pela lei', () => {
  for (const temPagamentos of [false, true]) {
    const texto = avisos(abrirTela(temPagamentos)).join(' ');
    assert.equal(texto.includes('apagados de vez'), false, 'ainda diz que apaga tudo de vez');
    assert.equal(texto.includes('sem seus dados pessoais'), false, 'frase antiga sobre dados pessoais');
  }
});
