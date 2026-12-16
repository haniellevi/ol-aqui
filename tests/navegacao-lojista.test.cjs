const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const lojaA = { id: '20000000-0000-4000-a000-000000000001', nome: 'Loja A', dono: true };
const lojaB = { id: '20000000-0000-4000-a000-000000000002', nome: 'Loja B', dono: false };
function ambiente({ userId = 'user_teste', data = [], error = null } = {}) {
  const chamadas = [];
  const { atalhoLoja } = carregar('src/lib/dados/navegacao-lojista.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: async nome => {
      chamadas.push(nome);
      return { data, error };
    } }) },
  });
  return { atalhoLoja, chamadas };
}
test('navegação: visitante e vendedor individual conservam entrada Anunciar', async () => {
  const visitante = ambiente({ userId: null });
  assert.equal(await visitante.atalhoLoja(), null);
  assert.deepEqual(visitante.chamadas, []);
  assert.equal(await ambiente().atalhoLoja(), null);
});
test('navegação: uma loja encaminha à gestão selecionando a loja, inclusive gerente com vitrine PF', async () => {
  for (const dono of [true, false]) {
    assert.deepEqual(await ambiente({ data: [{ ...lojaA, dono }] }).atalhoLoja(), {
      href: '/minha-conta/loja', rotulo: 'Minha loja', id: lojaA.id,
    });
  }
});
test('navegação: várias lojas encaminham ao seletor de lojas', async () => {
  assert.deepEqual(await ambiente({ data: [lojaA, lojaB] }).atalhoLoja(), {
    href: '/minha-conta/lojas', rotulo: 'Minhas lojas', id: null,
  });
});
test('navegação: falha da consulta e registro inválido usam navegação padrão', async () => {
  assert.equal(await ambiente({ error: { message: 'indisponível' } }).atalhoLoja(), null);
  assert.equal(await ambiente({ data: [{ id: 'invalido' }] }).atalhoLoja(), null);
});

const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
function barra(loja, caminho = '/minha-conta/loja') {
  const { BarraInferior } = carregar('src/components/ui/barra-inferior.tsx', {
    'next/navigation': { usePathname: () => caminho },
    '@/app/(conta)/_loja/actions': { escolherLoja: () => {} },
  });
  return renderToStaticMarkup(React.createElement(BarraInferior, { loja }));
}
test('barra móvel: loja única seleciona a gestão certa e marca apenas um destino atual', () => {
  const html = barra({ id: lojaA.id, href: '/minha-conta/loja', rotulo: 'Minha loja' });
  assert.match(html, /<form/);
  assert.match(html, new RegExp(`name="loja" value="${lojaA.id}"`));
  assert.match(html, /name="voltar" value="\/minha-conta\/loja"/);
  assert.match(html, /Minha loja/);
  assert.equal((html.match(/aria-current="page"/g) ?? []).length, 1);
});
test('barra móvel: várias lojas abrem lista e visitante tem Anunciar', () => {
  const varias = barra({ id: null, href: '/minha-conta/lojas', rotulo: 'Minhas lojas' }, '/');
  assert.match(varias, /href="\/minha-conta\/lojas"/);
  assert.match(varias, /Minhas lojas/);
  assert.match(barra(null, '/'), /href="\/anunciar"/);
});

test('Minha conta mantém Sair na coluna de Perfil e suporte em todos os tipos de conta', async () => {
  function localizar(elemento, predicado) {
    if (!elemento || typeof elemento !== 'object') return null;
    if (predicado(elemento)) return elemento;
    for (const filho of React.Children.toArray(elemento.props?.children)) {
      const achado = localizar(filho, predicado);
      if (achado) return achado;
    }
    return null;
  }
  const Sair = ({ children }) => children;
  for (const [vitrine, gerente] of [[null, false], [null, true], [{ tipo: 'pf', nome: 'Pessoa física' }, false], [{ tipo: 'loja', nome: 'Loja' }, false]]) {
    const { default: Pagina } = carregar('src/app/(conta)/minha-conta/page.tsx', {
      '@clerk/nextjs': { SignOutButton: Sair },
      '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ perfil: { nome: 'Conta de teste' }, vitrine, rascunhos: 0 }) },
      '@/lib/dados/navegacao-lojista': { atalhoLoja: async () => gerente ? lojaA : null },
      '@/lib/dados/radar': { avisosNaoLidos: async () => 0 },
      '@/components/conta/resumo-plano': { resumoPlano: () => null },
    });
    const pagina = await Pagina();
    const grade = localizar(pagina, el => el.props?.className?.includes('md:grid-cols-3'));
    const vendas = localizar(grade, el => el.props?.titulo === 'Lojas e vendas');
    assert.equal(vendas.props.itens.some(i => i.href === '/minha-conta/anuncios'), !!vitrine || gerente);
    if (gerente) assert.ok(vendas.props.itens.some(i => i.href === '/quero-vender'));
    const coluna = React.Children.toArray(grade.props.children).find(el => el.type === 'div' && localizar(el, filho => filho.props?.titulo === 'Perfil e suporte'));
    assert.ok(coluna, 'Perfil e suporte deve ter uma coluna própria');
    const sair = localizar(coluna, el => el.type === Sair);
    assert.ok(sair, 'Sair deve pertencer à coluna de perfil');
    assert.equal(sair.props.redirectUrl, '/');
    assert.ok(React.Children.toArray(coluna.props.children).findIndex(el => localizar(el, filho => filho.type === Sair)) > 0);
  }
});
