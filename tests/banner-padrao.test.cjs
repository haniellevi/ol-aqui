const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const { corDominante, tonsDaCor } = carregar('src/lib/cor-logo.ts');
const { promptBanner } = carregar('src/lib/aki/padrao-banner.ts');

function pixels(lista) {
  const out = [];
  for (const [r, g, b, a, vezes] of lista) for (let i = 0; i < vezes; i++) out.push(r, g, b, a);
  return Uint8ClampedArray.from(out);
}

test('cor da logo ignora fundo transparente e branco e prefere a cor viva', () => {
  const logo = pixels([[0, 0, 0, 0, 5000], [255, 255, 255, 255, 3000], [128, 128, 128, 255, 900], [20, 120, 220, 255, 600]]);
  const cor = corDominante(logo);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16));
  assert.ok(b > r + 100 && b > g, `esperava azul, veio ${cor}`);
});

test('logo só cinza devolve cinza; logo vazia devolve null', () => {
  assert.match(corDominante(pixels([[120, 120, 120, 255, 100]])), /^#787878$/);
  assert.equal(corDominante(pixels([[255, 255, 255, 255, 100], [0, 0, 0, 0, 100]])), null);
});

test('tons da cor: escura mais escura, clara mais clara, cor inválida usa a padrão', () => {
  const t = tonsDaCor('#1478dc');
  const lum = (h) => [1, 3, 5].reduce((s, i) => s + parseInt(h.slice(i, i + 2), 16), 0);
  assert.equal(t.principal, '#1478dc');
  assert.ok(lum(t.escura) < lum(t.principal) && lum(t.clara) > lum(t.principal));
  assert.equal(tonsDaCor('').principal, '#4b1248');
});

test('prompt do banner segue o padrão fixo e usa a paleta da loja', () => {
  const p = promptBanner({ loja: 'Café Bom', categoria: 'Cafeteria', descricao: '', cor: '#1478dc', estilo: 'mais alegre' });
  for (const trecho of ['ESTILO FIXO', 'PALETA OBRIGATÓRIA', 'COMPOSIÇÃO', 'MOTIVO', 'PROIBIDO', '#1478dc', 'mais alegre', 'Café Bom']) assert.ok(p.includes(trecho), trecho);
  assert.ok(!promptBanner({ cor: '', estilo: '' }).includes('PREFERÊNCIA EXTRA'));
});

test('as cores de arte acompanham o tema e mantêm o contraste do banner', () => {
  const tema = require('node:fs').readFileSync('src/app/globals.css', 'utf8');
  const cores = require('../src/lib/cores-arte.json');
  const { corSegura, corDoTextoSobre } = carregar('src/components/vitrine/regras.ts');
  for (const [nome, cor] of [['beringela', cores.beringela], ['cartao', cores.branco]]) {
    assert.match(tema, new RegExp(`--color-${nome}:\\s*${cor};`, 'i'));
  }
  assert.equal(corSegura('inválida'), cores.beringela);
  assert.equal(corDoTextoSobre(cores.beringela), cores.branco);
  assert.equal(corDoTextoSobre(cores.branco), cores.beringela);
});

test('a prévia do modelo cresce com o nome e a foto mantém a proporção original', () => {
  const { createElement: h } = require('react');
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { BannerLoja } = carregar('src/components/vitrine/banner-loja.tsx');
  const dados = { nome: 'Casa das Flores de Corrente', modelo: 'liso', logo: null, cor: '' };
  const modelo = render(h(BannerLoja, { ...dados, tipo: 'modelo', url: null }));
  assert.doesNotMatch(modelo.match(/^<div[^>]*>/)[0], /overflow-(hidden|clip)/);
  assert.match(modelo, /Casa das Flores de Corrente/);
  assert.doesNotMatch(modelo, /line-clamp|truncate/);
  const foto = render(h(BannerLoja, { ...dados, tipo: 'foto', url: '/fachada.jpg' }));
  assert.match(foto, /aspect-\[3\/1\]/);
  assert.match(foto, /alt="Capa da loja Casa das Flores de Corrente"/);
});

function editorCapa(podeFoto, tipo = 'modelo', url = null) {
  const { createElement: h } = require('react');
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { FormBanner } = carregar('src/components/vitrine/form-banner.tsx', {
    '@/app/(conta)/minha-conta/loja/vitrine-actions': {},
    '@/lib/fotos': {},
    'next/link': { default: 'a' },
  });
  return render(h(FormBanner, {
    vitrineId: 'teste', nome: 'Loja de exemplo', logo: null, cores: [],
    inicial: { tipo, url, modelo: 'liso', cor: '' }, podeFoto, disponivelFoto: null,
  }));
}

test('o botão de escolher imagem aparece antes do modelo sem exigir crédito ou outro clique', () => {
  const html = editorCapa(true);
  assert.match(html, /type="file"[^>]*accept="image\/\*"/);
  assert.match(html, /Enviar imagem de capa[\s\S]*Escolher imagem[\s\S]*Modelo pronto/);
  assert.match(html, /não usa créditos da Lia/);
  assert.doesNotMatch(html, /Foto da fachada/);
});

test('a capa salva mantém a prévia, a troca de arquivo e a opção de voltar ao modelo', () => {
  const html = editorCapa(true, 'foto', '/capa.webp');
  assert.match(html, /Escolher imagem/);
  assert.match(html, /Minha imagem[\s\S]*Modelo pronto/);
  assert.match(html, /<img[^>]+alt="Capa da loja Loja de exemplo"/);
});

test('plano sem permissão mantém o modelo e informa o bloqueio antes da escolha do arquivo', () => {
  const html = editorCapa(false, 'foto', '/guardada.webp');
  assert.doesNotMatch(html, /type="file"|Escolher imagem|<img[^>]+guardada\.webp/);
  assert.match(html, /Seu plano atual/);
  assert.match(html, /Modelo pronto/);
});
