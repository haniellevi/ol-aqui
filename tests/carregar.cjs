const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Módulos de fronteira: acesso a cookies, rotas, cache, autenticação e banco.
// Carregar um deles de verdade num teste pode ligar o teste a um serviço real;
// por isso precisa de mock, ou de declaração explícita em opcoes.reaisPermitidos.
const FRONTEIRA = new Set([
  'next/headers',
  'next/navigation',
  'next/cache',
  '@clerk/nextjs/server',
  '@supabase/supabase-js',
]);

// Executa o TypeScript real com as fronteiras externas substituídas, sem credenciais ou rede.
// Regras:
// - um mock informado que nenhum módulo carregado pediu falha no fim da carga (nome errado não passa calado);
//   mock que só é pedido depois, por import dinâmico, vai em opcoes.opcionais;
// - um módulo de fronteira carregado de verdade sem mock falha, salvo opcoes.reaisPermitidos.
function carregar(arquivo, mocks = {}, opcoes = {}) {
  const contexto = {
    mocks,
    usados: new Set(),
    reaisPermitidos: new Set(opcoes.reaisPermitidos ?? []),
  };
  const modulo = carregarArquivo(arquivo, contexto);
  const opcionais = new Set(opcoes.opcionais ?? []);
  const naoPedidos = Object.keys(mocks).filter((nome) => !contexto.usados.has(nome) && !opcionais.has(nome));
  if (naoPedidos.length > 0) {
    throw new Error(
      `mock não usado em ${arquivo}: ${naoPedidos.map((n) => `"${n}"`).join(', ')}. ` +
        'Nenhum módulo carregado pediu esse nome: confira se o texto é igual ao do import. ' +
        'Se o import só acontece depois (import dinâmico), declare em opcoes.opcionais.',
    );
  }
  return modulo;
}

function carregarArquivo(arquivo, contexto) {
  const filename = path.resolve(arquivo);
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const mod = { exports: {} };
  const requireLocal = (nome) => {
    if (Object.hasOwn(contexto.mocks, nome)) {
      contexto.usados.add(nome);
      return contexto.mocks[nome];
    }
    if (nome === 'server-only') return {};
    if (nome === 'react') return { ...require('react'), cache: (f) => f };
    if (nome.startsWith('@/')) {
      const base = `src/${nome.slice(2)}`;
      if (base.endsWith(".json")) return { default: require(path.resolve(base)) };
      return carregarArquivo(fs.existsSync(`${base}.ts`) ? `${base}.ts` : `${base}.tsx`, contexto);
    }
    if (nome.startsWith('.')) {
      const base = path.resolve(path.dirname(filename), nome);
      return carregarArquivo(fs.existsSync(`${base}.ts`) ? `${base}.ts` : `${base}.tsx`, contexto);
    }
    if (FRONTEIRA.has(nome) && !contexto.reaisPermitidos.has(nome)) {
      throw new Error(
        `módulo de fronteira "${nome}" carregado de verdade em ${filename}, sem mock. ` +
          'Informe um mock desse nome ou, se o teste usa o módulo real de propósito, declare em opcoes.reaisPermitidos.',
      );
    }
    return require(nome);
  };
  new Function('require', 'module', 'exports', js)(requireLocal, mod, mod.exports);
  return mod.exports;
}
module.exports = { carregar };
