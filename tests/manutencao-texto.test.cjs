const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// A página de manutenção é vista por visitantes (o bloco "Sou da equipe" abre para qualquer um).
// Quando o código da equipe falta, o aviso cita a hospedagem, não o nome de um fornecedor.
test('aviso de código da equipe não cita fornecedor de hospedagem', async () => {
  const pagina = carregar('src/app/manutencao/page.tsx', {
    'next/navigation': { redirect: () => {} },
    'next/image': { __esModule: true, default: () => null },
    '@/lib/manutencao': { manutencaoLigada: () => true, codigoEquipeConfigurado: () => false },
    './actions': { liberarEquipe: async () => null },
  }).default;
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({}) }));
  assert.match(html, /O código da equipe não está configurado\./);
  assert.match(html, /Na hospedagem, MANUTENCAO_CODIGO precisa ter 16 caracteres ou mais\./);
  assert.equal(/Vercel/i.test(html), false, 'o visitante vê o nome do fornecedor');
});
