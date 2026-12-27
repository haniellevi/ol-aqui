const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement: h } = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

test('a Lia tem um único lugar reservado no topo das páginas com menu de lojista', async () => {
  const mocks = {
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ vitrine: { tipo: 'loja' }, perfil: {} }) },
    '@/lib/dados/favoritos': { meusFavoritos: async () => ({ itens: [], total: 0 }), FAVORITOS_POR_PAGINA: 24 },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: async () => ({ data: null, error: null }) }) },
    '@/app/(conta)/_loja/actions': {},
    '@/components/conta/form-verificacao-vendedor': {},
    '@/components/conta/lista-favoritos': {},
    '@/components/conta/excluir-loja': {},
    '@/components/conta/encerrar-acesso': {},
  };
  for (const rota of ['favoritos', 'lojas', 'verificacao']) {
    const { default: pagina } = carregar('src/app/(conta)/minha-conta/' + rota + '/page.tsx', { 'next/headers': {}, '@supabase/supabase-js': {}, '@clerk/nextjs/server': {}, ...mocks, 'next/navigation': {} }, { opcionais: ['@/app/(conta)/_loja/actions', '@/components/conta/form-verificacao-vendedor', '@/components/conta/excluir-loja', '@/components/conta/encerrar-acesso', '@supabase/supabase-js', '@/lib/dados/favoritos', '@/components/conta/lista-favoritos', 'next/navigation', 'next/headers', '@clerk/nextjs/server'] });
    const html = render(await pagina({ searchParams: Promise.resolve({}) }));
    assert.equal(html.match(/data-lia-integrada/g)?.length, 1, rota);
    assert.match(html.match(/<header\b.*?<\/header>/s)?.[0] ?? '', /data-lia-integrada/, rota);
  }
});

test('a busca estreita conserva o rótulo associado quando a dica sai do campo', () => {
  const { CampoBusca } = carregar('src/components/busca/campo-busca.tsx', { 'next/navigation': {} });
  const html = render(h(CampoBusca, { id: 'catalogo', rotulo: 'Buscar anúncio por título ou código', placeholder: 'Título ou código' }));
  assert.match(html, /@container\/busca/);
  assert.match(html, /<label for="catalogo"[^>]*@max-2xs\/busca:not-sr-only[^>]*>Buscar anúncio por título ou código<\/label>/);
  assert.match(html, /<input [^>]*id="catalogo"[^>]*@max-2xs\/busca:placeholder:text-transparent/);
});

test('o seletor nativo mantém a escolha inteira e permite crescer em altura', () => {
  const { Seletor } = carregar('src/components/conta/seletor.tsx');
  const html = render(h(Seletor, { name: 'cidade', rotulo: 'Cidade', tamanho: 'toque', defaultValue: 'exemplo' },
    h('option', { value: 'exemplo' }, 'Morro Cabeça no Tempo (PI)')));
  assert.match(html, /<option value="exemplo" selected="">Morro Cabeça no Tempo \(PI\)<\/option>/);
  assert.match(html, /<select [^>]*whitespace-normal/);
  assert.doesNotMatch(html, /(?:\s|:)h-(?:controle|toque)\b/);
});

test('as categorias aninhadas reduzem o recuo do painel e do link em telas estreitas', () => {
  const { DiretorioCategorias } = carregar('src/components/categorias/diretorio-categorias.tsx', { 'next/navigation': {} });
  const folha = { id: '3', slug: 'estabilizadores', nome: 'Estabilizadores e nobreaks', filhas: [] };
  const grupo = { id: '2', slug: 'perifericos', nome: 'Periféricos', filhas: [folha] };
  const arvore = [{ id: '1', slug: 'informatica', nome: 'Informática', filhas: [grupo] }];
  const html = render(h(DiretorioCategorias, { arvore, filtros: {} }));
  assert.equal((html.match(/<div [^>]*data-slot="card"[^>]*@max-3xs:px-1/g) ?? []).length, 2);
  assert.match(html, /<a [^>]*min-h-toque[^>]*@max-3xs:px-1[^>]*><span [^>]*>Estabilizadores e nobreaks<\/span>/);
});

test('a Ajuda libera espaço para a pergunta e a lista da resposta sem diminuir a letra', () => {
  const { ListaAjuda } = carregar('src/app/(publico)/ajuda/lista-ajuda.tsx', { 'next/navigation': {} });
  const html = render(h(ListaAjuda, {
    categorias: [{ slug: 'anuncios', nome: 'Anúncios' }],
    perguntas: [{ categoria: 'anuncios', id: '1', pergunta: 'O que significa Patrocinado?', resposta: '- Principalmente' }],
  }));
  assert.match(html, /<div [^>]*data-slot="card"[^>]*@max-3xs:-mx-2/);
  assert.match(html, /<summary [^>]*text-base[^>]*@max-3xs:gap-1[^>]*><span [^>]*>O que significa Patrocinado\?/);
  assert.match(html, /<ul [^>]*><li>Principalmente<\/li>/);
});

test('as seções de Termos e Privacidade liberam espaço para palavras longas nos itens com marcador', async () => {
  const { PaginaDocumento } = carregar('src/components/paginas/pagina-documento.tsx', {
    '@/lib/dados/paginas': {
      documentoAtivo: async () => ({ id: '1', titulo: 'Documento', ativo: true, versao: 1, publicado_em: '2026-12-16',
        conteudo: '## Dados\n\n- Retirar consentimentos;\n\n## Avisos\n\nTexto.' }),
      versoesDocumento: async () => [],
    },
  });
  for (const tipo of ['termos', 'privacidade']) {
    const html = render(await PaginaDocumento({ tipo, versao: null }));
    assert.match(html, /<div [^>]*@max-3xs\/documento:-mx-2[^>]*@max-3xs\/documento:\[&amp;_ul\]:pl-3/);
    assert.match(html, /<ul [^>]*list-disc[^>]*><li>Retirar consentimentos;<\/li>/);
  }
});

test('no pedido, as legendas ocultas ficam dentro da rolagem dos campos, separadas dos botões', () => {
  const { FormPedido } = carregar('src/components/radar/form-pedido.tsx', {
    'next/navigation': { useRouter: () => ({}) },
    '@/app/radar/actions': {}, '@/app/radar/ia-actions': {},
  });
  const html = render(h(FormPedido, { textoInicial: 'Geladeira usada', categorias: [], cidades: [], regras: { prazosHoras: [24] } }));
  assert.match(html, /<\/textarea>.*Cor, tamanho, marca, se aceita usado/s);
  assert.match(html, /<fieldset class="relative [^"]*overflow-y-auto[^"]*">.*Preço \(opcional\).*<\/fieldset><fieldset [^>]*shrink-0[^>]*>.*Continuar/s);
});

test('o painel divide chaves nos separadores e mantém a moeda com o valor sem alterar os nomes', () => {
  const { TextoConfiguracao } = carregar('src/components/admin/texto-configuracao.tsx');
  const texto = 'Visualização/clique, assinatura.aviso_vencimento_dias, R$ 30,00';
  const html = render(h(TextoConfiguracao, { texto }));
  assert.equal(html, 'Visualização/<wbr/>clique, assinatura.<wbr/>aviso_<wbr/>vencimento_<wbr/>dias, R$\u00a030,00');
});

test('os exemplos de origem permanecem fora das caixas de uma linha', () => {
  const { Origens } = carregar('src/app/admin/visitas/origens.tsx', { './actions': { salvarOrigem() {} } });
  const html = render(h(Origens, { origens: [] }));
  assert.match(html, /Exemplo: Feira de sábado<\/span><input[^>]+name="nome"/);
  assert.match(html, /Exemplo: instagram\.com<\/span><input[^>]+name="dominios"/);
});
