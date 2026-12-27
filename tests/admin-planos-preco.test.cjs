const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { carregar } = require('./carregar.cjs');
const { pedidoPrecoPlano } = carregar('src/app/admin/planos/preco-confirmacao.ts');

test('preço de plano sem mudança não pede confirmação', () => {
  assert.equal(pedidoPrecoPlano(2750, '27,50'), null);
  assert.equal(pedidoPrecoPlano(2750, ' 27,50 '), null);
});

test('preço de plano mudado mostra antes e depois, como o preço de destaque', () => {
  const pedido = pedidoPrecoPlano(2750, '29,90');
  assert.equal(pedido.titulo, 'Confirmar o novo preço?');
  assert.equal(pedido.acao, 'Salvar');
  // O Intl põe espaço não quebrável depois de R$; a comparação aceita qualquer espaço.
  assert.equal(pedido.texto.replace(/\s/g, ' '), 'Antes R$ 27,50, agora R$ 29,90. Vale para novas assinaturas.');
});

test('preço zerado ou vazio mostra o zero que será gravado', () => {
  assert.match(pedidoPrecoPlano(2750, '').texto.replace(/\s/g, ' '), /agora R\$ 0,00\./);
});

test('preço digitado inválido não pede confirmação: o servidor explica o erro', () => {
  assert.equal(pedidoPrecoPlano(2750, 'abc'), null);
});

test('o formulário de plano pede confirmação só ao editar e envia pela mesma rota', () => {
  const fonte = fs.readFileSync('src/app/admin/planos/form-plano.tsx', 'utf8');
  assert.match(fonte, /confirmarAntes\(confirmar, /);
  assert.match(fonte, /pedidoPrecoPlano\(/);
  assert.match(fonte, /novo\s+\? enviarSemLimpar\(acao\)/);
});
