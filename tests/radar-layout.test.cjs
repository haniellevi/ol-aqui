const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const mocks = {
  'next/link': { default: ({ children, prefetch, ...props }) => React.createElement('a', props, children) },
  '@/components/ui/voltar': { Voltar: () => null },
  './atualizar-radar': { AtualizarRadar: () => null },
};
const { RadarDeNegocios } = carregar('src/components/radar/radar-de-negocios.tsx', mocks);
test('a moeda acompanha o valor em faixas de preço e resumos de propostas', () => {
  const { faixaPreco, resumoPropostas } = carregar('src/components/radar/util.ts');
  assert.equal(faixaPreco(80000, 180000), 'R$\u00a0800 a R$\u00a01.800');
  assert.equal(resumoPropostas(2, 119990), '2 propostas, a menor R$\u00a01.199,90');
});

const pedido = i => ({ id: String(i), titulo: `Pedido exemplo ${i}`, detalhes: null, cidade: 'Cidade exemplo', urgencia: 'normal', totalPropostas: 0, maxPropostas: 5, modoContato: 'propostas_prazo', criadoEm: new Date().toISOString(), visibilidade: 'lojas' });
const render = (n, extra = {}) => renderToStaticMarkup(React.createElement(RadarDeNegocios, { pedidos: Array.from({ length: n }, (_, i) => pedido(i)), categorias: [], nicho: 'todas', vende: true, textoBusca: null, pagina: 1, temAcesso: false, propostasRestantes: 0, emTeste: false, planos: [], ...extra }));
test('plano vem após os primeiros dois pedidos, ou após o único disponível', () => {
  for (const n of [1, 2, 4]) {
    const html = render(n);
    const plano = html.indexOf('Para responder aos pedidos');
    assert.ok(plano > html.indexOf(`Pedido exemplo ${Math.min(1, n - 1)}`));
    if (n > 2) assert.ok(plano < html.indexOf('Pedido exemplo 2'));
    assert.equal(html.match(/Ver planos/g).length, 1);
  }
});
test('vazio distingue filtro, região e paginação sem vender plano e verificação mantém destino próprio', () => {
  const html = render(0);
  assert.match(html, /Ainda não há pedidos abertos na região/);
  assert.doesNotMatch(html, /Ver todas as categorias|Ver planos|já querem comprar/);
  assert.match(render(0,{nicho:'meu_nicho'}), /Ver todas as categorias/);
  assert.match(render(0,{pagina:2,anterior:'/radar'}), /Esta página ficou sem pedidos/);
  const verificacao = render(4, { linkVerificar: '/conta/verificar' });
  assert.ok(verificacao.indexOf('Pedido exemplo 1') < verificacao.indexOf('Para responder aos pedidos'));
  assert.ok(!verificacao.includes('Ver planos'));
});
test('pedido usa casca isolada e demais rotas conservam navegação', () => {
  for (const pathname of ['/radar/pedir', '/radar', '/radar/pedido/1']) {
    const { CascaRadar } = carregar('src/components/radar/casca-radar.tsx', { 'next/navigation': { usePathname: () => pathname } });
    const html = renderToStaticMarkup(React.createElement(CascaRadar, { cabecalho: 'CABEÇALHO', navegacao: 'NAVEGAÇÃO' }, 'CONTEÚDO'));
    assert.equal(html.includes('NAVEGAÇÃO'), pathname !== '/radar/pedir');
    assert.equal(html.includes('CABEÇALHO'), pathname !== '/radar/pedir');
    assert.ok(html.includes('CONTEÚDO'));
  }
});

test('Radar sem pedidos preserva a busca ao pedir e mantém a saída quando um filtro está ativo', () => {
  const vazio = render(0,{textoBusca:'mesa'});
  assert.match(vazio, /href="\/radar\/pedir\?q=mesa"/);
  assert.match(vazio, /href="\/busca"/);
  assert.doesNotMatch(vazio, /id="radar-nicho"/);
  const filtrado = render(0,{nicho:'sem_categoria'});
  assert.match(filtrado, /id="radar-nicho"/);
  assert.match(filtrado, /Ver todas as categorias/);
});

test('as abas identificam o destino atual e só mostram propostas para quem vende', () => {
  const { AbasRadar } = carregar('src/components/radar/abas-radar.tsx', mocks);
  const abas = (atual, abas) => renderToStaticMarkup(React.createElement(AbasRadar,{atual, abas}));
  const comprador = abas('meus',['meus','regiao']);
  assert.doesNotMatch(comprador, /aba=propostas/);
  const loja = abas('propostas',['regiao','meus','propostas']);
  assert.match(loja, /aria-label="Minhas propostas"/);
  assert.match(loja, /href="\/radar\?aba=propostas"[^>]+aria-current="true"/);
  assert.equal(loja.match(/aria-current="true"/g).length,1);
});

test('pedido encerrado sem oferta não promete novas propostas ao comprador', () => {
  const { ListaMeusPedidos } = carregar('src/components/radar/listas-radar.tsx', mocks, { opcionais: ['@/components/ui/voltar', './atualizar-radar'] });
  const { PropostasRecebidas } = carregar('src/components/radar/propostas-recebidas.tsx', {
    ...mocks, '@/app/radar/actions': {}, 'next/navigation': { useRouter: () => ({}) },
  }, { opcionais: ['@/components/ui/voltar'] });
  const cancelado = {id:'1',titulo:'Mesa',situacao:'fechado',fechado_motivo:'cancelado',total_propostas:0,criado_em:new Date().toISOString()};
  const resumo = renderToStaticMarkup(React.createElement(ListaMeusPedidos,{pedidos:[cancelado],arquivados:true}));
  const detalhe = renderToStaticMarkup(React.createElement(PropostasRecebidas,{propostas:[],aberto:false,modoPrazo:true,podeEscolher:false}));
  assert.match(resumo, /Cancelado/);
  assert.match(resumo, /Sem propostas/);
  assert.match(detalhe, /Nenhuma proposta recebida/);
  assert.doesNotMatch(resumo + detalhe, /Nenhuma proposta ainda|aviso quando chegar|vão te chamar/);
});

test('os detalhes de lojas ficam restritos e um pedido próprio leva à comparação de ofertas', () => {
  const privado = {...pedido(1),detalhes:'Informação privada',compradorNome:'Comprador sigiloso'};
  const bloqueado = render(1,{pedidos:[privado]});
  assert.doesNotMatch(bloqueado, /Informação privada|Comprador sigiloso/);
  assert.match(bloqueado, /Detalhes para lojas com acesso ao Radar/);
  const proprio = render(1,{pedidos:[{...privado,souComprador:true}]});
  assert.match(proprio, /href="\/radar\/pedido\/1"/);
  assert.doesNotMatch(proprio, /Mandar oferta|Detalhes para lojas com acesso ao Radar/);
});
