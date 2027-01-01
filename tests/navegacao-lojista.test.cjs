const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const lojaA = { id: '20000000-0000-4000-a000-000000000001', nome: 'Loja A', dono: true };
const lojaB = { id: '20000000-0000-4000-a000-000000000002', nome: 'Loja B', dono: false };
function ambiente({ userId = 'user_teste', data = [], error = null } = {}) {
  const chamadas = [];
  const { atalhoLoja } = carregar('src/lib/dados/navegacao-lojista.ts', { 'next/headers': {},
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
const linkDoRoteador = { default: ({ children, href }) => React.createElement('a', { href, 'data-roteador': true }, children) };
function barra(loja, caminho = '/minha-conta/loja') {
  const { BarraInferior } = carregar('src/components/ui/barra-inferior.tsx', {
    'next/link': linkDoRoteador,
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

test('a barra reserva espaço para Anunciar ativo sem diminuir a letra em telas estreitas', () => {
  const html = barra(null, '/quero-vender');
  assert.match(html, /<ul class="[^"]*@max-sm\/comprador:gap-1/);
  assert.match(html, /<span class="[^"]*bg-selecao[^"]*@max-sm\/comprador:px-0\.5">Anunciar<\/span>/);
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
      '@/lib/dados/conversas': { conversasLigadas: async () => true },
      '@/lib/dados/premiado': { meusNumeros: async () => null },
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

async function contaRenderizada({ vitrine = null, promocional, conversasLigadas = async () => true } = {}) {
  const { default: Pagina } = carregar('src/app/(conta)/minha-conta/page.tsx', {
    'next/link': linkDoRoteador,
    '@clerk/nextjs': { SignOutButton: ({ children }) => children },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({
      perfil: { nome: 'Ana' }, vitrine, promocional, rascunhos: 1, ativos: 2, limite: 3,
    }) },
    '@/lib/dados/navegacao-lojista': { atalhoLoja: async () => null },
    '@/lib/dados/radar': { avisosNaoLidos: async () => 2 },
    '@/lib/dados/conversas': { conversasLigadas },
    '@/lib/dados/premiado': { meusNumeros: async () => null },
  });
  return renderToStaticMarkup(await Pagina());
}

test('Conta na barra e atalhos do perfil abrem mesmo com uma transição de rota pendente', async () => {
  const menu = await contaRenderizada();
  assert.match(menu, /<header[^>]*>.*data-lia-integrada.*<\/header>/s);
  const inferior = barra(null, '/minha-conta/atendimento');
  assert.match(inferior, /href="\/busca" data-roteador/);
  for (const [html, destino] of [
    [inferior, '/minha-conta'], [menu, '/minha-conta/atendimento'], [menu, '/conversas'],
    [menu, '/minha-conta/favoritos'], [menu, '/minha-conta/dados'],
  ]) {
    const link = html.match(new RegExp('<a [^>]*href="' + destino + '"[^>]*>'))?.[0];
    assert.ok(link, destino);
    assert.doesNotMatch(link, /data-roteador/);
  }
});

test('Minha conta prioriza favoritos para o comprador e mantém uma entrada para editar dados, foto e WhatsApp', async () => {
  const html = await contaRenderizada({ promocional: { vence_em: '2026-12-24T02:00:00Z' } });
  assert.match(html, /href="\/minha-conta\/favoritos"/);
  assert.ok(html.indexOf('Favoritos') < html.indexOf('Minhas lojas'));
  assert.equal(html.split('href="/minha-conta/dados"').length, 2);
  assert.match(html, /Foto e WhatsApp/);
  assert.match(html, /Cupom ativo até 23\/12/);
  assert.match(html, /href="\/quero-vender"/);
  assert.match(html, /2 avisos novos/);
});

test('Minha conta separa as conversas da loja do atendimento da equipe e respeita a configuração', async () => {
  const html = await contaRenderizada({ vitrine: { tipo: 'pf' } });
  assert.ok(html.indexOf('Meus anúncios') < html.indexOf('Favoritos'));
  assert.match(html, /1 rascunho/);
  assert.match(html, /href="\/quero-vender\/loja"/);
  assert.match(html, /href="\/minha-conta\/verificacao"/);
  assert.match(html, /href="\/conversas"/);
  assert.match(html, /href="\/minha-conta\/atendimento"/);
  for (const conversasLigadas of [async () => false, async () => { throw Error('sem conexão'); }]) {
    const indisponivel = await contaRenderizada({ conversasLigadas });
    assert.doesNotMatch(indisponivel, /href="\/conversas"/);
    assert.match(indisponivel, /href="\/minha-conta\/atendimento"/);
  }
});
