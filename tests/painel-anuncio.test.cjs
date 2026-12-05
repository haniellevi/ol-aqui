// Início, parte 1d: o anúncio abre ao lado da lista (só no computador).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const anuncio = require('./fixtures/anuncio.cjs');
const { linkAnuncio } = carregar('src/lib/formato.ts');
const { montarResumo } = carregar('src/lib/resumo-anuncio.ts');

const acoes = ({ anuncioPublico, completarCards = async (cards) => cards, conversasLigadas = async () => true, userId = null }) =>
  carregar('src/app/(publico)/actions.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/dados/anuncios': { anuncioPublico },
    '@/lib/dados/cards-extra': { completarCards },
    '@/lib/dados/conversas': { conversasLigadas },
  });

// Peças de cliente: carregadas uma vez só, para a grade, a escolha e o painel dividirem o mesmo contexto.
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const navegacao = { useRouter: () => ({ push() {}, refresh() {} }) };
const fronteiras = {
  'next/navigation': navegacao,
  './actions': { registrarEvento: async () => true, alternarFavorito: async () => ({ ok: true }) },
  '@/app/(anuncio-publico)/anuncio/[idslug]/actions': { registrarEvento: async () => true },
  '@/app/(conta)/conversas/actions': { abrirConversaAnuncio: async () => ({ ok: false }) },
  '@/lib/metricas/acoes': { registrarAparicoes: async () => undefined },
};
const escolhaMod = carregar('src/components/anuncio/escolha-anuncio.tsx', fronteiras);
const { EscolhaAnuncio, CardEscolhivel, ehCliqueDeEscolha, LARGURA_PAINEL } = escolhaMod;
const { GradeAnuncios } = carregar('src/components/anuncio/grade-anuncios.tsx', { ...fronteiras, '@/components/anuncio/escolha-anuncio': escolhaMod });
const { PainelAnuncio } = carregar('src/components/anuncio/painel-anuncio.tsx', { ...fronteiras, '@/components/anuncio/escolha-anuncio': escolhaMod });
const { Galeria } = carregar('src/app/(anuncio-publico)/anuncio/[idslug]/galeria.tsx');
const card = (id, titulo) => ({ id, slug: null, titulo, preco_centavos: 85000, cidade: 'Corrente', capa: null, criado_em: '2026-11-01T12:00:00Z', destaque: false, vitrine_nome: 'Vendedor Fictício', vitrine_selo: false, vitrine_tipo: 'pf' });
const CARDS = [card('50000000-0000-4000-a000-000000000011', 'Mesa de teste'), card('50000000-0000-4000-a000-000000000012', 'Cadeira de teste')];

/** Desenha o painel numa fase dada, sem passar pelo clique (o estado mora no navegador). */
function painelEm(escolha) {
  const { PainelAnuncio: Painel } = carregar('src/components/anuncio/painel-anuncio.tsx', {
    ...fronteiras,
    '@/components/anuncio/escolha-anuncio': { useEscolha: () => ({ escolha, fechar() {}, tentarDeNovo() {}, escolher() {}, painel: { current: null } }) },
  });
  // O React põe a pré-carga da primeira foto (<link rel="preload">) antes do painel: fica de fora.
  return render(React.createElement(Painel, { className: 'lg:col-start-3' })).replace(/^(?:<link[^>]*>)+/, '');
}
const HREF_CARD = linkAnuncio(anuncio.id, anuncio.titulo, null) + '?voltar=%2F%3Fate%3D100';
const pronto = (extra = {}, resposta = {}) => ({
  id: anuncio.id, href: HREF_CARD, pedido: 1, fase: 'pronto',
  resposta: { ok: true, resumo: montarResumo({ ...anuncio, status: 'ativo', ...extra }), logado: false, conversas: false, ...resposta },
});

test('só o clique simples no link do anúncio escolhe o card', () => {
  const simples = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  assert.equal(LARGURA_PAINEL, '(min-width: 1024px)');
  assert.equal(ehCliqueDeEscolha(simples, '/anuncio/mesa-1'), true);
  assert.equal(ehCliqueDeEscolha(simples, '/anuncio/mesa-1?voltar=%2F'), true);
  for (const href of ['/entrar?redirect_url=%2F', '/loja/x', '', null, undefined, 'https://outro.local/anuncio/x']) {
    assert.equal(ehCliqueDeEscolha(simples, href), false, String(href));
  }
  for (const tecla of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
    assert.equal(ehCliqueDeEscolha({ ...simples, [tecla]: true }, '/anuncio/mesa-1'), false, tecla);
  }
  assert.equal(ehCliqueDeEscolha({ ...simples, button: 1 }, '/anuncio/mesa-1'), false);
});

test('Esc só é barrado por lista, menu ou janela que está na tela; a lista escondida da busca não conta', () => {
  const { haCamadaAberta } = escolhaMod;
  const pagina = (...itens) => ({
    seletor: null,
    querySelectorAll(seletor) { this.seletor = seletor; return itens; },
  });
  const escondida = { getClientRects: () => [] }; // <ul role="listbox" hidden> das sugestões
  const naTela = { getClientRects: () => [{}] };
  const inicio = pagina(escondida);
  assert.equal(haCamadaAberta(inicio), false);
  for (const pedaco of ['dialog[open]', '[role="dialog"]', '[role="menu"]', '[role="listbox"]']) assert.ok(inicio.seletor.includes(pedaco), pedaco);
  assert.equal(haCamadaAberta(pagina()), false);
  assert.equal(haCamadaAberta(pagina(escondida, naTela)), true);
});

test('grade escolhível põe uma casca por card e mantém um link por card; sem a opção nada muda', () => {
  const comOpcao = render(React.createElement(GradeAnuncios, { anuncios: CARDS, escolhivel: true }));
  const semOpcao = render(React.createElement(GradeAnuncios, { anuncios: CARDS }));
  assert.equal((comOpcao.match(/data-escolhivel/g) ?? []).length, 2);
  assert.equal((comOpcao.match(/<a\b[^>]*href="\/anuncio\//g) ?? []).length, 2);
  assert.doesNotMatch(comOpcao, /aria-current|ring-beringela/); // nada escolhido no HTML inicial
  assert.doesNotMatch(semOpcao, /data-escolhivel/);
  // A casca só acrescenta o atributo e o canto arredondado: o card de dentro é o mesmo.
  assert.equal(comOpcao.replaceAll(' data-escolhivel="true"', '').replaceAll('flex w-full scroll-mt-24 scroll-mb-4 flex-col rounded-card [', 'flex w-full flex-col ['), semOpcao);
});

test('casca do card fora de EscolhaAnuncio não muda o card', () => {
  const html = render(React.createElement(CardEscolhivel, { id: 'x' }, React.createElement('article', null, 'Card')));
  assert.match(html, /^<div data-escolhivel="true" class="[^"]*">\s*<article>Card<\/article><\/div>$/);
  assert.doesNotMatch(html, /ring-beringela/);
});

test('painel fechado não desenha nada, dentro ou fora de EscolhaAnuncio', () => {
  assert.equal(render(React.createElement(PainelAnuncio)), '');
  const html = render(React.createElement(EscolhaAnuncio, { carregar: async () => ({ ok: false, motivo: 'erro' }), chave: 'a', className: 'grid' }, React.createElement(PainelAnuncio)));
  assert.match(html, /^<main class="[^"]*">/);
  const classes = html.match(/^<main class="([^"]*)"/)[1].split(' ');
  assert.ok(classes.includes('group/escolha') && classes.includes('grid'), classes.join(' '));
  assert.doesNotMatch(html, /data-painel|<aside/);
});

test('painel com o anúncio: peças da página, um WhatsApp só, sem coração e sem laranja', () => {
  const html = painelEm(pronto());
  assert.match(html, /^<aside[^>]*aria-label="Anúncio escolhido"/);
  const classes = html.match(/^<aside[^>]*class="([^"]*)"/)[1].split(' ');
  for (const c of ['hidden', 'lg:flex', 'lg:sticky', 'lg:top-20', 'lg:overflow-y-auto', 'lg:col-start-3']) assert.ok(classes.includes(c), c);
  assert.match(html, /^<aside[^>]*aria-busy="false"/);
  assert.match(html, /<button[^>]*aria-label="Fechar anúncio"[^>]*class="[^"]*size-toque/);
  assert.match(html, /<h2[^>]*>Bicicleta de passeio, anúncio de teste<\/h2>/);
  assert.equal((html.match(/<h1/g) ?? []).length, 0);
  for (const texto of ['R$ 850', 'Aceita troca', 'Centro, Corrente', 'Chamar no WhatsApp', 'Nunca pague nada antes de ver o produto', 'Ver descrição completa']) assert.ok(html.includes(texto), texto);
  assert.equal((html.match(/href="https:\/\/wa\.me\//g) ?? []).length, 1);
  assert.doesNotMatch(html, /favorit|Compartilhar|Copiar link|Denunciar/i);
  assert.doesNotMatch(html, /bg-laranja(?!-)|md:aspect-square|Carregando/);
  assert.doesNotMatch(html, /Vendedor Fictício/); // pessoa física: só o primeiro nome
  // "Ver anúncio completo" leva o endereço do card (com a volta para a lista) e é secundário.
  const completo = html.match(/<a[^>]*href="([^"]*)"[^>]*>(?:<span[^>]*>)?Ver anúncio completo/);
  assert.equal(completo[1].replaceAll('&amp;', '&'), HREF_CARD);
  assert.match(completo[0], /border-beringela/);
});

test('painel: dono não vê contato; conversas ligadas mostram "Conversar"; sem telefone avisa', () => {
  const dono = painelEm(pronto({ e_dono: true }));
  assert.doesNotMatch(dono, /wa\.me|Chamar no WhatsApp|Conversar/);
  assert.match(dono, /href="\/minha-conta\/anuncios"[^>]*>(?:<span[^>]*>)?Este anúncio é seu: ver Meus anúncios/);
  const conversas = painelEm(pronto({}, { conversas: true }));
  assert.match(conversas, /Conversar/);
  // Quem entra pelo painel volta ao anúncio com a volta para a lista (o endereço do card).
  assert.ok(conversas.includes(`href="/entrar?redirect_url=${encodeURIComponent(HREF_CARD)}"`));
  const semTelefone = painelEm(pronto({ whatsapp: null }));
  assert.doesNotMatch(semTelefone, /wa\.me/);
  assert.match(semTelefone, /Contato por WhatsApp indisponível/);
});

test('painel buscando mostra esqueleto, nunca "Carregando" solto, e o Fechar já existe', () => {
  const html = painelEm({ id: anuncio.id, href: HREF_CARD, pedido: 1, fase: 'buscando' });
  assert.match(html, /^<aside[^>]*aria-busy="true"/);
  assert.ok((html.match(/data-slot="skeleton"/g) ?? []).length >= 4);
  assert.match(html, /aria-label="Fechar anúncio"/);
  assert.doesNotMatch(html, /Carregando|wa\.me/);
});

test('painel com erro oferece tentar de novo e a página inteira; fora do ar só avisa e fecha', () => {
  const erro = painelEm({ id: anuncio.id, href: HREF_CARD, pedido: 1, fase: 'erro' });
  assert.match(erro, /role="alert"[^>]*>Não foi possível abrir este anúncio\./);
  assert.match(erro, /<button[^>]*>(?:<span[^>]*>)?Tentar de novo/);
  assert.match(erro, /<a[^>]*href="[^"]*\/anuncio\/[^"]*"[^>]*>(?:<span[^>]*>)?Ver anúncio completo/);
  const fora = painelEm({ id: anuncio.id, href: HREF_CARD, pedido: 1, fase: 'fora_do_ar' });
  assert.match(fora, /Este anúncio saiu do ar\./);
  assert.doesNotMatch(fora, /Ver anúncio completo|Tentar de novo|wa\.me/);
  for (const html of [erro, fora]) assert.doesNotMatch(html, /bg-laranja(?!-)/);
});

test('galeria em 4:3 não fica quadrada do tablet para cima; o padrão continua quadrado', () => {
  const fotos = ['/a.jpg', '/b.jpg'];
  const painel = render(React.createElement(Galeria, { fotos, titulo: 'Mesa', proporcao: '4:3' }));
  const pagina = render(React.createElement(Galeria, { fotos, titulo: 'Mesa' }));
  assert.doesNotMatch(painel, /md:aspect-square/);
  assert.match(painel, /aspect-\[4\/3\]/);
  assert.match(pagina, /md:aspect-square/);
});

test('resumo de anúncio ativo traz o link do WhatsApp pronto e nunca o número solto', () => {
  const r = montarResumo({ ...anuncio, status: 'ativo', e_dono: false }, { preco_antes_centavos: 99000, uf: 'PI' });
  const url = new URL(r.whatsappHref);
  assert.equal(url.hostname, 'wa.me');
  assert.ok(url.searchParams.get('text').includes('https://mercadodaregiao.com.br' + r.caminho));
  assert.equal(r.caminho, linkAnuncio(anuncio.id, anuncio.titulo, null));
  assert.ok(!Object.hasOwn(r, 'whatsapp'));
  assert.doesNotMatch(JSON.stringify({ ...r, whatsappHref: null }), /5589999990000/);
  assert.equal(r.visto.id, anuncio.id);
  assert.equal(r.visto.capa, anuncio.fotos[0]);
  assert.equal(r.visto.preco_antes_centavos, 99000);
  assert.equal(r.visto.uf, 'PI');
  assert.equal(r.descricao, anuncio.descricao.trim());
  assert.equal(r.vendedor.vitrine_id, anuncio.vitrine_id);
});

test('resumo não entrega WhatsApp ao dono nem com telefone inválido', () => {
  const dono = montarResumo({ ...anuncio, status: 'ativo', e_dono: true });
  assert.equal(dono.whatsappHref, null);
  assert.equal(dono.e_dono, true);
  for (const whatsapp of [null, '', 'abc', '551', 'https://outro.local']) {
    assert.equal(montarResumo({ ...anuncio, status: 'ativo', e_dono: false, whatsapp }).whatsappHref, null, String(whatsapp));
  }
});

test('só anúncio ativo vira resumo', () => {
  assert.equal(montarResumo(null), null);
  for (const status of ['vendido', 'pausado', 'expirado', 'rascunho', 'em_analise', 'congelado']) {
    assert.equal(montarResumo({ ...anuncio, status }), null, status);
  }
});

test('pessoa física aparece em "Vistos há pouco" só com o primeiro nome', () => {
  const r = montarResumo({ ...anuncio, status: 'ativo', vitrine_tipo: 'pf', vitrine_nome: 'Vendedor Fictício' });
  assert.equal(r.visto.vitrine_nome, 'Vendedor');
  assert.equal(r.visto.preco_antes_centavos, null);
  assert.equal(r.visto.uf, null);
});

test('ação: id inválido e anúncio fora do ar respondem fora_do_ar; falha de leitura responde erro', async () => {
  const naoChama = async () => { throw Error('não deve ler o banco'); };
  assert.deepEqual(await acoes({ anuncioPublico: naoChama }).resumoDoAnuncio('nao-e-uuid'), { ok: false, motivo: 'fora_do_ar' });
  assert.deepEqual(await acoes({ anuncioPublico: naoChama }).resumoDoAnuncio(undefined), { ok: false, motivo: 'fora_do_ar' });
  assert.deepEqual(await acoes({ anuncioPublico: async () => null }).resumoDoAnuncio(anuncio.id), { ok: false, motivo: 'fora_do_ar' });
  assert.deepEqual(await acoes({ anuncioPublico: async () => ({ ...anuncio, status: 'vendido' }) }).resumoDoAnuncio(anuncio.id), { ok: false, motivo: 'fora_do_ar' });
  assert.deepEqual(await acoes({ anuncioPublico: async () => { throw new Error('x'); } }).resumoDoAnuncio(anuncio.id), { ok: false, motivo: 'erro' });
});

test('ação: anúncio ativo responde o resumo mesmo se os dados extras e as conversas falharem', async () => {
  const falha = async () => { throw new Error('x'); };
  const r = await acoes({ anuncioPublico: async () => ({ ...anuncio, status: 'ativo' }), completarCards: falha, conversasLigadas: falha }).resumoDoAnuncio(anuncio.id);
  assert.equal(r.ok, true);
  assert.equal(r.conversas, false);
  assert.equal(r.logado, false);
  assert.equal(r.resumo.id, anuncio.id);
  assert.doesNotMatch(JSON.stringify({ ...r, resumo: { ...r.resumo, whatsappHref: null } }), /5589999990000/);
});

test('ação: com sessão e dados extras, a resposta diz que está logado e leva preço de antes e UF', async () => {
  const r = await acoes({
    anuncioPublico: async () => ({ ...anuncio, status: 'ativo' }),
    completarCards: async (cards) => cards.map((c) => ({ ...c, preco_antes_centavos: 90000, uf: 'PI' })),
    userId: 'usuario-1',
  }).resumoDoAnuncio(anuncio.id);
  assert.equal(r.logado, true);
  assert.equal(r.conversas, true);
  assert.equal(r.resumo.visto.uf, 'PI');
  assert.equal(r.resumo.visto.preco_antes_centavos, 90000);
});
