const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement: h } = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = '50000000-0000-4000-a000-000000000007';
const titulo = 'Guarda-roupa de casal com seis portas e espelho';
const anuncio = { id, titulo, fotos: ['/1.jpg', '/2.jpg', '/3.jpg'], status: 'rascunho', cidade: 'Corrente',
  preco_centavos: 14598450, atualizado_em: '2026-12-21T15:41:00Z', vitrine_id: id };
const conta = { perfil: { id: 'user_teste' }, vitrine: { id, nome: 'Móveis do Centro', tipo: 'pf' }, podePublicar: true };
const mocks = {
  'next/navigation': { useRouter: () => ({}), redirect: (destino) => { throw Error('redirect:' + destino); } },
  '@/app/(conta)/anunciar/actions': {}, '@/app/(conta)/pagar/actions': {},
  '@/app/(conta)/minha-conta/anuncios/actions': {}, '@/app/(conta)/_loja/actions': {},
  '@/lib/dados/fotos': {}, '@/lib/dados/config': { lerConfigNumero: async () => 1 },
  '@/lib/dados/conta': { contaDaLoja: async () => conta },
  '@/lib/dados/loja-ativa': { lojasQueCuido: async () => [], lojaEscolhida: async () => null },
  '@/lib/dados/anuncios': { anunciosDaLoja: async () => [anuncio], anuncioDaLoja: async () => anuncio, anuncioPublico: async () => null },
  '@/lib/dados/categorias': {}, '@/lib/dados/destaques': { resultadosDestaques: async () => [] },
  '@/lib/dados/cobranca': { avulsoParaMim: async () => ({ preco: 1990, dias: 30 }) },
  '@/lib/asaas': { pagamentoDisponivel: async () => true },
  '@/lib/cobranca-destaque': { precisaDocumento: async () => false },
  '@/lib/dados/cards-extra': { completarCards: async () => [{ uf: 'PI' }] },
  '../_carregar': { carregarPasso: async () => ({ anuncio, conta, editar: false }) },
};
async function pagina(passo = '', extras = {}, busca = {}) {
  const { default: Page } = carregar('src/app/(conta)/anunciar/' + passo + 'page.tsx', { '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, ...mocks, ...extras, 'next/cache': {} }, { opcionais: ['@/app/(conta)/pagar/actions', '@/app/(conta)/_loja/actions', '@/lib/dados/conta', '@/lib/dados/loja-ativa', '@/lib/dados/anuncios', '@/lib/dados/categorias', '@/lib/dados/destaques', '@/lib/dados/cobranca', '@/lib/asaas', '@/lib/cobranca-destaque', '@/lib/dados/cards-extra', '@/app/(conta)/minha-conta/anuncios/actions', '../_carregar', '@/lib/dados/fotos', '@supabase/supabase-js', '@clerk/nextjs/server', 'next/cache', '@/lib/dados/config'] });
  return render(await Page({ searchParams: Promise.resolve({ id, ...busca }) }));
}

test('fotos ampliadas reservam uma linha para cada cartão e para cada origem da foto', async () => {
  const html = await pagina('fotos/');
  assert.match(html, /<main[^>]*@container\/anunciar/);
  assert.match(html, /<div class="[^"]*@max-3xs\/anunciar:flex-col[^"]*"><button[^>]*>.*Tirar foto/);
  assert.match(html, /<ol class="[^"]*@max-3xs\/anunciar:grid-cols-1[^"]*" aria-label="Fotos do anúncio"/);
  assert.equal(html.match(/> Remover<\/button>/g).length, 3);
  assert.match(html, /<dialog[^>]*@max-3xs\/comprador:p-2/);
  assert.match(html, /<div class="fixed [^"]*@max-3xs\/anunciar:static/);
});

test('com um só rascunho, /anunciar abre direto no passo onde a pessoa parou', async () => {
  await assert.rejects(pagina(), new RegExp(`redirect:/anunciar/categoria\\?rascunho=${id}$`));
});

test('quem volta do passo ou pede anúncio novo vê a lista, com o botão de começar outro', async () => {
  const html = await pagina('', {}, { lista: '1' });
  assert.match(html, /Seus rascunhos/);
  assert.match(html, /Novo anúncio/);
});

test('o exemplo de busca e os nomes das categorias continuam legíveis durante a escolha', () => {
  const { EscolhaCategoria } = carregar('src/components/anunciar/escolha-categoria.tsx', mocks, { opcionais: ['@/app/(conta)/pagar/actions', '@/app/(conta)/minha-conta/anuncios/actions', '@/app/(conta)/_loja/actions', '@/lib/dados/fotos', '@/lib/dados/config', '@/lib/dados/conta', '@/lib/dados/loja-ativa', '@/lib/dados/anuncios', '@/lib/dados/categorias', '@/lib/dados/destaques', '@/lib/dados/cobranca', '@/lib/asaas', '@/lib/cobranca-destaque', '@/lib/dados/cards-extra', '../_carregar'] });
  const html = render(h(EscolhaCategoria, { id, formId: 'categoria', arvore: [
    { id, nome: 'Materiais de construção', slug: 'materiais', filhas: [] },
  ], selecionadaId: id }));
  assert.match(html, /aria-describedby="ajuda-busca-categoria"/);
  assert.match(html, /id="ajuda-busca-categoria"[^>]*><span[^>]*@max-3xs\/anunciar:block[^>]*>Ex\.: moto/);
  assert.match(html, /<label class="[^"]*@max-3xs\/anunciar:flex-wrap/);
  assert.match(html, /name="escolha-categoria"/);
});

test('rascunhos e conferência deixam a foto, a descrição e a ação Alterar em linhas próprias', async () => {
  const outro = { ...anuncio, id: '50000000-0000-4000-a000-000000000008', titulo: 'Outro rascunho' };
  const lista = await pagina('', { '@/lib/dados/anuncios': { ...mocks['@/lib/dados/anuncios'], anunciosDaLoja: async () => [anuncio, outro] } });
  assert.match(lista, /@max-3xs\/anunciar:basis-full/);
  assert.match(lista, /@max-3xs\/anunciar:line-clamp-none/);
  const revisao = await pagina('revisar/');
  assert.match(revisao, /aria-labelledby="titulo-previa" class="[^"]*@max-3xs\/anunciar:-mx-2/);
  assert.match(revisao, /<article\b[^>]*>.*R\$ 145\.984,50.*<\/article>/);
  assert.match(revisao, /<article[^>]*><div class="[^"]*@max-3xs\/anunciar:flex-col/);
  assert.match(revisao, /<h3 class="[^"]*@max-3xs\/anunciar:line-clamp-none/);
  assert.equal(revisao.match(/<li class="[^"]*@max-3xs\/anunciar:grid-cols-1/g).length, 5);
  assert.equal(revisao.match(/aria-label="Alterar /g).length, 5);
});

test('avulso mostra o valor grande do produto e mantém a moeda do pagamento junto aos centavos', async () => {
  const html = await pagina('avulso/');
  assert.match(html, /<section aria-label="Anúncio" class="[^"]*@max-3xs\/conta:flex-col/);
  assert.match(html, /R\$ 145\.984,50/);
  assert.match(html, /Pagar R\$\u00a019,90 com Pix/);
});

test('conversa permite levar o valor da proposta inteiro para a próxima linha', () => {
  const { CartaoMensagem } = carregar('src/components/conversas/cartao-mensagem.tsx');
  const html = render(h(CartaoMensagem, { meuLado: 'cliente', m: { tipo: 'proposta', lado: 'loja',
    proposta_preco_centavos: 110000, criado_em: anuncio.atualizado_em } }));
  assert.match(html, /<strong class="[^"]*inline-block[^"]*max-w-full[^"]*">R\$ 1\.100<\/strong>/);
});

test('as duas pontas da conversa podem usar toda a largura para palavras compridas', () => {
  const { CartaoMensagem } = carregar('src/components/conversas/cartao-mensagem.tsx');
  for (const lado of ['loja', 'cliente']) {
    const m = { tipo: 'texto', lado, texto: 'Confirmar a disponibilidade.', criado_em: anuncio.atualizado_em };
    const html = render(h(CartaoMensagem, { meuLado: 'cliente', m }));
    assert.match(html, /<div class="[^"]*@max-3xs\/conta:max-w-full[^"]*@max-3xs\/conta:px-2/);
    assert.match(html, /Confirmar a disponibilidade\./);
  }
});

test('destacar loja reserva espaço para o nome e põe o indicador acima do aviso de pagamento', async () => {
  const nome = 'Móveis e Eletrodomésticos da Região';
  const pedido = { id, tipo: 'loja', status: 'aguardando_pagamento', tem_cobranca: true, preco_centavos: 9990 };
  const { default: Page } = carregar('src/app/(conta)/destacar/loja/page.tsx', {
    ...mocks,
    '@/app/(conta)/destacar/actions': {},
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ vitrine: { id, nome, tipo: 'loja' } }) },
    '@/lib/dados/destaques': { resultadosDestaques: async () => [], opcoesDestaque: async () => [], meuPedidoDestaque: async () => pedido },
  }, { opcionais: ['@/app/(conta)/anunciar/actions', '@/app/(conta)/pagar/actions', '@/app/(conta)/minha-conta/anuncios/actions', '@/app/(conta)/_loja/actions', '@/lib/dados/fotos', '@/lib/dados/config', '@/lib/dados/loja-ativa', '@/lib/dados/anuncios', '@/lib/dados/categorias', '@/lib/dados/cobranca', '@/lib/dados/cards-extra', '../_carregar'] });
  const html = render(await Page({ searchParams: Promise.resolve({ d: id }) }));
  assert.match(html, /<div class="[^"]*@max-3xs\/conta:items-start[^"]*@max-3xs\/conta:px-1[^"]*">.*Móveis e Eletrodomésticos da Região/);
  assert.match(html, /role="status"[^>]*@max-3xs\/conta:flex-col[^>]*>.*Aguardando pagamento de R\$\u00a099,90/);
});

test('a dica da descrição permanece inteira e associada ao campo mesmo depois de preencher', () => {
  const { FormDetalhes } = carregar('src/components/anunciar/form-detalhes.tsx', mocks, { opcionais: ['@/app/(conta)/pagar/actions', '@/app/(conta)/minha-conta/anuncios/actions', '@/app/(conta)/_loja/actions', '@/lib/dados/fotos', '@/lib/dados/config', '@/lib/dados/conta', '@/lib/dados/loja-ativa', '@/lib/dados/anuncios', '@/lib/dados/categorias', '@/lib/dados/destaques', '@/lib/dados/cobranca', '@/lib/asaas', '@/lib/cobranca-destaque', '@/lib/dados/cards-extra', '../_carregar'] });
  const html = render(h(FormDetalhes, { id, categoriaId: id, editar: false, formId: 'detalhes',
    tituloInicial: titulo, descricaoInicial: 'Em bom estado', campos: [], atributos: {} }));
  const dica = html.match(/<textarea[^>]*aria-describedby="([^"]+)"/)?.[1];
  assert.ok(dica && html.includes('id="' + dica + '"'));
  assert.match(html, /<\/textarea>.*Conte o estado, o tempo de uso, se tem nota ou garantia\./);
});
