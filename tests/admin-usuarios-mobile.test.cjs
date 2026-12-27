const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const titular = {
  id: 'user_Exemplo', nome: 'Ana Lima', tipo_pessoa: 'pf', cidade: 'Corrente', whatsapp: '5589900000000',
  atualizado_em: '2026-12-10T10:00:00Z', bloqueado: false, revogado: false, loja_id: 'abc', loja_nome: 'Flores',
};

async function abrir({ ficha = false, busca = {}, usuario = titular, lista, lixeira = [], falhas = [], ids = [] } = {}) {
  const chamadas = [];
  const dados = {
    admin_usuarios: lista ?? { total: 1, itens: [usuario] },
    admin_usuario: usuario,
    admin_lixeira: { contas: lixeira },
  };
  const supabase = {
    rpc(nome, params) {
      chamadas.push([nome, params]);
      return falhas.includes(nome) ? { error: {} } : { data: dados[nome] };
    },
  };
  const { default: pagina } = carregar('src/app/admin/usuarios/' + (ficha ? '[id]/' : '') + 'page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => {
      chamadas.push(['autorizar']);
      if (falhas.includes('admin')) throw new Error('Sem permissão');
      return { supabase };
    } },
    '@/lib/dados/equipe': { EMAIL: /@/, idsPeloEmail: async email => { chamadas.push(['email', email]); return ids; } },
    '@clerk/nextjs/server': { clerkClient: async () => ({ users: { getUser: async id => {
      chamadas.push(['acesso', id]);
      if (falhas.includes('acesso')) throw new Error('Sem conexão');
      return { primaryEmailAddressId: 'a', emailAddresses: [{ id: 'a', emailAddress: 'ana@example.org' }] };
    } } }) },
    '@/lib/admin/gestao-dados': { localidadesGestao: () => ({ regioes: [], cidades: [] }) },
    '@/components/admin/historico-gestao': { HistoricoGestao: () => 'Eventos' },
    '@/app/admin/imagens-actions': {}, '@/lib/fotos': {},
    './actions': { alterarAcesso() {}, salvarUsuario() {}, bloquearUsuario() {}, lixeiraConta() {} },
    'next/link': { default: (props) => {
      const { href } = props;
      assert.notEqual(href, '/admin/usuarios/' + usuario.id, 'A linha abre a ficha por navegação direta');
      assert.notEqual(href, '/admin/usuarios', 'A ficha e o filtro retornam à lista por navegação direta');
      return require('react').createElement(require('next/link').default, props);
    } },
    'next/navigation': { redirect: destino => { throw new Error(destino); } },
  }, { opcionais: ['@clerk/nextjs/server', '@/lib/admin/gestao-dados', '@/components/admin/historico-gestao', '@/app/admin/imagens-actions', '@/lib/fotos', './actions', '@/lib/dados/equipe'] });
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(busca), params: Promise.resolve({ id: usuario.id }) }));
  return { html, chamadas };
}

test('Usuários exige administrador na lista e na ficha', async () => {
  for (const ficha of [false, true]) await assert.rejects(abrir({ ficha, falhas: ['admin'] }), /Sem permissão/);
});

test('Busca única preserva filtros na paginação e abre a ficha pela linha inteira', async () => {
  const { html, chamadas } = await abrir({ busca: { q: ' Ana Lima ', pagina: '2' }, lista: { total: 62, itens: [titular] } });
  assert.deepEqual(chamadas, [['autorizar'], ['admin_usuarios', { p_busca: 'Ana Lima', p_pagina: 2, p_ids: null }]]);
  assert.equal(html.match(/role="search"/g)?.length, 1);
  assert.match(html, /<a [^>]*href="\/admin\/usuarios\/user_Exemplo"[^>]*>[^]*?Ana Lima[^]*?Corrente[^]*?Gerenciar[^]*?<\/a>/);
  assert.match(html, /Página 2 de 3/);
  for (const n of [1, 3]) assert.ok(html.includes('q=Ana+Lima&amp;pagina=' + n));
  assert.match(html, /<a [^>]*href="\/admin\/usuarios"[^>]*>Limpar busca<\/a>/);
});

test('Busca por e-mail usa os IDs encontrados e nunca abre uma lista sem filtro se a consulta falhar', async () => {
  const busca = { q: 'ana@example.org', pagina: '1.2' };
  const { chamadas } = await abrir({ busca, ids: [titular.id] });
  assert.deepEqual(chamadas[2], ['admin_usuarios', { p_busca: '', p_pagina: 1, p_ids: [titular.id] }]);
  const erro = await abrir({ busca, ids: null });
  assert.deepEqual(erro.chamadas, [['autorizar'], ['email', busca.q]]);
  assert.match(erro.html, /busca por e-mail está indisponível/);
  assert.doesNotMatch(erro.html, /0 contas|Nenhuma conta encontrada/);
});

test('Busca vazia oferece saída e página inexistente volta à primeira página com a mesma busca', async () => {
  const lista = { total: 0, itens: [] };
  const { html } = await abrir({ lista, busca: { q: 'teste' } });
  assert.match(html, /Nenhuma conta encontrada/);
  assert.match(html, /<a [^>]*href="\/admin\/usuarios"[^>]*>Limpar busca<\/a>/);
  await assert.rejects(abrir({ lista, busca: { q: 'teste', pagina: '5' } }), /usuarios\?q=teste&pagina=1/);
  const erro = await abrir({ falhas: ['admin_usuarios'] });
  assert.match(erro.html, /Tentar de novo/);
  assert.doesNotMatch(erro.html, /0 contas|Nenhuma conta cadastrada/);
});

test('Ficha separa cadastros e acesso, preserva versão, confirmação de identidade e motivos', async () => {
  const { html } = await abrir({ ficha: true });
  assert.match(html, /ana@example.org/);
  assert.match(html, /href="\/admin\/lojas\/abc"/);
  assert.match(html, /name="versao" value="2026-12-10T10:00:00Z"/);
  assert.match(html, /<input [^>]*type="checkbox"[^>]*required=""[^>]*name="confirmar"/);
  assert.equal(html.match(/type="password"/g)?.length, 2);
  assert.equal(html.match(/name="motivo"/g)?.length, 5);
  assert.equal(html.match(/<summary/g)?.length, 6);
  assert.doesNotMatch(html, /<details[^>]* open=""/);
});

test('Ficha mostra só as ações compatíveis com suspensão, lixeira ou conta excluída', async () => {
  const suspensa = await abrir({ ficha: true, usuario: { ...titular, bloqueado: true } });
  assert.match(suspensa.html, /Reativar conta/);
  assert.doesNotMatch(suspensa.html, /Mover conta para a lixeira|Suspender conta/);
  const lixeira = await abrir({ ficha: true, lixeira: [{ id: titular.id, apagar_apos: '2027-01-01T10:00:00Z' }] });
  assert.match(lixeira.html, /Restaurar conta/);
  assert.doesNotMatch(lixeira.html, /Suspender conta|value="excluir"/);
  const excluida = await abrir({ ficha: true, usuario: { ...titular, revogado: true } });
  assert.match(excluida.html, /<fieldset disabled/);
  assert.doesNotMatch(excluida.html, /Salvar cadastro|name="operacao"|Acesso liberado/);
  assert.ok(!excluida.chamadas.some(([nome]) => nome === 'acesso'));
});

test('Falhas de acesso e lixeira preservam o cadastro sem liberar edição de senha ou exclusão', async () => {
  const { html } = await abrir({ ficha: true, falhas: ['acesso', 'admin_lixeira'] });
  assert.match(html, /Não foi possível consultar o acesso/);
  assert.match(html, /Não foi possível consultar a lixeira/);
  assert.match(html, /Salvar cadastro/);
  assert.doesNotMatch(html, /Acesso liberado|Suspender conta|Reativar conta|type="password"|value="excluir"/);
  const erro = await abrir({ ficha: true, falhas: ['admin_usuario'] });
  assert.match(erro.html, /Não foi possível abrir o cadastro/);
  assert.doesNotMatch(erro.html, /<form/);
});

test('Os dois atalhos da ficha para Usuários usam navegação direta', async () => {
  const { LinkArea } = carregar('src/components/admin/link-area.tsx');
  const atalho = LinkArea({ href: '/admin/usuarios', children: 'Usuários' });
  assert.equal(atalho.type, 'a');
  assert.equal(atalho.props.href, '/admin/usuarios');
  const { html } = await abrir({ ficha: true });
  assert.match(html, /<a [^>]*href="\/admin\/usuarios"[^>]*>[^]*?Usuários<\/a>/);
});
