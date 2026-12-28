const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// Tarefa 6 (S16): o administrador principal marca quem pode abrir documentos. Os outros veem só a situação.
const eu = { usuario_id: 'user_eu', nome: 'Ana', papel: 'administrador', ativo: true, criado_em: '2026-12-01T12:00:00Z' };
const membro = { ...eu, usuario_id: 'user_outro', nome: 'José', papel: 'suporte', ativo: true, microrregiao_id: null, regiao_nome: null, observacao: null };

async function renderizar({ membros = [eu, membro], principal = true, permissoes = { user_outro: false, user_eu: false } } = {}) {
  const supabase = {};
  const pagina = carregar('src/app/admin/equipe/page.tsx', { 'next/navigation': {},
    '@/lib/admin/auth': {
      exigirAdmin: async () => ({ userId: eu.usuario_id, supabase }),
      eSuperAdmin: async db => { assert.equal(db, supabase); return principal; },
    },
    '@/lib/dados/equipe': {
      listarEquipe: async () => membros,
      listarRegioes: async () => [],
    },
    './documentos': {
      listarPermissaoDocumentos: async (ids) => {
        assert.ok(ids.includes('user_outro'));
        assert.ok(!ids.includes('user_saiu'));
        return permissoes;
      },
    },
    './actions': new Proxy({}, { get: () => async () => assert.fail('A tela não executa ações ao carregar') }),
  });
  return renderToStaticMarkup(await pagina.default());
}

const fichaDe = html => html.slice(html.indexOf('id="membro-user_outro"'), html.indexOf('</details>', html.indexOf('id="membro-user_outro"')));

test('o administrador principal vê o controle para cada pessoa da equipe, com a situação atual', async () => {
  const html = await renderizar({ permissoes: { user_outro: false, user_eu: false } });
  const ficha = fichaDe(html);
  assert.match(ficha, /Pode abrir documentos: <strong>Não<\/strong>/);
  assert.match(ficha, /<button[^>]*type="submit"[^>]*>(?:<span[^>]*>)?Permitir abrir documentos/);
  assert.match(ficha, /<input type="hidden" name="ver" value="sim"\/>/);
  assert.match(ficha, /<input type="hidden" name="usuario" value="user_outro"\/>/);
  assert.match(html, /Pode abrir documentos só vale quando a chave documentos\.acesso_restrito estiver ligada em Configurações\./);
});

test('quem já tem a permissão vê o botão para tirar, que envia o valor oposto', async () => {
  const html = await renderizar({ permissoes: { user_outro: true, user_eu: false } });
  const ficha = fichaDe(html);
  assert.match(ficha, /Pode abrir documentos: <strong>Sim<\/strong>/);
  assert.match(ficha, /Tirar permissão de documentos/);
  assert.match(ficha, /<input type="hidden" name="ver" value="nao"\/>/);
});

test('o administrador comum vê só a situação, sem botão nem campo para mudar', async () => {
  const html = await renderizar({ principal: false, permissoes: { user_outro: true, user_eu: false } });
  const ficha = fichaDe(html);
  assert.match(ficha, /Pode abrir documentos: <strong>Sim<\/strong>/);
  assert.doesNotMatch(html, /Permitir abrir documentos|Tirar permissão de documentos|name="ver"/);
});

test('a própria conta mostra a situação e nunca o controle', async () => {
  const html = await renderizar({ permissoes: { user_outro: false, user_eu: true } });
  const ficha = html.slice(html.indexOf('id="membro-user_eu"'), html.indexOf('</details>', html.indexOf('id="membro-user_eu"')));
  assert.match(ficha, /Pode abrir documentos: <strong>Sim<\/strong>/);
  assert.doesNotMatch(ficha, /name="ver"/);
});

test('se a situação não puder ser lida agora, a tela diz isso e não oferece o controle', async () => {
  const html = await renderizar({ permissoes: null });
  const ficha = fichaDe(html);
  assert.match(ficha, /Pode abrir documentos: <strong>não deu para ver agora<\/strong>/);
  assert.doesNotMatch(ficha, /name="ver"/);
});

test('quem saiu da equipe não mostra a linha de documentos', async () => {
  const saiu = { ...eu, usuario_id: 'user_saiu', nome: 'Marina', papel: 'financeiro', ativo: false, desativado_em: eu.criado_em };
  const html = await renderizar({ membros: [eu, membro, saiu] });
  assert.match(html, /id="membro-user_saiu"/);
  const ficha = html.slice(html.indexOf('id="membro-user_saiu"'), html.indexOf('</details>', html.indexOf('id="membro-user_saiu"')));
  assert.doesNotMatch(ficha, /Pode abrir documentos/);
});

test('dar a permissão pede confirmação com o que a pessoa passa a ver', () => {
  const formularios = require('node:fs').readFileSync('src/app/admin/equipe/formularios.tsx', 'utf8');
  const bloco = formularios.slice(formularios.indexOf('export function FormDocumentos'));
  assert.match(bloco, /confirmarAntes\(confirmar, \(\) =>/);
  assert.match(bloco, /titulo: "Permitir abrir documentos\?"/);
  assert.match(bloco, /verificação de loja/);
  assert.match(bloco, /registrada/);
  // Tirar a permissão não pede confirmação: a função só retorna pedido quando dá a permissão.
  assert.match(bloco, /proximo \? \{/);
});

test('a ação de documentos só roda para o administrador principal e envia a permissão à função do banco', async () => {
  const chamadas = [];
  let erroRpc = null;
  const supabase = { rpc: async (nome, args) => { chamadas.push([nome, args]); return { error: erroRpc }; } };
  const acoes = carregar('src/app/admin/equipe/actions.ts', {
    'server-only': {},
    '@/lib/admin/auth': {
      exigirSuperAdmin: async () => ({ userId: eu.usuario_id, supabase }),
      exigirAdmin: async () => ({ userId: eu.usuario_id, supabase }),
    },
    '@/lib/dados/equipe': { buscarContas: async () => ({ contas: [] }) },
    'next/cache': { revalidatePath: () => {} },
    'next/navigation': { unstable_rethrow: e => { throw e; } },
  }, { opcionais: ['server-only'] });
  const form = (dados) => { const f = new FormData(); for (const [k, v] of Object.entries(dados)) f.set(k, v); return f; };

  const dar = await acoes.salvarDocumentos(null, form({ usuario: 'user_outro', ver: 'sim' }));
  assert.match(dar.ok, /Pronto/);
  assert.deepEqual(chamadas.at(-1), ['equipe_definir_documentos', { p_usuario: 'user_outro', p_ver: true }]);

  const tirar = await acoes.salvarDocumentos(null, form({ usuario: 'user_outro', ver: 'nao' }));
  assert.match(tirar.ok, /deixou de poder/);
  assert.deepEqual(chamadas.at(-1), ['equipe_definir_documentos', { p_usuario: 'user_outro', p_ver: false }]);

  const n = chamadas.length;
  assert.match((await acoes.salvarDocumentos(null, form({ usuario: 'user_outro', ver: 'talvez' }))).erro, /Sim ou Não/);
  assert.match((await acoes.salvarDocumentos(null, form({ usuario: 'nao-e-conta', ver: 'sim' }))).erro, /Conta não encontrada/);
  assert.equal(chamadas.length, n);

  erroRpc = { code: '42501', message: 'Só o administrador principal marca quem pode ver documentos.' };
  const recusado = await acoes.salvarDocumentos(null, form({ usuario: 'user_outro', ver: 'sim' }));
  assert.ok(recusado.erro);
  assert.doesNotMatch(recusado.erro, /42501|rpc|postgres/i);
});

// Só o administrador principal muda ou tira quem é da equipe (e cria administrador): a tela não oferece o que o banco recusa.
const chefe = { ...membro, usuario_id: 'user_chefe', nome: 'Rita', papel: 'administrador' };
const fichaDoChefe = html => html.slice(html.indexOf('id="membro-user_chefe"'), html.indexOf('</li>', html.indexOf('id="membro-user_chefe"')));
const fichaDoMembro = html => html.slice(html.indexOf('id="membro-user_outro"'), html.indexOf('</li>', html.indexOf('id="membro-user_outro"')));

test('administrador comum não recebe formulário para mudar nem tirar ninguém da equipe, em qualquer papel', async () => {
  const html = await renderizar({ membros: [eu, chefe, membro], principal: false, permissoes: {} });
  for (const ficha of [fichaDoChefe(html), fichaDoMembro(html)]) {
    assert.match(ficha, /Só o administrador principal muda ou tira quem já é da equipe\./);
    assert.doesNotMatch(ficha, /<form|name="papel"|name="confirmar"/);
  }
});

test('o administrador principal continua criando, mudando e tirando qualquer pessoa', async () => {
  const html = await renderizar({ membros: [eu, chefe, membro], principal: true, permissoes: {} });
  assert.match(fichaDoChefe(html), /<option value="administrador"/);
  assert.match(fichaDoChefe(html), /name="confirmar"/);
  assert.match(fichaDoMembro(html), /name="papel"/);
  assert.match(fichaDoMembro(html), /name="confirmar"/);
});

test('quem saiu da equipe pode ser reativado pelo administrador comum, sem a opção de administrador', async () => {
  const saiu = { ...chefe, ativo: false, desativado_em: eu.criado_em };
  const html = await renderizar({ membros: [eu, membro, saiu], principal: false, permissoes: {} });
  const ficha = fichaDoChefe(html);
  assert.match(ficha, /Reativar acesso/);
  assert.match(ficha, /<option value="suporte"/);
  assert.doesNotMatch(ficha, /<option value="administrador"/);
});

test('no próprio cadastro, o administrador comum é mandado ao principal', async () => {
  const html = await renderizar({ membros: [eu, membro], principal: false, permissoes: {} });
  assert.match(html, /Peça ao administrador principal para alterar seu acesso\./);
  assert.doesNotMatch(await renderizar({ membros: [eu, membro], permissoes: {} }), /Peça ao administrador principal/);
});

test('a tela explica a regra para quem não é o principal', async () => {
  const html = await renderizar({ membros: [eu, membro], principal: false, permissoes: {} });
  assert.match(html, /Só o administrador principal muda ou tira quem é da equipe e cria administrador\./);
});

test('a busca para adicionar à equipe segue a mesma regra dos papéis', () => {
  const fonte = require('node:fs').readFileSync('src/app/admin/equipe/formularios.tsx', 'utf8');
  const busca = fonte.slice(fonte.indexOf('export function BuscaConta'));
  assert.match(busca, /<FormPapel[^>]*principal=\{principal\}/);
  const pagina = require('node:fs').readFileSync('src/app/admin/equipe/page.tsx', 'utf8');
  assert.match(pagina, /<BuscaConta[^>]*principal=\{principal\}/);
});

test('a situação é lida pelo servidor, porque o usuário logado não tem acesso à coluna', async () => {
  const pedidos = [];
  const { listarPermissaoDocumentos } = carregar('src/app/admin/equipe/documentos.ts', {
    'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/falhas': { registrarFalha: async () => {} },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ from: tabela => ({ select: colunas => ({ in: async (campo, ids) => {
      pedidos.push([tabela, colunas, campo, ids]);
      return { data: [{ id: 'user_outro', ver_documentos: true }], error: null };
    } }) }) }) },
  });
  assert.deepEqual(await listarPermissaoDocumentos(['user_outro']), { user_outro: true });
  assert.deepEqual(pedidos, [['perfis', 'id, ver_documentos', 'id', ['user_outro']]]);
  assert.deepEqual(await listarPermissaoDocumentos([]), {});
});
