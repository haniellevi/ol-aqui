const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement: h } = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

test('a confirmação de arquivo mantém o nome completo ao lado ou abaixo da prévia', () => {
  const { CampoArquivo } = carregar('src/components/ui/campo-arquivo.tsx');
  const html = render(h(CampoArquivo, { rotulo: 'Logo', nome: 'mercado-da-cidade.webp', previa: '/logo.webp' }));
  const aviso = html.match(/<p role="status".*?<\/p>/s)?.[0] ?? '';
  assert.match(aviso, /flex-wrap.*<img .*wrap-anywhere.*Escolhido: mercado-da-cidade\.webp/);
  assert.doesNotMatch(aviso, /truncate|line-clamp/);
});

test('no botão de destaque, a moeda fica junto ao valor da cobrança', () => {
  const { EscolherDestaque } = carregar('src/components/destaques/escolher-destaque.tsx', {
    'next/navigation': { useRouter: () => ({}) },
    '@/app/(conta)/destacar/actions': {},
  });
  const html = render(h(EscolherDestaque, {
    opcoes: [{ slug: 'home', nome: 'Destaque', disponivel: true, preco_centavos: 4990, creditos_restantes: 0 }],
    anuncioId: null, pagamentoLigado: true, precisaDocumento: false,
  }));
  assert.match(html, /Pagar R\$\u00a049,90 com Pix/);
});

test('a quebra visual do endereço da loja preserva o link de compartilhamento', () => {
  const { LojaPronta } = carregar('src/components/anunciar/loja-pronta.tsx');
  const { linkLoja, urlAbsoluta } = carregar('src/lib/formato.ts');
  const slug = 'casa-de-moveis-e-decoracao';
  const html = render(h(LojaPronta, { slug }));
  const url = urlAbsoluta(linkLoja(slug));
  const visual = html.match(/<p [^>]*>([^<]*<wbr\/>(?:[^<]|<wbr\/>)*)<\/p>/)?.[1] ?? '';
  assert.equal(visual.replaceAll('<wbr/>', ''), url);
  assert.ok(html.includes(encodeURIComponent(url)));
});

test('o pagamento de plano e de anúncio avulso mantém o valor com centavos junto à moeda', () => {
  const { FluxoCobranca } = carregar('src/components/cobranca/fluxo-cobranca.tsx', {
    '@/app/(conta)/pagar/actions': {},
    '@/components/destaques/escolher-destaque': {},
  });
  const html = render(h(FluxoCobranca, { valorCentavos: 40698, precisaDocumento: false }));
  assert.match(html, /Pagar R\$\u00a0406,98 com Pix/);
});
