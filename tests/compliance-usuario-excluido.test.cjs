const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const c = '00000000-0000-4000-b000-000000000456';
const conta = 'user_ficticio_excluido';
const agora = '2026-12-27T14:30:00Z';
const motivo = 'Ofício fictício';

const dadosDeContaExcluida = {
  usuario_id: conta,
  perfil: null,
  perfil_apagado: { apagado_em: agora, apagado_por: 'admin_ficticio', dados: { id: conta, nome: 'Exemplo' } },
  aceites: [], lojas: [], lojas_apagadas: [], anuncios: [], anuncios_apagados: [],
  desde: agora, meses_historico: 3, historico_limite: 1, historico: [],
};

test('o cadastro de conta excluída diz Usuário excluído, não Conta apagada', () => {
  const { DadosConta } = carregar('src/app/admin/compliance/dados-conta.tsx');
  const html = renderToStaticMarkup(DadosConta({ d: dadosDeContaExcluida }));
  assert.match(html, /Usuário excluído em/);
  assert.match(html, /Cadastro do usuário excluído/);
  assert.doesNotMatch(html, /Conta apagada/);
});

test('o resultado da busca diz Usuário excluído para quem foi excluído', async () => {
  const supabase = { rpc: async () => ({ data: [] }) };
  const resultado = { id: conta, titulo: 'Fictício', tipo: 'conta_apagada', usuario_id: conta, detalhe: null };
  const pagina = carregar('src/app/admin/compliance/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase, userId: 'admin' }) },
    '@/lib/admin/equipe': { ipDoNavegador: async () => null },
    '@/lib/dados/equipe': { emailsDaConta: async () => [] },
    '@/lib/dados/compliance': {
      registrarEntrada: async () => true,
      lerConsulta: async () => ({ id: c, motivo, vence_em: agora }),
      buscarCompliance: async () => ({ ok: true, dados: [resultado] }),
      dadosDaConta: async () => ({ ok: false, erro: 'Acesso negado.' }),
      lerRelatorio: async () => ({ ok: false, erro: 'Acesso negado.' }),
    },
    'next/link': { default: () => null },
    'next/navigation': { useRouter: () => ({}) },
    './actions': { abrirConsulta: async () => null, pedirRelatorio: async () => null },
    './retencoes-actions': { registrarRetencao: async () => null },
  }).default;
  const html = renderToStaticMarkup(await pagina({ params: { c, q: 'Fictício' }, searchParams: { c, q: 'Fictício' } }));
  assert.match(html, /Usuário excluído/);
  assert.doesNotMatch(html, /Conta apagada/);
});
