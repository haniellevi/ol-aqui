const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// Textos das telas de exclusão que não são o formulário de conta: a página "conta em exclusão"
// e a lixeira do painel. Os avisos dizem o que fica guardado (pagamentos e conteúdo congelado),
// no mesmo sentido da tela de exclusão da conta (tests/excluir-conta-texto.test.cjs).

function textoDe(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

const semAcao = (props) => React.createElement('button', null, props.children);
const hooksGestao = {
  useGestaoForm: () => [{}, () => {}, false],
  CampoGestao: () => null,
  MotivoGestao: () => null,
  RetornoGestao: () => null,
};
const mocksLixeira = {
  '@/components/ui/botao': { Botao: semAcao, classesBotao: () => '' },
  '@/components/ui/confirmar': { confirmarAntes: () => undefined, useConfirmar: () => () => {} },
  '@/components/admin/form-gestao': hooksGestao,
  '@/components/admin/ui': { Cartao: (p) => React.createElement('div', null, p.children) },
  './actions': {},
};
const lixeira = carregar('src/app/admin/lixeira/formularios.tsx', mocksLixeira);
const { FormLixeiraConta, FormApagarDeVez, FormLixeiraLoja } = lixeira;

const PROIBIDAS = ['apagados de vez', 'apagada de vez', 'Depois são apagados', 'sem dados pessoais'];

test('lixeira: conta na lixeira diz o que fica guardado, com a data da limpeza', () => {
  const html = renderToStaticMarkup(React.createElement(FormLixeiraConta, { id: 'u1', naLixeira: true, apagarApos: '2027-01-26T12:00:00Z' }));
  const texto = textoDe(html);
  assert.match(texto, /Os dados serão apagados em \d{2}\/\d{2}\/\d{4}, exceto pagamentos e conteúdo congelado como prova\./);
  for (const frase of PROIBIDAS) assert.equal(texto.includes(frase), false, `ainda diz "${frase}"`);
});

test('lixeira: conta ativa avisa que, depois dos 30 dias, fica o que é pagamento ou prova', () => {
  const html = renderToStaticMarkup(React.createElement(FormLixeiraConta, { id: 'u1', naLixeira: false, apagarApos: null }));
  const texto = textoDe(html);
  assert.match(texto, /ficam 30 dias na lixeira\. Depois, apagamos os dados, exceto pagamentos e conteúdo congelado como prova\./);
  for (const frase of PROIBIDAS) assert.equal(texto.includes(frase), false, `ainda diz "${frase}"`);
});

test('lixeira: apagar de vez não promete "sem dados pessoais" sobre pagamentos', () => {
  const html = renderToStaticMarkup(React.createElement(FormApagarDeVez, { tipo: 'conta', id: 'u1', nome: 'Titular' }));
  const texto = textoDe(html);
  assert.match(texto, /Não dá para desfazer\. Pagamentos e conteúdo congelado como prova ficam guardados\./);
  for (const frase of PROIBIDAS) assert.equal(texto.includes(frase), false, `ainda diz "${frase}"`);
});

test('lixeira: loja ativa diz que a vitrine e os anúncios saem, e que anúncio congelado fica', () => {
  const html = renderToStaticMarkup(React.createElement(FormLixeiraLoja, { id: 'v1', naLixeira: false, comConta: false }));
  const texto = textoDe(html);
  assert.match(texto, /ficam 30 dias na lixeira\. Depois, apagamos de vez a vitrine e os anúncios, exceto os congelados como prova\./);
  for (const frase of PROIBIDAS) assert.equal(texto.includes(frase), false, `ainda diz "${frase}"`);
});

test('página "conta em exclusão": diz que os dados são apagados, exceto o que a lei manda guardar', async () => {
  const pagina = carregar('src/app/conta-em-exclusao/page.tsx', {
    '@/lib/marca': { marca: { horizontal: '/marca.png' } },
    '@/lib/conta-exclusao': { contaEmExclusao: async () => true },
    'next/image': { default: () => React.createElement('img', null) },
    '@clerk/nextjs': { SignOutButton: (p) => p.children },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_teste' }) },
    'next/navigation': { redirect: (destino) => { throw new Error(`redirecionou para ${destino}`); } },
    '@/lib/supabase/server': {
      createClient: async () => ({
        rpc: async () => ({ data: { apagar_apos: '2027-01-26T12:00:00Z', pode_cancelar: true } }),
      }),
    },
    '@/components/ui/botao': { Botao: semAcao, classesBotao: () => '' },
    '@/components/conta/aviso': { Aviso: (p) => React.createElement('div', null, p.children) },
    'lucide-react': { Download: () => null },
    './actions': { cancelarExclusao: async () => {} },
  });
  const html = renderToStaticMarkup(await pagina.default({ searchParams: Promise.resolve({}) }));
  const texto = textoDe(html);
  assert.match(texto, /Seus dados serão apagados em \d+ de janeiro de 2027 ?, exceto o que a lei manda guardar/);
  for (const frase of ['apagados de vez', 'Eles serão apagados']) {
    assert.equal(texto.includes(frase), false, `ainda diz "${frase}"`);
  }
});

test('lixeira: a mensagem de "apagar de vez" diz o que fica, sem prometer "sem dados pessoais"', async () => {
  const acoes = carregar('src/app/admin/lixeira/actions.ts', {
    'next/cache': { revalidatePath: () => {} },
    'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase: { rpc: async () => ({ error: null }) } }) },
    '@/lib/limpeza': { executarLimpeza: async () => ({ falhas: 0 }) },
  });
  const form = new FormData();
  form.set('tipo', 'conta');
  form.set('alvo', 'user_teste');
  form.set('confirmar', 'on');
  form.set('confirmacao', 'Titular');
  form.set('motivo', 'pedido da própria pessoa');
  const r = await acoes.apagarDeVez({}, form);
  assert.equal(r.ok, 'Apagado de vez. Ficaram guardados só os registros de pagamento e o que está congelado como prova.');
});
