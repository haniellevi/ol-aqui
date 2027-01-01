const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const React = require('react');
const { carregar } = require('./carregar.cjs');

const dados = {
  categorias: [
    { slug: 'seguranca', nome: 'Dicas de segurança', descricao: 'Cuidados ao comprar' },
    { slug: 'vender', nome: 'Como vender' },
    { slug: 'destaques', nome: 'Destaques e planos' },
  ],
  perguntas: [
    { id: '1', categoria: 'seguranca', pergunta: 'Pediram um sinal. Pago?', resposta: 'Veja o **produto** primeiro.' },
    { id: '2', categoria: 'vender', pergunta: 'Como anunciar?', resposta: 'Use fotos nítidas.' },
    { id: '3', categoria: 'fora', pergunta: 'Assunto indisponível', resposta: 'produto' },
  ],
};

async function ajuda(conteudo = dados) {
  const pagina = carregar('src/app/(publico)/ajuda/page.tsx', { 'next/navigation': {},
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'regiao', cidadeSede: 'Cidade' }) },
    '@/lib/dados/paginas': {
      ajudaCompleta: async () => conteudo,
      contatoEquipe: async id => {
        assert.equal(id, 'regiao');
        return { whatsapp: '5599999999999', email: 'suporte@example.org' };
      },
      precosDestaqueAjuda: async id => {
        assert.equal(id, 'regiao');
        return [{ slug: 'teste', nome: 'Semana', dias: 7, preco_centavos: 1537 }];
      },
    },
    '@/lib/dados/premiado': { resumoPremiado: async () => ({ ligado: false }) },
    '@/lib/dados/vitrine-completa': { planosPublicos: async () => [
      { codigo: 'loja', nome: 'Vitrine', preco_centavos: 1800, periodo_dias: 30 },
      { codigo: 'teste', e_teste: true, nome: 'Não vender', preco_centavos: 200 },
    ] },
  }).default;
  return renderToStaticMarkup(await pagina());
}

test('a ajuda reúne os assuntos sem repetir atalhos, mantém preços da região, contato e documentos', async () => {
  const html = await ajuda();
  assert.equal(html.match(/role="search"/g)?.length, 1);
  assert.doesNotMatch(html, /action="\/busca"|name="q"|role="combobox"|Assunto indisponível|Não vender/);
  assert.equal(html.match(/Dicas de segurança/g)?.length, 1);
  assert.match(html, /<details id="ajuda-seguranca"[^>]*>.*<details id="pergunta-1".*id="resposta-1"/s);
  assert.doesNotMatch(html, /<details[^>]* open=/);
  assert.match(html, /id="ajuda-destaques".*Cidade e região.*15,37.*7 dias.*Vitrine.*18.*30 dias.*href="\/planos"/s);
  assert.match(html, /href="#titulo-contato".*id="titulo-contato".*wa\.me\/5599999999999.*mailto:suporte@example\.org/s);
  assert.match(html, /href="\/termos".*href="\/privacidade"/s);
});

test('a busca local ignora acentos e combina termos do assunto e da resposta, mesmo sem mostrar a lista inteira', () => {
  function filtrar(termo) {
    const { ListaAjuda } = carregar('src/app/(publico)/ajuda/lista-ajuda.tsx', { 'next/navigation': {},
      react: { ...React, useState: () => React.useState(termo) },
    });
    return renderToStaticMarkup(React.createElement(ListaAjuda, dados));
  }
  const escopo = filtrar('produto SEGURANCA');
  assert.match(escopo, /1 resposta encontrada/);
  assert.match(escopo, /aria-label="Limpar busca na Ajuda"/);
  assert.equal(escopo.match(/<details[^>]* open=/g)?.length, 2);
  assert.doesNotMatch(escopo, /Assunto indisponível|Como anunciar/);
  assert.match(filtrar('produto'), /1 resposta encontrada/);
  assert.match(filtrar('inexistente'), /Nenhuma resposta encontrada.*Ver todos os assuntos/s);
});

test('sem perguntas a pessoa ainda pode tentar de novo ou procurar a equipe', async () => {
  const html = await ajuda({ categorias: [], perguntas: [] });
  assert.match(html, /A Ajuda está indisponível.*Tentar de novo.*mailto:suporte@example\.org/s);
});
