const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = n => `66000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const categorias = [
  ['Veículos', null], ['Carros', 1], ['Sedãs', 2], ['Bicicletas', 1], ['Ferramentas', null],
].map(([nome, pai], i, lista) => ({
  id: id(i + 1), nome, pai_id: pai && id(pai), slug: 'teste', icone: 'car', ativa: i !== 0,
  filhas: lista.filter(([, p]) => p === i + 1).length, anuncios_total: 2, anuncios_ativos: 1, pedidos_radar: 0,
  campos: i === 2 ? [{ chave: 'ano', rotulo: 'Ano', tipo: 'numero', obrigatorio: true, filtro: true }] : [],
}));
const acertos = {
  dias: 7, total: 1, acertou_1: 0, acertou_3: 0, sem_sugestao: 0,
  erros: [{ anuncio_id: id(8), texto: 'Serrote', sugestoes: [{ id: id(2), chance: 0.83 }],
    escolhida_id: id(5), escolhida_em: '2026-12-01T12:00:00Z', entre_as_3: false }],
};

async function tela(caminho = '', respostas = {}) {
  const dados = { admin_categorias: categorias, admin_categorias_sugeridas: [], admin_acertos_categoria_ia: acertos, ...respostas };
  const supabase = { rpc: async nome => ({ data: dados[nome], error: dados[nome] == null }) };
  const { default: pagina } = carregar(`src/app/admin/categorias/${caminho}page.tsx`, { 'next/navigation': {},
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase }), eSuperAdmin: async () => true },
    'next/link': { default: (props) => {
      const { href } = props;
      if (!caminho) assert.ok(!categorias.some(c => href === '/admin/categorias/' + c.id), 'Editar abre a ficha por navegação direta');
      if (caminho === '[id]/' && dados.admin_categorias) assert.notEqual(href, '/admin/categorias', 'O retorno da ficha usa navegação direta');
      return require('react').createElement(require('next/link').default, props);
    } },
    './actions': { criarCategoria() {}, moverCategoria() {}, salvarCategoria() {}, apagarCategoria() {} },
  }, { opcionais: ['next/navigation', './actions'] });
  return renderToStaticMarkup(await pagina({ params: Promise.resolve({ id: id(3) }), searchParams: Promise.resolve({ dias: '7' }) }));
}

test('árvore recolhida mantém descendentes, visibilidade herdada e limites da ordenação', async () => {
  const html = await tela();
  assert.doesNotMatch(html, /<details[^>]* open=/);
  assert.match(html, /Nova categoria/);
  assert.match(html, /2 subcategorias/);
  assert.match(html, /Escondida pela principal/);
  assert.match(html, /1 campo</);
  assert.match(html, /aria-label="Editar Sedãs"/);
  assert.match(html, /<button[^>]*aria-label="Subir Veículos"[^>]*disabled/);
  assert.match(html, /<button[^>]*aria-label="Descer Ferramentas"[^>]*disabled/);
  assert.doesNotMatch(html, /Subir Sedãs|Descer Sedãs/);
});

test('falha de leitura não vira lista vazia, contagem zero ou criação sem dados', async () => {
  const html = await tela('', { admin_categorias: null, admin_categorias_sugeridas: null });
  assert.match(html, /Não conseguimos abrir as categorias/);
  assert.match(html, /Não foi possível contar/);
  assert.doesNotMatch(html, /Criar categoria|Nenhuma categoria ainda|Sugeridas \(0\)/);
  const vazio = await tela('', { admin_categorias: [] });
  assert.match(vazio, /<details[^>]* open=/);
  assert.match(vazio, /Criar categoria/);
});

test('edição mantém categoria atual, ícone e campos no envio mesmo com os detalhes fechados', async () => {
  const html = await tela('[id]/');
  assert.match(html, /<a [^>]*href="\/admin\/categorias"[^>]*>[^]*?Categorias<\/a>/);
  assert.match(html, new RegExp(`value="${id(2)}" selected`));
  assert.match(html, /name="icone" value="car"/);
  assert.match(html, /name="campos" value="[^"]*chave&quot;:&quot;ano/);
  assert.match(html, /Número · Obrigatório · Filtro/);
  assert.match(html, /Categoria em uso/);
  assert.doesNotMatch(html, /Apagando|<details[^>]* open=/);
});

test('sem as categorias, sugestões e IA oferecem nova leitura na própria tela', async () => {
  const erro = { admin_categorias: null };
  const sugestoes = await tela('sugeridas/', erro);
  assert.match(sugestoes, /href="\/admin\/categorias\/sugeridas"/);
  assert.doesNotMatch(sugestoes, /Nenhuma sugestão esperando|<form/);
  const ia = await tela('ia/', erro);
  assert.match(ia, /Não conseguimos abrir as categorias/);
  assert.doesNotMatch(ia, /Categoria apagada/);
});

test('acertos da IA conservam escolha, chance e acesso ao anúncio sem tabela horizontal', async () => {
  const html = await tela('ia/');
  assert.match(html, /@3xs\/area:grid-cols-2/);
  assert.match(html, /Escolha · Ferramentas/);
  assert.match(html, /Veículos › Carros/);
  assert.match(html, /83%/);
  assert.match(html, /Ver anúncio/);
  assert.doesNotMatch(html, /<table/);
});
