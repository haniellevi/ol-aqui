const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

test('cache do middleware descarta só o mapa de depuração do Edge em produção', () => {
  const { webpack } = carregar('next.config.ts').default;
  for (const contexto of [{ dev: true, nextRuntime: 'edge' }, { dev: false, nextRuntime: 'nodejs' }, { dev: false }]) {
    assert.deepEqual(webpack({ plugins: [] }, contexto).plugins, []);
  }
  const { plugins } = webpack({ plugins: [] }, { dev: false, nextRuntime: 'edge' });
  const modulo = { buildInfo: { importLocByPath: new Map(), cacheable: true } };
  const succeedModule = { tap: (_, executar) => { executar(modulo); executar({}); } };
  const compilation = { tap: (_, executar) => executar({ hooks: { succeedModule } }) };
  plugins[0].apply({ hooks: { compilation } });
  assert.deepEqual(modulo.buildInfo, { cacheable: true });
});
