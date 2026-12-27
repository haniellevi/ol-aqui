const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { carregar } = require('./carregar.cjs');

// Cria um arquivo TypeScript temporário para a carga. Some quando o teste termina.
function arquivoTemporario(t, codigo) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'carregar-teste-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const arquivo = path.join(pasta, 'modulo.ts');
  fs.writeFileSync(arquivo, codigo);
  return arquivo;
}

test('mock com nome que nenhum import pede falha, com o nome na mensagem', (t) => {
  const arquivo = arquivoTemporario(t, "import { join } from 'node:path';\nexport const juntar = join;\n");
  assert.throws(
    () => carregar(arquivo, { 'node:caminho-errado': {} }),
    (erro) => erro.message.includes('mock não usado') && erro.message.includes('node:caminho-errado'),
  );
});

test('mock informado e pedido pelo módulo passa', (t) => {
  const arquivo = arquivoTemporario(t, "import { auth } from '@clerk/nextjs/server';\nexport const quem = () => auth();\n");
  const { quem } = carregar(arquivo, { '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_teste' }) } });
  assert.equal(typeof quem, 'function');
});

test('mock usado só por módulo aninhado conta como usado', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'carregar-teste-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  fs.writeFileSync(path.join(pasta, 'ajudante.ts'), "import { auth } from '@clerk/nextjs/server';\nexport const quem = () => auth();\n");
  const arquivo = path.join(pasta, 'principal.ts');
  fs.writeFileSync(arquivo, "import { quem } from './ajudante';\nexport const q = quem;\n");
  const mocks = { '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_teste' }) } };
  assert.doesNotThrow(() => carregar(arquivo, mocks));
});

test('mock só pedido por import dinâmico passa se estiver em opcoes.opcionais', (t) => {
  const arquivo = arquivoTemporario(t, "export async function depois() { const m = await import('pacote-dinamico-teste'); return m; }\n");
  const mocks = { 'pacote-dinamico-teste': { ok: true } };
  assert.throws(() => carregar(arquivo, mocks), /mock não usado/);
  assert.doesNotThrow(() => carregar(arquivo, mocks, { opcionais: ['pacote-dinamico-teste'] }));
});

test('módulo de fronteira carregado sem mock falha', (t) => {
  const arquivo = arquivoTemporario(t, "import { cookies } from 'next/headers';\nexport const pegar = cookies;\n");
  assert.throws(
    () => carregar(arquivo, {}),
    (erro) => erro.message.includes('next/headers') && erro.message.includes('sem mock'),
  );
});

test('módulo de fronteira passa se o teste declara uso do real em opcoes.reaisPermitidos', (t) => {
  const arquivo = arquivoTemporario(t, "import { cookies } from 'next/headers';\nexport const pegar = cookies;\n");
  assert.doesNotThrow(() => carregar(arquivo, {}, { reaisPermitidos: ['next/headers'] }));
});

test('módulo externo comum passa sem mock', (t) => {
  const arquivo = arquivoTemporario(t, "import { join } from 'node:path';\nexport const juntar = () => join('a', 'b');\n");
  const { juntar } = carregar(arquivo, {});
  assert.equal(juntar(), path.join('a', 'b'));
});
