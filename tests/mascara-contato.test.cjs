const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

// Regra única de contato para o que sai para a IA (busca que entende, pedidos do Radar, sugestão de categoria).
const lib = () => carregar('src/lib/mascara-contato.ts');

test('preços soltos ficam no texto que vai à IA', () => {
  const { mascararPedidoIA } = lib();
  assert.equal(mascararPedidoIA('moto 800 1000 1200'), 'moto 800 1000 1200');
  assert.equal(mascararPedidoIA('sofá por 1.500 ou 2 mil'), 'sofá por 1.500 ou 2 mil');
});

test('telefone com DDD, CPF e CNPJ não chegam à IA', () => {
  const { mascararPedidoIA } = lib();
  for (const dado of ['(86) 99999-9999', '86 99999-9999', '86999999999', '123.456.789-09', '12.345.678/0001-90']) {
    assert.equal(mascararPedidoIA(`geladeira ${dado} até 800`), 'geladeira [numero] até 800', dado);
  }
});

test('e-mail e link continuam saindo como [removido]', () => {
  const { mascararPedidoIA } = lib();
  assert.equal(
    mascararPedidoIA('pix x@y.com ou loja.com.br/a e https://x.test/b'),
    'pix [removido] ou [removido] e [removido]',
  );
  assert.equal(mascararPedidoIA('comprei a bike aro 29. Valeu'), 'comprei a bike aro 29. Valeu');
});

test('corta em 300 letras, como a máscara antiga', () => {
  const { mascararPedidoIA } = lib();
  assert.equal(mascararPedidoIA('comprei ' + 'a'.repeat(400)).length, 300);
});

test('texto que sobrou só com marca de máscara é reconhecido', () => {
  const { mascararPedidoIA, soMarcas } = lib();
  assert.equal(soMarcas(mascararPedidoIA('(86) 99999-9999')), true);
  assert.equal(soMarcas(mascararPedidoIA('x@y.com [removido]')), true);
  assert.equal(soMarcas(mascararPedidoIA('racao 86 99999-9999')), false);
  assert.equal(soMarcas(mascararPedidoIA('moto 800')), false);
});

test('a busca usa a mesma regra de contato: o número some, o preço fica', () => {
  const { mascararContato, RE_CONTATO } = lib();
  assert.equal(mascararContato('geladeira 86 99999-9999 até 800').replace(/\s+/g, ' ').trim(), 'geladeira [numero] até 800');
  assert.equal(mascararContato('moto 800 1000 1200'), 'moto 800 1000 1200');
  assert.ok(RE_CONTATO.global, 'a regra é global para a busca achar todos os contatos');
});

test('telefone com DDD escrito com espaços também não chega à IA', () => {
  const { mascararPedidoIA } = lib();
  for (const dado of ['86 99999 9999', '86 9 9999 9999', '86 9999 9999', '+55 86 9999 9999', '8699999 9999', '(86) 9999 9999']) {
    assert.equal(mascararPedidoIA(`geladeira ${dado} até 800`), 'geladeira [numero] até 800', dado);
  }
  assert.equal(mascararPedidoIA('Vendo bolo, chama 86 99999 9999'), 'Vendo bolo, chama [numero]');
});

test('listas de preço com espaço continuam saindo, mesmo com 2 ou 3 grupos de números', () => {
  const { mascararPedidoIA } = lib();
  for (const preco of ['800 1000 1200', '10 1000 1200', '20 500 900 1000', '70 1000 1200', 'de 500 a 1000 ou 1200']) {
    assert.equal(mascararPedidoIA(`moto ${preco}`), `moto ${preco}`, preco);
  }
});
