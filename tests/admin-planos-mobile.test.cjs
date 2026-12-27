const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const planos = [
  { codigo: 'vitrine', nome: 'Vitrine do bairro', preco_centavos: 2750, periodo_dias: 15, acesso_radar: true, ativo: true, limite_anuncios: 1, publico: 'pj' },
  { codigo: 'promocional', nome: 'Benefício interno', acesso_radar: false, limite_anuncios: 0 },
];
const campanhas = [
  { id: 'a', codigo: 'LOJA-ATIVA', ativo: true, duracao_dias: 1, valido_ate: null },
  { id: 'b', codigo: 'ANTIGO', ativo: true, duracao_dias: 14, valido_ate: '2025-01-01T03:00:00Z' },
  { id: 'c', codigo: 'PAUSA', ativo: false, duracao_dias: 20, valido_ate: null },
];

async function renderizar({ aba, master = true, falha, vazio } = {}) {
  const consultas = [];
  const supabase = {
    from(tabela) {
      consultas.push(tabela);
      return {
        select() {
          if (tabela === 'campanhas_gratuidade') return Promise.resolve({ data: [], error: falha === tabela ? { message: 'Erro interno' } : null });
          return this;
        },
        async order() {
          if (falha === tabela) return { data: null, error: { message: 'Erro interno' } };
          return { data: vazio ? [] : tabela === 'planos' ? planos : tabela === 'microrregioes' ? [{ id: 'r', nome: 'Corrente', ativa: true }] : campanhas, error: null };
        },
      };
    },
  };
  const acao = async () => null;
  const { default: Pagina } = carregar('src/app/admin/planos/page.tsx', { 'next/cache': {},
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase }), eSuperAdmin: async () => master },
    './actions': { salvarPlano: acao, criarPlano: acao, salvarPromocional: acao },
    './voucher-actions': { salvarVoucher: acao },
  });
  const html = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve({ aba }) }));
  return { html, consultas };
}

test('planos mostram preço, período e limite antes da edição e dispensam a consulta de cupons', async () => {
  const { html, consultas } = await renderizar();
  assert.deepEqual(consultas, ['planos']);
  assert.match(html, /href="\/admin\/planos\?aba=cupons"/);
  assert.match(html, /Vitrine do bairro.*27,50.*15 dias.*1 anúncio · Com Radar.*<\/summary>/);
  assert.doesNotMatch(html, /Benefício interno|LOJA-ATIVA|<details[^>]* open(?:=|>|\s)/);
});

test('administrador comum não consulta campanhas nem recebe o editor promocional pelo link direto', async () => {
  const { html, consultas } = await renderizar({ aba: 'cupons', master: false });
  assert.deepEqual(consultas, ['planos']);
  assert.match(html, /Vitrine do bairro/);
  assert.doesNotMatch(html, /cupons|Benefício interno|LOJA-ATIVA/i);
});

test('cupons distinguem duração, prazo de ativação em São Paulo e situação da campanha', async () => {
  const { html, consultas } = await renderizar({ aba: 'cupons' });
  assert.deepEqual(consultas, ['planos', 'voucher_campanhas']);
  assert.match(html, /Benefício interno/);
  assert.match(html, /LOJA-ATIVA.*?>Ativo<.*?1 dia de acesso · Sem vencimento/);
  assert.match(html, /ANTIGO.*?>Vencido<.*?14 dias de acesso · Venceu em 31\/12\/2024/);
  assert.match(html, /PAUSA.*?>Inativo</);
  assert.doesNotMatch(html, /Vitrine do bairro|<details[^>]* open(?:=|>|\s)/);
  const ids = Array.from(html.matchAll(/ id="([^"]+)"/g), m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('falhas de consulta preservam a parte disponível e oferecem uma nova tentativa na aba correta', async () => {
  const { html: cupons } = await renderizar({ aba: 'cupons', falha: 'voucher_campanhas' });
  assert.match(cupons, /Benefício interno/);
  assert.match(cupons, /role="alert".*href="\/admin\/planos\?aba=cupons".*Tentar novamente/);
  assert.doesNotMatch(cupons, /Erro interno|Nenhum cupom/);
  const { html: recursos } = await renderizar({ aba: 'cupons', falha: 'planos' });
  assert.match(recursos, /role="alert".*LOJA-ATIVA/);
  assert.doesNotMatch(recursos, /Salvar recursos/);
  const { html } = await renderizar({ falha: 'planos' });
  assert.match(html, /role="alert".*href="\/admin\/planos".*Tentar novamente/);
  assert.doesNotMatch(html, /Novo plano|Nenhum plano/);
});

test('lista vazia mantém a entrada de cadastro e não indica indisponibilidade', async () => {
  for (const aba of ['planos', 'cupons']) {
    const { html } = await renderizar({ aba, vazio: true });
    assert.match(html, aba === 'planos' ? /Novo plano.*Nenhum plano cadastrado/ : /Novo cupom.*Nenhum cupom cadastrado/);
    assert.doesNotMatch(html, /role="alert"/);
  }
});

test('gratuidade é restrita ao administrador principal e só consulta a praça ao abrir a aba', async () => {
  const comum = await renderizar({ aba: 'gratuidade', master: false });
  assert.deepEqual(comum.consultas, ['planos']);
  assert.doesNotMatch(comum.html, /Gratuidade/);
  const master = await renderizar({ aba: 'gratuidade', vazio: true });
  assert.deepEqual(master.consultas, ['planos', 'microrregioes', 'campanhas_gratuidade']);
  assert.match(master.html, /Gratuidade por região.*Escolha a região/);
  assert.doesNotMatch(master.html, /Aplicar gratuidade/);
  const falha = await renderizar({ aba: 'gratuidade', falha: 'campanhas_gratuidade' });
  assert.match(falha.html, /Não foi possível consultar a gratuidade/);
  assert.doesNotMatch(falha.html, /Erro interno/);
});
