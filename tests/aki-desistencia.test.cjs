const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { carregar } = require('./carregar.cjs');

// Sem a flag, quem fecha a página antes de ela chegar vira erro "had hung" na Cloudflare.
test('Worker é avisado quando o visitante desiste', () => {
  for (const arquivo of ['wrangler.jsonc', 'wrangler.producao.jsonc']) {
    const linha = readFileSync(join(__dirname, '..', arquivo), 'utf8').match(/"compatibility_flags":.*$/m)[0];
    assert.match(linha, /"enable_request_signal"/, arquivo);
  }
});

// Com a flag, o Worker é encerrado junto com a conexão: o chat precisa segurá-lo até registrar o gasto.
test('chat segura o Worker até a Lia terminar, mesmo com a pessoa indo embora', async () => {
  let seguro, liberarMotor, liberado = false;
  const motor = new Promise((r) => { liberarMotor = r; });
  const { POST } = carregar('src/app/api/aki/route.ts', {
    'next/server': { after: (tarefa) => { seguro = tarefa; } },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'exemplo' }) },
    '@/lib/perfil': { garantirPerfil: async () => {} },
    '@/lib/supabase/server': { createClient: async () => ({}) },
    '@/lib/aki/motor': {
      lerAjustes: async () => ({}), lerPodeEnviar: async () => ({}), motivoFinal: () => null,
      limitesFoto: () => ({ maxKb: 500 }), estadoAki: async () => ({}), responder: () => motor,
    },
    '@/lib/aki/textos': { mensagemBloqueio: () => '' },
    '@/lib/aki/validar': { ehId: () => false },
  });
  const resposta = await POST(new Request('https://exemplo.invalid/api/aki', { method: 'POST', body: '{"texto":"oi"}' }));
  assert.ok(seguro, 'a rota não pediu para o Worker ficar vivo');
  seguro.then(() => { liberado = true; });
  await resposta.body.cancel();
  await new Promise((r) => setImmediate(r));
  assert.equal(liberado, false);
  liberarMotor();
  await seguro;
  assert.equal(liberado, true);
});
