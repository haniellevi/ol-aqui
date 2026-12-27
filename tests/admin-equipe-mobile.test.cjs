const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { createElement } = require('react');
const { carregar } = require('./carregar.cjs');

const { PAPEIS, NOME_PAPEL, O_QUE_FAZ } = carregar('src/lib/tipos-equipe.ts');
const regioes = [{ id: 'norte', nome: 'Vale Norte' }];
const eu = { usuario_id: 'user_eu', nome: 'Ana', papel: 'administrador', ativo: true, criado_em: '2026-12-01T12:00:00Z' };
const membro = { ...eu, usuario_id: 'user_outro', nome: 'José', papel: 'franqueado', microrregiao_id: 'norte', regiao_nome: 'Vale Norte', observacao: 'Nota interna' };
const saiu = { ...eu, usuario_id: 'user_saiu', nome: 'Marina', papel: 'financeiro', ativo: false, desativado_em: eu.criado_em };

async function renderizar(membros, locais = regioes) {
  const supabase = {};
  const pagina = carregar('src/app/admin/equipe/page.tsx', { 'next/navigation': {},
    '@/lib/admin/auth': { exigirAdmin: async () => ({ userId: eu.usuario_id, supabase }), eSuperAdmin: async () => true },
    '@/lib/dados/equipe': {
      listarEquipe: async db => { assert.equal(db, supabase); return membros; },
      listarRegioes: async db => { assert.equal(db, supabase); return locais; },
    },
    './documentos': { listarPermissaoDocumentos: async () => ({}) },
    './actions': new Proxy({}, { get: () => async () => assert.fail('A consulta não executa ações') }),
  });
  return renderToStaticMarkup(await pagina.default());
}

test('equipe separa acessos ativos e antigos, preserva as permissões e impede autoedição', async () => {
  const html = await renderizar([eu, membro, saiu]);
  assert.match(html, /Com acesso \(2\)/);
  assert.match(html, /Sem acesso \(1\)/);
  assert.match(html, /Ana \(você\)/);
  assert.doesNotMatch(html, /name="usuario"[^>]*value="user_eu"/);
  assert.match(html, /Reativar acesso/);
  assert.equal((html.match(/name="confirmar"/g) ?? []).length, 1);
  const confirmacao = html.match(/<input[^>]*name="confirmar"[^>]*>/)[0];
  assert.match(confirmacao, /required=""/);
  assert.match(confirmacao, /value="sim"/);
  const permissoes = html.slice(html.indexOf('id="permissoes"'), html.indexOf('id="adicionar"'));
  for (const papel of PAPEIS) {
    assert.ok(permissoes.includes(NOME_PAPEL[papel]));
    assert.ok(permissoes.includes(O_QUE_FAZ[papel]));
  }
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const [, alvo] of html.matchAll(/ (?:for|aria-describedby)="([^"]+)"/g)) assert.ok(ids.includes(alvo));
});

test('a região aparece com o franqueado, o histórico fica recolhido e a falta de regiões bloqueia a gravação', async () => {
  const html = await renderizar([membro]);
  const ficha = html.slice(html.indexOf('id="membro-user_outro"'));
  const resumo = ficha.split('</summary>')[0];
  assert.match(resumo, /José.*Vale Norte.*Franqueado/);
  assert.doesNotMatch(resumo, /Nota interna/);
  assert.match(ficha, /Nota interna/);
  assert.match(ficha, /name="regiao"[^>]*required=""/);
  assert.match(ficha, /value="norte" selected=""/);
  const indisponivel = await renderizar([membro], []);
  assert.match(indisponivel, /Não há regiões disponíveis/);
  assert.match(indisponivel, /<button[^>]*disabled=""[^>]*><span[^>]*>Salvar papel/);
});

test('falha de consulta oferece nova tentativa sem zerar equipe nem abrir atribuição de papel', async () => {
  const falha = await renderizar(null);
  assert.match(falha, /role="alert"/);
  assert.match(falha, /href="\/admin\/equipe"[^>]*>Tentar novamente/);
  assert.doesNotMatch(falha, /Com acesso \(0\)|Nenhum membro ativo|name="q"/);
  const vazio = await renderizar([]);
  assert.match(vazio, /Nenhum membro ativo/);
  assert.match(vazio, /Adicionar à equipe/);
});

test('a busca privada usa ação de formulário sem termo na URL, preservando GET e sugestões da busca pública', async () => {
  const equipe = await renderizar([eu]);
  const busca = equipe.match(/<form[^>]*role="search"[\s\S]*?<\/form>/)[0];
  assert.doesNotMatch(busca, /method="get"|action="\/busca"|combobox/);
  assert.match(busca, /name="q"/);
  assert.match(busca, /minLength="3" required=""/);
  const { CampoBusca } = carregar('src/components/busca/campo-busca.tsx', { 'next/navigation': {} });
  const acao = async () => {};
  const privado = CampoBusca({ buscaPrivada: { acao, pendente: true, minLength: 3 }, sugestoes: true });
  assert.equal(privado.props.action, acao);
  assert.equal(privado.props.method, undefined);
  const enviando = renderToStaticMarkup(privado);
  assert.doesNotMatch(enviando, /combobox/);
  assert.match(enviando, /aria-busy="true"/);
  assert.match(enviando, /<button[^>]*disabled=""/);
  const publico = renderToStaticMarkup(createElement(CampoBusca, {}));
  assert.match(publico, /action="\/busca"/);
  assert.match(publico, /method="get"/);
  assert.doesNotMatch(publico, /minLength|required=""/);
});
