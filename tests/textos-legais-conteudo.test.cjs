const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Confere os rascunhos da versão nova (o que vai ao ar é a parte depois de "## Texto para publicar").
// O banco recusa publicar enquanto houver "[a preencher" (migração 20261227080000); este teste cuida do resto:
// nome de fornecedor e nome da IA certos.
function publicavel(arquivo) {
  const texto = fs.readFileSync(path.join('docs/preparacao-piloto', arquivo), 'utf8');
  const marca = '## Texto para publicar';
  assert.ok(texto.includes(marca), `${arquivo} não tem a seção "${marca}"`);
  return texto.slice(texto.indexOf(marca));
}

test('textos ativos não citam Vercel nem o nome antigo do robô', () => {
  for (const arquivo of ['termos-v4.md', 'privacidade-v10.md']) {
    const texto = publicavel(arquivo);
    assert.equal(/\bVercel\b/.test(texto), false, `${arquivo} cita Vercel`);
    assert.equal(/\bMerc\b/.test(texto), false, `${arquivo} cita o nome antigo do robô (Merc)`);
  }
});

test('política cita a hospedagem, o envio de WhatsApp e a confirmação anti-robô que o código usa', () => {
  const texto = publicavel('privacidade-v10.md');
  for (const nome of ['Cloudflare', 'Evolution', 'Turnstile', 'Asaas', 'BrasilAPI', 'TypeSafe', 'OpenRouter']) {
    assert.ok(texto.includes(nome), `falta ${nome}`);
  }
  assert.ok(texto.includes('versão do texto de consentimento'), 'falta a versão do consentimento do WhatsApp');
});

test('termos apresentam a Lia e não prometem aviso no celular', () => {
  const texto = publicavel('termos-v4.md');
  assert.ok(texto.includes('a Lia'), 'falta a Lia');
  assert.equal(/aviso no celular|notificação no celular|push/i.test(texto), false, 'promete aviso no celular antes de existir');
});
