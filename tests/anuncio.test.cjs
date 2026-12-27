const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const anuncio = require('./fixtures/anuncio.cjs');
const caminho = 'src/app/(anuncio-publico)/anuncio/[idslug]/';
const navegacao = { useRouter: () => ({ push() {} }), unstable_rethrow() {}, redirect: url => { throw Error(`redirect:${url}`); }, notFound: () => { throw Error('404'); } };
const mocks = { 'next/navigation': navegacao, './actions': { registrarEvento: async () => true, alternarFavorito: async () => ({ ok: true }), denunciarAnuncio: async () => null } };
const { ConteudoAnuncio } = carregar(caminho + 'conteudo-anuncio.tsx', { 'next/cache': {}, '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, ...mocks, 'next/headers': {} });
const { idDoLinkAnuncio, linkAnuncio } = carregar('src/lib/formato.ts');
const conteudo = (extra = {}) => render(React.createElement(ConteudoAnuncio, { a: { ...anuncio, ...extra }, favorito: false, logado: false, parecidos: [] }));

test('anúncio apresenta preço, detalhes, vendedor, descrição e contato com URL canônica', () => {
  const html = conteudo();
  for (const texto of ['R$ 850', 'Aceita troca', 'Marchas', '18', 'Vendedor', 'Compartilhar', 'Copiar link', 'Ver descrição completa']) assert.ok(html.includes(texto), texto);
  const href = html.match(/href="(https:\/\/wa.me\/[^\"]+)"/)[1].replaceAll('&amp;', '&');
  const url = new URL(href);
  assert.equal(url.pathname, '/5589999990000');
  assert.ok(url.searchParams.get('text').includes(anuncio.titulo));
  assert.ok(url.searchParams.get('text').includes('https://mercadodaregiao.com.br' + linkAnuncio(anuncio.id, anuncio.titulo, null)));
  assert.match(html, /target="_blank" rel="noopener noreferrer"/);
  assert.match(html, /Entre para salvar nos favoritos/);
  assert.doesNotMatch(html, /Vendedor Fictício/); // Pessoa física: somente primeiro nome.
});
for (const whatsapp of [null, '', 'abc', '551', 'https://outro.local']) {
  test(`contato ausente ou inválido não gera link externo: ${whatsapp}`, () => {
    const html = conteudo({ whatsapp });
    assert.doesNotMatch(html, /https:\/\/wa.me\//);
    assert.match(html, /Contato por WhatsApp indisponível/);
    assert.match(html, /Ver anúncios/);
  });
}
test('vendido e prévia do dono não oferecem contato para uma venda indisponível', () => {
  const vendido = conteudo({ status: 'vendido' });
  assert.match(vendido, /Este anúncio já foi vendido/); assert.doesNotMatch(vendido, /https:\/\/wa.me\/|Aceita troca/);
  const dono = conteudo({ status: 'rascunho', e_dono: true });
  assert.match(dono, /Prévia: só você vê/); assert.match(dono, /Este anúncio é seu/);
  assert.equal((dono.match(/href="\/minha-conta\/anuncios"/g) || []).length, 1);
  assert.doesNotMatch(dono, /https:\/\/wa.me\/|Copiar link|application\/ld\+json/);
});
test('ações do comprador ficam acessíveis sem repetir o contato ou expor o nome completo', () => {
  const html = render(React.createElement(ConteudoAnuncio, {
    a: anuncio, favorito: true, logado: true, conversas: true, parecidos: [],
  }));
  assert.equal((html.match(/href="https:\/\/wa.me\//g) || []).length, 1);
  assert.match(html, /Tirar dos favoritos/);
  assert.match(html, /Conversar/);
  assert.match(html, /Desde outubro de 2026/);
  assert.doesNotMatch(html, /Vendedor Fictício/);
  assert.ok(html.indexOf('Copiar link') < html.indexOf('<h1'));
  assert.match(html, /Nunca pague antes de ver o produto/);
  assert.match(html, /Denunciar este anúncio/);
});

test('anúncio volta à busca, categoria, vitrine, conversa ou favoritos preservando filtros e página', async () => {
  const { default: Pagina } = carregar(caminho + 'page.tsx', { 'next/cache': {}, 'next/headers': {}, '@supabase/supabase-js': {}, ...mocks, '@clerk/nextjs/server': { auth: async () => ({ userId: null }) }, '@/lib/supabase/server': {}, '@/lib/dados/paginas': {}, '@/lib/dados/anuncios': { anuncioPublico: async () => anuncio, buscarAnuncios: async () => ({ anuncios: [] }) } });
  const idslug = linkAnuncio(anuncio.id, anuncio.titulo).split('/').pop();
  const voltar = '/busca?q=bike&cidade=Corrente&c_estado=Novo&c_estado=Usado&ordem=menor_preco&pagina=2';
  const categoria = '/c/veiculos/carros?cidade=Corrente&visualizacao=grade&pagina=2';
  const aceitos = [
    voltar, categoria, '/', '/?pagina=2', '/loja/loja-teste', '/lojas#produtos', '/lojas?nicho=moveis&lojas=2&produtos=3#produtos',
    '/loja/loja-teste?q=sof%C3%A1+azul&nova=1&ordem=menor_preco&pagina=2',
    '/minha-conta/favoritos', '/minha-conta/favoritos?pagina=2',
    '/conversas/' + anuncio.id,
  ];
  const recusados = [
    '/c//fora.example', '//fora.example/busca', '/busca\\fora', '/loja/../admin', '/loja/teste/imagem',
    '/lojas#fora', '/lojas?q=x#outra#produtos', '//lojas#produtos', '/lojas/../admin#produtos',
    '/minha-conta/dados', '/minha-conta/favoritos?pagina=0', '/minha-conta/favoritos?pagina=100001',
    '/conversas/invalida', '/conversas/' + anuncio.id + '/..', '/conversas/' + anuncio.id + '?q=1',
    '/loja/teste#rodape', '/loja/teste?q=x\n', ['/loja/teste', '/'], '/?q=' + 'x'.repeat(8192),
  ];
  for (const entrada of [...aceitos, ...recusados]) {
    const esperado = aceitos.includes(entrada) ? entrada : '/busca';
    const html = render(await Pagina({ params: Promise.resolve({ idslug }), searchParams: Promise.resolve({ voltar: entrada }) }));
    if (esperado.startsWith('/conversas/')) {
      const contato = new URL(html.match(/href="(https:\/\/wa.me\/[^"]+)"/)[1].replaceAll('&amp;', '&'));
      assert.doesNotMatch(contato.searchParams.get('text'), /voltar|conversas/);
    }
    assert.equal(html.match(/<a [^>]*href="([^"]+)"[^>]*>(?:(?!<\/a>).)*Voltar<\/a>/s)?.[1].replaceAll('&amp;', '&'), esperado);
  }
});

test('galeria vazia e descrição curta são legíveis sem controles desnecessários', () => {
  const html = conteudo({ fotos: [], descricao: 'Descrição curta.' });
  assert.match(html, /Anúncio sem foto/); assert.match(html, /Descrição curta/);
  assert.doesNotMatch(html, /Abrir em tela cheia|Ver descrição completa/);
});
test('título e descrição maliciosos são escapados no HTML e dados estruturados', () => {
  const html = conteudo({ titulo: '</script><img src=x onerror=alert(1)>', descricao: '<script>alert(1)</script>' });
  assert.doesNotMatch(html, /<img src=x|<script>alert/);
  const json = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1];
  // O título aparece no padrão do site (1ª letra maiúscula, formatarNome) e continua escapado.
  assert.equal(JSON.parse(json).name, '</Script><img src=x onerror=alert(1)>');
});
test('endereço com codificação quebrada é inválido sem lançar URIError', () => {
  assert.equal(idDoLinkAnuncio('%E0%A4%A'), null);
  assert.equal(idDoLinkAnuncio('inexistente'), null);
  assert.equal(idDoLinkAnuncio(linkAnuncio(anuncio.id, anuncio.titulo, null).split('/').pop()), anuncio.id);
});
test('falha de dados é recuperável e não se transforma em anúncio inexistente', async () => {
  for (const resposta of [{ error: { message: 'falha' }, data: null }, { error: null, data: null }]) {
    const { anuncioPublico } = carregar('src/lib/dados/anuncios.ts', { '@supabase/supabase-js': {}, 'next/navigation': {}, 'next/headers': {}, '@/lib/supabase/server': { createClient: async () => ({ rpc: async () => resposta }) }, '@clerk/nextjs/server': {}, '@/lib/dados/regiao': {} });
    await assert.rejects(anuncioPublico(anuncio.id), /Não foi possível carregar/);
  }
  const { anuncioPublico } = carregar('src/lib/dados/anuncios.ts', { '@supabase/supabase-js': {}, 'next/navigation': {}, 'next/headers': {}, '@/lib/supabase/server': { createClient: async () => ({ rpc: async () => ({ data: [], error: null }) }) }, '@clerk/nextjs/server': {}, '@/lib/dados/regiao': {} });
  assert.equal(await anuncioPublico(anuncio.id), null);
});
test('falha de recomendações mantém o anúncio e contato principal disponíveis', async () => {
  const { default: Pagina } = carregar(caminho + 'page.tsx', { 'next/cache': {}, 'next/headers': {}, '@supabase/supabase-js': {}, ...mocks, '@clerk/nextjs/server': { auth: async () => ({ userId: null }) }, '@/lib/supabase/server': {}, '@/lib/dados/paginas': {}, '@/lib/dados/anuncios': { anuncioPublico: async () => anuncio, buscarAnuncios: async () => { throw Error('offline'); } } });
  const html = render(await Pagina({ params: Promise.resolve({ idslug: linkAnuncio(anuncio.id, anuncio.titulo, null).split('/').pop() }) }));
  assert.match(html, /https:\/\/wa.me\//); assert.doesNotMatch(html, /Parecidos na região/);
});
test('favoritos recusam usuário sem sessão e identificador inválido antes de gravar', async () => {
  const { alternarFavorito } = carregar(caminho + 'actions.ts', { 'next/headers': {}, 'next/cache': {}, '@clerk/nextjs/server': { auth: async () => ({ userId: null }) }, '@/lib/supabase/server': { createClient: async () => { throw Error('não deve chamar'); } }, '@/lib/supabase/admin': {}, '@/lib/perfil': {} });
  assert.equal((await alternarFavorito(anuncio.id, true)).erro.codigo, '28000');
  assert.equal((await alternarFavorito('invalido', true)).ok, false);
  assert.equal((await alternarFavorito(anuncio.id, 'false')).ok, false);
});

test('falha de autenticação nas ações recebe mensagem recuperável', async () => {
  const acoes = carregar(caminho + 'actions.ts', { 'next/headers': {}, 'next/cache': {}, '@clerk/nextjs/server': { auth: async () => { throw Error('rede'); } }, '@/lib/supabase/server': {}, '@/lib/supabase/admin': {}, '@/lib/perfil': {} });
  assert.equal((await acoes.alternarFavorito(anuncio.id, true)).ok, false);
  const form = new FormData(); form.set('anuncio_id', anuncio.id); form.set('motivo', 'falso');
  assert.equal((await acoes.denunciarAnuncio(null, form)).mensagem, 'Algo deu errado. Tente de novo.');
  form.set('motivo', 'constructor');
  assert.equal((await acoes.denunciarAnuncio(null, form)).mensagem, 'Escolha um motivo.');
});

for (const caso of ['copiar', 'nativo', 'cancelado', 'indisponivel']) {
  test(`compartilhamento ${caso} respeita sucesso, cancelamento e alternativa manual`, async () => {
    const estados = []; let evento = 0; let recebido;
    const url = 'https://mercadodaregiao.com.br' + linkAnuncio(anuncio.id, anuncio.titulo, null);
    const anterior = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const nav = caso === 'copiar' ? { clipboard: { writeText: async valor => { recebido = valor; } } } : caso === 'indisponivel' ? {} : { share: async valor => { recebido = valor; if (caso === 'cancelado') throw new DOMException('Cancelado', 'AbortError'); } };
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: nav });
    try {
      const { CompartilharAnuncio } = carregar(caminho + 'compartilhar.tsx', { react: { ...React, useState: inicial => { const i = estados.length; estados.push(inicial); return [inicial, valor => { estados[i] = valor; }]; } }, './actions': { registrarEvento: async () => { evento++; } } });
      const tree = CompartilharAnuncio({ anuncioId: anuncio.id, titulo: anuncio.titulo, url });
      const botoes = tree.props.children[0].props.children;
      await botoes[caso === 'copiar' ? 1 : 0].props.onClick();
      // O handler dispara a tarefa async sem bloquear o clique; libera as continuações da promessa.
      await new Promise(resolve => setImmediate(resolve));
      if (caso === 'copiar') { assert.equal(recebido, url); assert.match(estados[0], /Link copiado/); }
      if (caso === 'nativo') assert.deepEqual(recebido, { title: anuncio.titulo, url });
      assert.equal(evento, ['copiar', 'nativo'].includes(caso) ? 1 : 0);
      assert.equal(estados[1], caso === 'indisponivel');
      assert.equal(estados[2], false);
    } finally {
      if (anterior) Object.defineProperty(globalThis, 'navigator', anterior); else delete globalThis.navigator;
    }
  });
}

test('perfil público distingue ausência, falha e lista vazia sem exibir sobrenome ou contato', async () => {
  const path = 'src/app/(anuncio-publico)/vendedor/[id]/page.tsx';
  const id = anuncio.vitrine_id;
  const data = { id, nome: 'Ana Fictícia', tipo: 'pf', status: 'ativa', cidade: 'Corrente', whatsapp: '5589999990000' };
  async function abrir(resposta, erroAnuncios = false) {
    const { default: Perfil } = carregar(path, { '@clerk/nextjs/server': {}, 'next/headers': {}, '@supabase/supabase-js': {},
      'next/navigation': navegacao,
      '@/lib/supabase/server': { createClient: async () => ({ from: () => ({
        select() { return this; }, eq() { return this; }, maybeSingle: async () => resposta,
      }) }) },
      '@/lib/dados/anuncios': { anunciosDaVitrine: async (vitrine) => {
        assert.equal(vitrine.whatsapp, null);
        if (erroAnuncios) throw Error('offline');
        return [];
      } },
    });
    return render(await Perfil({ params: Promise.resolve({ id }) }));
  }
  await assert.rejects(abrir({ data: null }), /404/);
  await assert.rejects(abrir({ data: { ...data, status: 'suspensa' } }), /404/);
  assert.match(await abrir({ data: null, error: {} }), /Não conseguimos carregar o perfil/);
  const falha = await abrir({ data }, true);
  assert.match(falha, /Não conseguimos carregar os anúncios/);
  assert.doesNotMatch(falha, /ainda não tem/);
  const vazio = await abrir({ data });
  assert.match(vazio, /Ana ainda não tem anúncios no ar/);
  assert.doesNotMatch(vazio, /Fictícia|5589999990000/);
});

test('anúncio só mostra o preço anterior quando a redução é real', () => {
  const html = (antes) => render(React.createElement(ConteudoAnuncio, {
    a: anuncio, favorito: false, logado: false, parecidos: [], extra: { preco_antes_centavos: antes },
  }));
  assert.match(html(99000), /Antes: <\/span>R\$ 990.*Agora: <\/span>R\$ 850/);
  for (const antes of [85000, 84000, null]) assert.doesNotMatch(html(antes), /Antes: /);
});

test('as fotos da ampliação não são renderizadas enquanto a galeria está fechada', () => {
  const html = conteudo();
  assert.equal((html.match(/<img /g) ?? []).length, anuncio.fotos.length);
  assert.doesNotMatch(html.match(/<dialog[^>]*em tela cheia[^>]*>.*?<\/dialog>/s)[0], /<img /);
});

test('foto indisponível tem aviso curto entre os controles e mensagem completa na ampliação', () => {
  const falha = '/foto.jpg';
  const { Galeria } = carregar(caminho + 'galeria.tsx', {
    react: { ...React, useState: valor => [valor === null ? falha : valor === false ? true : valor, () => {}] },
  });
  const html = render(React.createElement(Galeria, { fotos: [falha, '/outra.jpg'], titulo: 'Bicicleta' }));
  const [previa, ampliada] = html.split('<dialog');
  for (const trecho of [previa, ampliada]) {
    assert.match(trecho, /aria-label="Foto 1 de 2 de Bicicleta: indisponível"/);
    assert.match(trecho, /aria-label="Próxima foto"/);
  }
  assert.match(previa, /Foto indisponível/);
  assert.match(ampliada, /Não foi possível carregar esta foto\./);
});

test('o contato de um anúncio ativo fica disponível enquanto os parecidos ainda estão pendentes', async () => {
  const pendente = Promise.withResolvers();
  const { default: Pagina } = carregar(caminho + 'page.tsx', { 'next/cache': {}, 'next/headers': {}, '@supabase/supabase-js': {},
    ...mocks,
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/supabase/server': {}, '@/lib/dados/paginas': {},
    '@/lib/dados/anuncios': { anuncioPublico: async () => anuncio, buscarAnuncios: () => pendente.promise },
  });
  const idslug = linkAnuncio(anuncio.id, anuncio.titulo).split('/').pop();
  try {
    const pagina = await Pagina({ params: Promise.resolve({ idslug }) });
    assert.match(render(pagina), /https:\/\/wa.me\//);
  } finally {
    pendente.resolve({ anuncios: [] });
  }
});

test('link curto inicia preço anterior, UF e favorito em paralelo com o anúncio, sem duplicar leituras', async () => {
  const pendente = Promise.withResolvers();
  const leituras = [];
  const slug = 'bicicleta-de-passeio-1234';
  const { default: Pagina } = carregar(caminho + 'page.tsx', { 'next/cache': {}, 'next/headers': {}, '@supabase/supabase-js': {},
    ...mocks,
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_teste' }) },
    '@/lib/dados/paginas': {},
    '@/lib/dados/conversas': { conversasLigadas: async () => true },
    '@/lib/dados/anuncios': {
      anuncioIdPorSlug: async s => s === slug ? anuncio.id : null,
      anuncioPublico: id => { leituras.push(['anuncio', id]); return pendente.promise; },
      buscarAnuncios: async () => ({ anuncios: [] }),
    },
    '@/lib/dados/favoritos': {
      ehFavorito: async (id, usuario) => { leituras.push(['favorito', id, usuario]); return true; },
    },
    '@/lib/dados/cards-extra': {
      completarCards: async ([{ id }]) => { leituras.push(['extra', id]); return [{ id, uf: 'PI', preco_antes_centavos: 94000 }]; },
    },
  });
  const abrir = idslug => Pagina({ params: Promise.resolve({ idslug }) });
  await assert.rejects(abrir('inexistente'), /404/);
  assert.deepEqual(leituras, []);
  const pagina = abrir(slug);
  await new Promise(resolve => setImmediate(resolve));
  const iniciadas = leituras.slice();
  pendente.resolve({ ...anuncio, slug });
  const { props } = await pagina;
  assert.deepEqual(iniciadas, [['anuncio', anuncio.id], ['extra', anuncio.id], ['favorito', anuncio.id, 'user_teste']]);
  assert.deepEqual(leituras, iniciadas);
  assert.equal(props.favorito, true);
  assert.equal(props.extra.uf, 'PI');
  assert.equal(props.extra.preco_antes_centavos, 94000);
});
