const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

// Lia: o OpenRouter só recebe conversa com regra de não guardar e não treinar (zdr e data_collection deny).
// O OpenAI direto não recebe esse bloco. A chave robo.exigir_sem_retencao (padrão ligada) decide.
const lib = () => carregar('src/lib/aki/provedores/openai.ts', {});
const pedido = {
  modelo: 'openai/gpt-4.1-mini',
  sistemaFixo: 'sistema',
  mensagens: [{ papel: 'usuario', partes: [{ tipo: 'texto', texto: 'oi' }] }],
  maxTokens: 100,
};

async function chamar(adaptador, variavel, extra) {
  const antes = global.fetch, chaveAntes = process.env[variavel]; const pedidos = [];
  global.fetch = async (url, op) => {
    pedidos.push({ url, headers: op.headers, corpo: JSON.parse(op.body) });
    return new Response('data: [DONE]\n\n', { status: 200, headers: { 'content-type': 'text/event-stream' } });
  };
  process.env[variavel] = 'teste';
  try {
    await adaptador.conversar({ ...pedido, ...extra }, () => {});
  } finally {
    global.fetch = antes;
    if (chaveAntes === undefined) delete process.env[variavel]; else process.env[variavel] = chaveAntes;
  }
  return pedidos[0];
}

test('OpenRouter pede sem guardar e sem treinar, por padrão, sem teto de preço', async () => {
  const p = await chamar(lib().openrouter, 'OPENROUTER_API_KEY', {});
  assert.equal(p.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.deepEqual(p.corpo.provider, { require_parameters: true, data_collection: 'deny', zdr: true, allow_fallbacks: true });
  assert.equal(p.corpo.provider.max_price, undefined);
  assert.equal(p.headers['X-Title'], 'Mercado da Regiao');
  assert.ok(p.headers['HTTP-Referer']);
});

test('OpenRouter sem a chave de retenção ligada: o bloco não é enviado', async () => {
  const p = await chamar(lib().openrouter, 'OPENROUTER_API_KEY', { exigirSemRetencao: false });
  assert.equal(p.corpo.provider, undefined);
  assert.equal(p.corpo.max_tokens, 100);
});

test('OpenAI direto nunca recebe o bloco do OpenRouter e segue com max_completion_tokens', async () => {
  const p = await chamar(lib().openai, 'OPENAI_API_KEY', { exigirSemRetencao: true });
  assert.equal(p.url, 'https://api.openai.com/v1/chat/completions');
  assert.equal(p.corpo.provider, undefined);
  assert.equal(p.corpo.max_completion_tokens, 100);
  assert.equal(p.corpo.max_tokens, undefined);
});
