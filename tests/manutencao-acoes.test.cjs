const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

const CODIGO = 'codigo-de-teste-bem-comprido-123';

function acoes(gravar = () => {}) {
  return carregar('src/app/manutencao/actions.ts', {
    'next/headers': { cookies: async () => ({ set: gravar }) },
    'next/navigation': { redirect(url) { throw Object.assign(new Error('NEXT_REDIRECT'), { url }); } },
  });
}

function formulario(codigo) {
  const form = new FormData();
  form.set('codigo', codigo);
  return form;
}

/** Roda com a manutenção ligada e a chave da equipe, e devolve o ambiente ao normal depois. */
async function comManutencao(fn) {
  const antes = { MANUTENCAO: process.env.MANUTENCAO, MANUTENCAO_CODIGO: process.env.MANUTENCAO_CODIGO };
  process.env.MANUTENCAO = '1';
  process.env.MANUTENCAO_CODIGO = CODIGO;
  try {
    return await fn();
  } finally {
    for (const [chave, valor] of Object.entries(antes)) {
      if (valor === undefined) delete process.env[chave]; else process.env[chave] = valor;
    }
  }
}

test('liberarEquipe: código errado redireciona com erro só depois de 1 s', () => comManutencao(async () => {
  let url = null;
  const inicio = Date.now();
  await acoes().liberarEquipe(formulario('codigo-errado')).catch((erro) => { url = erro.url ?? null; });
  const decorrido = Date.now() - inicio;
  assert.equal(url, '/manutencao?erro=1');
  assert.ok(decorrido >= 900, `redirecionou após ${decorrido} ms, esperado pelo menos 1000 ms`);
}));

test('liberarEquipe: código certo grava o cookie sem atraso', () => comManutencao(async () => {
  let gravou = null;
  let url = null;
  const inicio = Date.now();
  await acoes((nome, valor) => { gravou = { nome, valor }; }).liberarEquipe(formulario(CODIGO)).catch((erro) => { url = erro.url ?? null; });
  assert.ok(Date.now() - inicio < 500, 'código certo não deve esperar');
  assert.equal(gravou?.nome, 'mdr_manutencao');
  assert.equal(url, '/');
}));
