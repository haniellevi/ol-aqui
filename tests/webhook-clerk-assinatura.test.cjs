const { test } = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { NextRequest } = require('next/server');
const { Webhook } = require('standardwebhooks');
const { carregar } = require('./carregar.cjs');

// Exercita o verificador do SDK. Só a consulta ao Clerk e o banco são simulados.
test('Clerk aceita o corpo original assinado e recusa falhas antes de consultar a conta', async (t) => {
  const chave = 'CLERK_WEBHOOK_SIGNING_SECRET';
  const anterior = process.env[chave];
  t.after(() => {
    if (anterior === undefined) delete process.env[chave];
    else process.env[chave] = anterior;
  });
  const segredo = () => 'whsec_' + randomBytes(32).toString('base64');
  process.env[chave] = segredo();
  const assinatura = new Webhook(process.env[chave]);
  const id = 'user_ensaio';
  const acoes = [];
  let removida = false;
  const falhas = [];
  const { POST } = carregar('src/app/api/webhooks/clerk/route.ts', {
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { getUser: async (uid) => {
      acoes.push(['consulta', uid]);
      if (removida) throw Object.assign(new Error('Conta removida'), { status: 404 });
      return { id: uid };
    } } }) },
    '@/lib/perfil': { sincronizarPerfil: async (u) => acoes.push(['sincronizar', u.id]) },
    '@/lib/conta-exclusao': { apagarConta: async (uid) => acoes.push(['apagar', uid]) },
    '@/lib/falhas': { registrarFalha: async (tipo) => { falhas.push(tipo); } },
  });

  const agora = new Date();
  function assinar(type) {
    const body = JSON.stringify({ type, data: { id, first_name: 'João' } }, null, 2);
    const msg = 'msg_' + type;
    return { body, headers: {
      'content-type': 'application/json',
      'svix-id': msg,
      'svix-timestamp': String(Math.floor(agora.getTime() / 1000)),
      'svix-signature': assinatura.sign(msg, agora, body),
    } };
  }
  const enviar = async (dados) => (await POST(new NextRequest('https://site.test/api/webhooks/clerk', {
    method: 'POST', ...dados,
  }))).status;

  for (const type of ['user.created', 'user.updated', 'user.deleted']) {
    removida = type === 'user.deleted';
    assert.equal(await enviar(assinar(type)), 200);
  }
  assert.deepEqual(acoes, ['sincronizar', 'sincronizar', 'apagar'].flatMap(op => [['consulta', id], [op, id]]));
  const evento = assinar('user.deleted');
  assert.equal(await enviar({ ...evento, body: evento.body + ' ' }), 400);
  assert.equal(await enviar({ body: evento.body }), 400);
  process.env[chave] = segredo();
  assert.equal(await enviar(evento), 400);
  delete process.env[chave];
  assert.equal(await enviar(evento), 400);
  assert.equal(acoes.length, 6);
});
