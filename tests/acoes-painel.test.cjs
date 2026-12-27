const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// Ações do painel que tiram loja ou conta do ar, ou tiram selo e verificação, pedem uma janela antes de enviar.
// O teste guarda o que cada formulário pede (sem abrir janela de verdade) e confere os textos e as condições.

function confirmacao() {
  const pedidos = [];
  const mock = {
    useConfirmar: () => () => Promise.resolve(true),
    confirmarAntes: (_confirmar, pedido, depois) => { pedidos.push({ pedido, depois }); return () => {}; },
  };
  return { pedidos, mock };
}

// Pedido de confirmação de um formulário: função (lê o botão apertado) ou objeto fixo.
function pedidoDe(pedido, evento = {}) {
  return typeof pedido === 'function' ? pedido(evento) : pedido;
}
const envio = (valor) => ({ nativeEvent: { submitter: { value: valor } } });

// Estado inicial fixo para componentes que só renderizam (sem disparar hooks de verdade).
function reagir(estado = null) {
  return {
    ...React,
    cache: (f) => f,
    useState: (inicial) => [estado ?? inicial, () => {}],
    useActionState: () => [null, () => {}, false],
  };
}

const usuarios = 'src/app/admin/usuarios/formularios.tsx';
const lojas = 'src/app/admin/lojas/formularios.tsx';
const acoesUsuarios = { alterarAcesso() {}, bloquearUsuario() {}, salvarUsuario() {} };
const acoesLojas = {
  acaoLoja() {}, analisarVerificacao() {}, revisarLoja() {}, decidirVerificacaoPf() {},
  decidirVerificacaoLoja() {}, resolverAvisoVerificacaoLoja() {}, revogarVendedorPf() {},
};

test('confirmação: o pedido recebe o evento do envio, para ler qual botão foi apertado', () => {
  const { confirmarAntes } = carregar('src/components/ui/confirmar.tsx', {
    '@/components/ui/alert-dialog': {},
    '@/components/ui/botao': { Botao() { return null; } },
  });
  let recebido = null;
  const evento = {
    currentTarget: { dataset: {}, isConnected: true, requestSubmit() {} },
    nativeEvent: { submitter: { value: 'recusar' } },
    preventDefault() {},
  };
  confirmarAntes(async () => true, (e) => { recebido = e; return null; })(evento);
  assert.equal(recebido, evento);
});

test('suspender conta pede confirmação com identidade; reativar envia sem janela', () => {
  const c = confirmacao();
  const { FormBloqueioUsuario } = carregar(usuarios, { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/navigation': {}, '@/components/ui/confirmar': c.mock, './actions': acoesUsuarios, react: reagir() });
  renderToStaticMarkup(React.createElement(FormBloqueioUsuario, { id: 'user_teste', bloqueado: false }));
  assert.equal(c.pedidos.length, 1);
  assert.match(pedidoDe(c.pedidos[0].pedido).titulo, /^Suspender/);
  assert.equal(pedidoDe(c.pedidos[0].pedido).perigo, true);
  assert.equal(typeof c.pedidos[0].depois, 'function', 'o formulário tem id: o envio confirmado precisa do terceiro argumento');
  const d = confirmacao();
  const reativar = carregar(usuarios, { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/navigation': {}, '@/components/ui/confirmar': d.mock, './actions': acoesUsuarios, react: reagir() });
  renderToStaticMarkup(React.createElement(reativar.FormBloqueioUsuario, { id: 'user_teste', bloqueado: true }));
  assert.equal(pedidoDe(d.pedidos[0].pedido), null);
});

test('trocar senha de outra pessoa pede o aceite de identidade e uma janela antes de enviar', () => {
  const c = confirmacao();
  const { FormSenhaUsuario } = carregar(usuarios, { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, 'next/navigation': {}, '@/components/ui/confirmar': c.mock, './actions': acoesUsuarios, react: reagir() });
  const html = renderToStaticMarkup(React.createElement(FormSenhaUsuario, { id: 'user_teste' }));
  assert.match(html, /<input [^>]*type="checkbox"[^>]*required=""[^>]*name="confirmar"/);
  assert.match(pedidoDe(c.pedidos[0].pedido).titulo, /Trocar a senha/);
  assert.equal(typeof c.pedidos[0].depois, 'function');
});

test('suspender loja pede confirmação só quando a ação escolhida é suspender', () => {
  const loja = { id: 'loja_teste', status: 'ativa' };
  const c = confirmacao();
  const suspender = carregar(lojas, { '@/components/ui/confirmar': c.mock, './actions': acoesLojas, react: reagir('suspender') });
  renderToStaticMarkup(React.createElement(suspender.FormAcaoLoja, { loja, planos: [] }));
  assert.match(pedidoDe(c.pedidos[0].pedido).titulo, /^Suspender/);
  const d = confirmacao();
  const cortesia = carregar(lojas, { '@/components/ui/confirmar': d.mock, './actions': acoesLojas, react: reagir('cortesia') });
  renderToStaticMarkup(React.createElement(cortesia.FormAcaoLoja, { loja, planos: [] }));
  assert.equal(pedidoDe(d.pedidos[0].pedido), null);
});

test('revogar verificação de loja aprovada pede janela só para o botão de recusar', () => {
  const c = confirmacao();
  const { FormRevisaoLoja } = carregar(lojas, { '@/components/ui/confirmar': c.mock, './actions': acoesLojas, react: reagir() });
  renderToStaticMarkup(React.createElement(FormRevisaoLoja, {
    loja: 'loja_teste', revisao: 1, motivos: [{ valor: 'cnpj_inativo', rotulo: 'CNPJ inativo' }],
    whatsappConfirmado: true, instagramValido: true, aprovada: true,
  }));
  const pedido = c.pedidos[0].pedido;
  assert.match(pedidoDe(pedido, envio('recusar')).titulo, /^Revogar/);
  assert.equal(pedidoDe(pedido, envio('correcao')), null);
});

test('recusar loja que ainda não tem selo não pede janela de revogação', () => {
  const c = confirmacao();
  const { FormRevisaoLoja } = carregar(lojas, { '@/components/ui/confirmar': c.mock, './actions': acoesLojas, react: reagir() });
  renderToStaticMarkup(React.createElement(FormRevisaoLoja, {
    loja: 'loja_teste', revisao: 1, motivos: [{ valor: 'cnpj_inativo', rotulo: 'CNPJ inativo' }],
    whatsappConfirmado: true, instagramValido: true, aprovada: false,
  }));
  assert.equal(pedidoDe(c.pedidos[0].pedido, envio('recusar')), null);
});

test('tirar o selo na revisão por amostra pede janela; confirmar a aprovação não pede', () => {
  const c = confirmacao();
  const { FormDecidirVerificacaoLoja } = carregar(lojas, { '@/components/ui/confirmar': c.mock, './actions': acoesLojas, react: reagir() });
  renderToStaticMarkup(React.createElement(FormDecidirVerificacaoLoja, { id: 'pedido_teste', status: 'revisao_amostra' }));
  const pedido = c.pedidos[0].pedido;
  assert.match(pedidoDe(pedido, envio('tirar_selo')).titulo, /Tirar o selo/);
  assert.equal(pedidoDe(pedido, envio('confirmar')), null);
});

test('revogar verificação de vendedor pessoa física pede janela antes de enviar', () => {
  const c = confirmacao();
  const { FormRevogarVendedorPf } = carregar(lojas, { '@/components/ui/confirmar': c.mock, './actions': acoesLojas, react: reagir() });
  renderToStaticMarkup(React.createElement(FormRevogarVendedorPf, { vitrine: 'loja_teste', nome: 'Vendedora de teste' }));
  assert.match(pedidoDe(c.pedidos[0].pedido).titulo, /^Revogar/);
});

test('exclusão de loja sem tela saiu do código: nenhum formulário ou ação a usa', () => {
  for (const arquivo of ['src/app/admin/lojas/gestao-formularios.tsx', 'src/app/admin/lojas/gestao-actions.ts']) {
    const fonte = fs.readFileSync(arquivo, 'utf8');
    assert.doesNotMatch(fonte, /FormExcluirLoja|excluirLojaAdmin/, arquivo);
  }
});
