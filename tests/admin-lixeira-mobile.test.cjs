const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const vazio = { contas: [], lojas: [], anuncios: [] };
const ontem = new Date(Date.now() - 86_400_000).toISOString();
const amanha = new Date(Date.now() + 86_400_000).toISOString();
const loja = { id: 'v1', nome: 'Mercado do bairro', origem: 'dono', anuncios: 1, excluida_em: ontem, apagar_apos: amanha };
const conta = { id: 'u1', nome: 'Titular', origem: 'usuario', motivo: 'Pedido do usuário', pedida_em: ontem, apagar_apos: ontem };
const anuncio = { id: 'a1', titulo: '  ', loja: loja.nome, excluido_em: ontem, apagar_apos: amanha };

async function renderizar(data, superAdmin = false, error = null) {
  const supabase = { rpc: async nome => {
    assert.equal(nome, 'admin_lixeira');
    return { data, error };
  } };
  const pagina = carregar('src/app/admin/lixeira/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase }), eSuperAdmin: async () => superAdmin },
    './actions': new Proxy({}, { get: () => async () => assert.fail('Abrir a lixeira não pode alterar registros') }),
  });
  return renderToStaticMarkup(await pagina.default());
}

test('lixeira vazia usa um único aviso, sem formulários ou grupos vazios', async () => {
  const html = await renderizar(vazio, true);
  assert.equal(html.match(/data-slot="empty"/g)?.length, 1);
  assert.match(html, /30 dias/);
  assert.match(html, /Atualizar/);
  assert.doesNotMatch(html, /<form|<h2[^>]*>Contas|Apagar de vez/);
});

test('falha ao carregar e resposta incompleta permitem tentar de novo sem sugerir uma lixeira vazia', async () => {
  for (const html of [await renderizar(vazio, true, { message: 'privado' }), await renderizar({ contas: [] })]) {
    assert.match(html, /role="alert"/);
    assert.match(html, /href="\/admin\/lixeira"/);
    assert.doesNotMatch(html, /privado|Lixeira vazia|<form/);
  }
});

test('cada linha exibe o prazo antes de abrir, sem antecipação de limpeza para um administrador comum', async () => {
  const html = await renderizar({ contas: [conta], lojas: [loja], anuncios: [anuncio] });
  assert.equal(html.match(/<details\b/g)?.length, 3);
  assert.match(html, /Próxima limpeza[^]*?<\/summary>[^]*?Pedido do usuário/);
  assert.match(html, /Falta 1 dia/);
  assert.match(html, /1 anúncio</);
  assert.equal(html.match(/value="restaurar"/g)?.length, 2);
  assert.match(html, /href="\/admin\/anuncios\/a1"/);
  assert.match(html, /Meus anúncios/);
  assert.doesNotMatch(html, /<details[^>]* open|Apagar de vez agora/);
});

test('loja excluída junto com a conta não tem ações independentes mesmo para super admin', async () => {
  const html = await renderizar({ ...vazio, lojas: [{ ...loja, origem: 'conta' }] }, true);
  assert.match(html, /junto com a conta do titular/);
  assert.match(html, /href="\/admin\/lojas\/v1"/);
  assert.doesNotMatch(html, /<form|Apagar de vez|Restaurar/);
});

test('exclusão definitiva mantém nome, confirmação e motivo obrigatórios, inclusive em anúncio sem título', async () => {
  const html = await renderizar({ contas: [conta], lojas: [loja], anuncios: [anuncio] }, true);
  assert.equal(html.match(/<form[^>]*method="post"/g)?.length, 5);
  assert.equal(html.match(/<input[^>]*required=""[^>]*name="confirmacao"/g)?.length, 3);
  assert.equal(html.match(/<input[^>]*required=""[^>]*name="confirmar"/g)?.length, 3);
  assert.equal(html.match(/<input[^>]*required=""[^>]*name="motivo"/g)?.length, 5);
  assert.match(html, /Digite Anúncio sem título para confirmar/);
});
