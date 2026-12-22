const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const { categoriasPedido } = carregar('src/lib/categoria-pedido.ts');

const geladeiras = { id: 'gel', nome: 'Geladeiras e freezers', slug: 'geladeiras-e-freezers' };
const fogoes = { id: 'fog', nome: 'Fogões e fornos', slug: 'fogoes-e-fornos' };
const grupos = [
  { id: 'eletro', nome: 'Eletro', filhas: [geladeiras, fogoes, { id: 'lav', nome: 'Máquinas de lavar e secadoras' }] },
  { id: 'pet', nome: 'Pet', filhas: [{ id: 'comida', nome: 'Produtos para pets › Ração', slug: 'racao' }] },
  { id: 'agro', nome: 'Agro', filhas: [
    { id: 'rural', nome: 'Rações para criação', slug: 'racoes-para-criacao' },
    { id: 'maq', nome: 'Tratores e máquinas' },
  ] },
  { id: 'fone', nome: 'Celulares e telefonia', filhas: [
    { id: 'cel', nome: 'Celulares', slug: 'celulares' },
    { id: 'cab', nome: 'Acessórios de celular › Carregadores e cabos', slug: 'carregadores-e-cabos' },
  ] },
];
const buscar = (texto) => categoriasPedido(grupos, texto, '');

test('Radar aceita frases, acentos, sinônimos e termos do painel sem sugerir categorias ausentes', () => {
  assert.equal(buscar('  Geladeira frost free usada até 800  ').sugestao, geladeiras);
  assert.equal(buscar('Preciso de um frigobar').sugestao, geladeiras);
  assert.equal(buscar('FOGAO 4 bocas').sugestao, fogoes);
  assert.equal(buscar('máquina de lavar').sugestao.id, 'lav');
  assert.equal(buscar('iPhone 14').sugestao.id, 'cel');
  assert.equal(buscar('celular').sugestao.id, 'cel');
  assert.equal(buscar('Preciso de uma trena').sugestao, null);
  assert.deepEqual(buscar('').indicadas, []);
  assert.deepEqual(buscar('preciso de uma').indicadas, []);
});

test('Radar oferece até três alternativas para prefixos, erros e empates, sem escolher pelo usuário', () => {
  for (const termo of ['gela', 'geladeiraa usada', 'geladira', 'geladiera', 'gelaleira']) {
    const r = buscar(termo);
    assert.equal(r.sugestao, null, termo);
    assert.equal(r.indicadas[0], geladeiras, termo);
  }
  assert.deepEqual(buscar('racao').indicadas.map(c => c.id), ['comida', 'rural']);
  assert.equal(buscar('racao').sugestao, null);
  assert.equal(buscar('fogão ou geladeira').sugestao, null);
  assert.equal(buscar('fogão ou máquina de lavar').sugestao, null);
  assert.equal(buscar('carregador para iPhone').indicadas[0].id, 'cab');
  assert.equal(buscar('celular, cabo, fogao ou frigobar').indicadas.length, 3);
});

test('filtro manual considera o caminho, exige todos os termos e preserva a ordem do painel', () => {
  const filtrar = (q) => categoriasPedido(grupos, '', q).opcoes.map(c => c.id);
  assert.deepEqual(filtrar('racao'), ['comida', 'rural']);
  assert.deepEqual(filtrar('racao pet'), ['comida']);
  assert.deepEqual(filtrar('cabo celular'), ['cab']);
  assert.deepEqual(filtrar('carregadpr'), ['cab']);
  assert.deepEqual(filtrar('produto sem resultado'), []);
  assert.equal(filtrar('').length, grupos.length + grupos.flatMap(g => g.filhas).length);
});

test('no passo inicial só aparecem as opções pertinentes e o caminho para alterar a categoria', () => {
  const { CategoriaPedido } = carregar('src/components/radar/categoria-pedido.tsx');
  function campo(texto) {
    const { sugestao, indicadas } = buscar(texto);
    return renderToStaticMarkup(React.createElement(CategoriaPedido, {
      grupos, indicadas, atual: sugestao, automatica: !!sugestao, onEscolher() {},
    }));
  }
  const claro = campo('geladeira usada');
  assert.match(claro, /Categoria sugerida/);
  assert.match(claro, /Geladeiras e freezers/);
  assert.match(claro, /Alterar/);
  assert.doesNotMatch(claro, /<option|Celulares|Rações/);
  const duvida = campo('racao');
  assert.match(duvida, /Rações para criação/);
  assert.match(duvida, /Produtos para pets/);
  assert.match(duvida, /Outra categoria/);
  assert.doesNotMatch(duvida, /Geladeiras/);
  assert.match(campo(''), /Escolher categoria/);
});

test('editar o título recalcula a sugestão mas preserva escolhas manuais e de Pedir de novo', () => {
  const estados = [];
  let indice;
  const { FormPedido } = carregar('src/components/radar/form-pedido.tsx', {
    react: {
      ...React, useEffect() {}, useTransition: () => [false, () => {}],
      useMemo: fn => fn(), useRef: current => ({ current }),
      useState(inicial) {
        const i = indice++;
        if (!(i in estados)) estados[i] = typeof inicial === 'function' ? inicial() : inicial;
        return [estados[i], valor => { estados[i] = valor; }];
      },
    },
    'next/navigation': { useRouter: () => ({}) },
    '@/app/radar/actions': {}, '@/app/radar/ia-actions': {},
    './categoria-pedido': { CategoriaPedido: 'CategoriaPedido' },
  });
  function desenhar(categoriaInicial = null) {
    indice = 0;
    const tela = FormPedido({ textoInicial: 'Geladeira usada', categorias: grupos, categoriaInicial, cidades: [], regras: { prazosHoras: [24] } });
    const campos = {};
    function ler(el) {
      React.Children.forEach(el, e => {
        if (!React.isValidElement(e)) return;
        if (e.props.name === 'titulo') campos.digitar = value => e.props.onChange({target: {value}});
        if (e.type === 'CategoriaPedido') campos.categoria = e.props;
        ler(e.props.children);
      });
    }
    ler(tela);
    return campos;
  }
  assert.equal(desenhar().categoria.atual, geladeiras);
  desenhar().digitar('Fogão usado');
  assert.equal(desenhar().categoria.atual, fogoes);
  desenhar().digitar('Procuro uma');
  assert.equal(desenhar().categoria.atual, null);
  desenhar().categoria.onEscolher('fog');
  desenhar().digitar('Geladeira usada');
  assert.equal(desenhar().categoria.atual, fogoes);
  assert.equal(desenhar().categoria.automatica, false);
  estados.length = 0;
  assert.equal(desenhar('fog').categoria.atual, fogoes);
  estados.length = 0;
  assert.equal(desenhar('inativa').categoria.atual, null);
});
