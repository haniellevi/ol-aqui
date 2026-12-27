const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

// A janela de confirmação precisa estar montada na mesma tela que usa a pergunta.
// Sem ela, a pergunta cai na caixa do navegador, que o app não usa.
test('Minhas lojas monta a janela de confirmação, porque "Sair desta loja" e "Descartar rascunho" perguntam antes', () => {
  const pagina = fs.readFileSync('src/app/(conta)/minha-conta/lojas/page.tsx', 'utf8');
  assert.match(pagina, /import \{ JanelaConfirmar \} from "@\/components\/ui\/confirmar"/);
  assert.match(pagina, /<JanelaConfirmar \/>/);
});
