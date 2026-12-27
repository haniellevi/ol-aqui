// Roda como desenvolvimento local: as travas de cobrança ficam desligadas, como antes da variável MDR_AMBIENTE.
process.env.MDR_AMBIENTE = 'desenvolvimento';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createElement: h } = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const campanha = { microrregiao_id: 'regiao', inicio: '2027-01-01', fim: '2027-03-31', plano_codigo: 'loja_mais' };
const plano = { codigo: campanha.plano_codigo, nome: 'Loja Mais', publico: 'pj', preco_centavos: 9800, periodo_dias: 30,
  acesso_radar: true, propostas_radar_mes: 12, limite_anuncios: 29, recomendado: true, ativo: true };
const base = { codigo: 'basico', publico: 'pj', nome: 'Básico', preco_centavos: 0, limite_anuncios: 5, ativo: true };
const titular = { id: 'vitrine', tipo: 'loja', status: 'ativa', plano: 'basico', microrregiao_id: 'regiao' };
const perfil = { microrregiao_id: 'regiao' };
const pagamento = { id: 'b30f07db-9c0a-4b66-aefe-880540820b3b', tipo: 'assinatura', status: 'pendente',
  plano_codigo: plano.codigo, plano_nome: plano.nome, valor_centavos: 7600, criado_em: '2026-12-01' };

async function comparar(conta, { oferta = campanha, catalogo = [base, plano], visitas = [] } = {}) {
  const { default: Planos } = carregar('src/app/(publico)/planos/page.tsx', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },
    '@clerk/nextjs/server': { auth: async () => ({ userId: conta ? 'titular' : null }) },
    '@/lib/dados/loja-ativa': { lojaEscolhida: async () => null },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => conta },
    '@/lib/dados/vitrine-completa': { planosPublicos: async () => catalogo, perguntasDosPlanos: async () => [] },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'visitante', nome: 'Corrente' }) },
    '@/lib/dados/gratuidade': {
      minhaGratuidade: async () => { visitas.push('loja'); if (oferta instanceof Error) throw oferta; return oferta; },
      gratuidadeRegional: async id => { visitas.push(id); return oferta; },
    },
  });
  return render(await Planos({ searchParams: Promise.resolve({ origem: 'radar' }) }));
}

test('visitante e conta sem vitrine veem a janela regional até o último dia civil, sem promessa de prazo individual', async () => {
  const visitas = [];
  const visitante = await comparar(null, { visitas });
  assert.match(visitante, /Para lojas da região de Corrente/);
  assert.match(visitante, /Loja Mais grátis até 31 de março de 2027/);
  assert.match(visitante, /29 anúncios no ar/);
  assert.match(visitante, /verificar a loja, envie até 12 propostas por mês no Radar/);
  assert.match(visitante, /Destaques são cobrados à parte/);
  assert.match(visitante, /Ver planos e preços fora da campanha/);
  assert.match(visitante, /Entrar para começar/);
  assert.doesNotMatch(visitante, /Entrar para assinar|Recomendado|Usar cupom|90 dias/);
  const semLoja = await comparar({ perfil, vitrine: null }, { visitas });
  assert.match(semLoja, /href="\/quero-vender\/loja"/);
  assert.deepEqual(visitas, ['visitante', 'regiao']);
});

test('a oferta usa a loja do titular e não se estende à pessoa física ou a uma oferta ausente do catálogo', async () => {
  const visitas = [];
  const loja = await comparar({ perfil, vitrine: titular, plano }, { visitas });
  assert.match(loja, /Abrir Meu plano/);
  assert.doesNotMatch(loja, /plano=loja_mais|Seu plano atual/);
  const pf = await comparar({ perfil, vitrine: { tipo: 'pf' } }, { visitas });
  assert.doesNotMatch(pf, /Campanha regional|grátis até|plano=loja_mais/);
  assert.deepEqual(visitas, ['loja']);
  for (const opcoes of [{ catalogo: [base] }, { oferta: Error('offline') }]) {
    const indisponivel = await comparar({ perfil, vitrine: titular }, opcoes);
    assert.match(indisponivel, /Não foi possível confirmar a oferta/);
    assert.doesNotMatch(indisponivel, /grátis até|plano=loja_mais/);
  }
});

async function minhaConta({ oferta = campanha, vitrine = titular, verificacao = false, pedido, assinatura, cupom, consultas = [] } = {}) {
  const db = {
    rpc: async () => ({ data: [], error: null }),
    from: tabela => {
      const q = { select: () => q, eq: () => q, order: () => q, range: () => q,
        data: tabela === 'planos' ? [base, plano] : [pagamento], count: 1, error: null };
      return q;
    },
  };
  const { default: Pagina } = carregar('src/app/(conta)/minha-conta/plano/page.tsx', { '@/lib/falhas': { registrarFalha: async () => {} }, '@/lib/supabase/admin': { supabaseAdmin: () => { throw new Error('banco não usado neste teste'); } }, 'next/cache': { revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (f) => f },
    'next/navigation': { useRouter: () => ({}), unstable_rethrow: () => {} },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'titular' }) },
    '@/lib/supabase/server': { createClient: async () => db },
    '@/lib/dados/loja-ativa': { lojaEscolhida: async () => null },
    '@/lib/dados/conta': {
      meuPerfilEVitrine: async () => ({ vitrine: { ...vitrine, selo_loja_verificada: verificacao }, perfil, plano,
        limite: 29, ativos: 3, rascunhos: 0 }),
      lerAcessoPromocional: async () => cupom,
    },
    '@/lib/dados/gratuidade': { minhaGratuidade: async () => { if (oferta instanceof Error) throw oferta; return oferta; } },
    '@/lib/asaas': { asaasConfigurado: () => true, ambienteAsaas: async () => 'sandbox' },
    '@/lib/cobranca-destaque': { precisaDocumento: async () => { consultas.push('documento'); return false; } },
    '@/lib/dados/cobranca': {
      minhaAssinatura: async () => ({ vitrine_id: vitrine.id, situacao: 'gratis', ...assinatura }),
      opcoesAssinatura: async () => { consultas.push('opcoes'); return []; },
      meuPagamento: async () => pedido,
    },
    '@/lib/dados/radar': { minhaCortesiaRadar: async () => null },
    '@/components/cobranca/escolher-plano': { EscolherPlano: ({ pagamentoInicial }) => h('p', null, pagamentoInicial ? 'Cobrança emitida' : 'Nova compra') },
    './voucher-actions': { resgatarVoucher: () => null },
  });
  return render(await Pagina({ searchParams: Promise.resolve({ plano: plano.codigo, p: pedido?.id }) }));
}

test('Meu plano explica o benefício e preserva datas do plano pago e do cupom sem oferecer nova compra', async () => {
  const consultas = [];
  const html = await minhaConta({ consultas,
    assinatura: { situacao: 'ativa', plano_nome: 'Loja Base', preco_centavos: 3500, vence_em: '2027-02-04', renovar_agora: true },
    cupom: { ativado_em: '2027-01-01', vence_em: '2027-02-28' },
  });
  assert.match(html, /Grátis até 31 de março de 2027/);
  assert.match(html, /Loja Base mantém o prazo até 4 de fevereiro de 2027/);
  assert.match(html, /28 de fevereiro de 2027/);
  assert.match(html, /3 de 29 anúncios/);
  assert.match(html, /Verificar minha loja/);
  assert.match(html, /Ver pedido/);
  assert.match(html, /Descartar pedido/);
  assert.doesNotMatch(html, /Seu plano Básico terminou|Nova compra|Renovar ou trocar|Retomar pagamento/);
  assert.deepEqual(consultas, []);
});

test('resumo não confunde vencimento de contrato anterior com fim da campanha no mesmo plano', () => {
  const { resumoPlano } = carregar('src/components/conta/resumo-plano.ts');
  const conta = {
    vitrine: { plano: 'vitrine', plano_expira_em: '2026-12-20T03:00:00Z' },
    plano: { codigo: 'vitrine', nome: 'Vitrine', preco_centavos: 1000 },
    ativos: 1, limite: 5,
  };
  const antes = resumoPlano(conta, Date.parse('2026-12-19T03:00:00Z'));
  assert.equal(antes.diasRestantes, 1);
  const depois = resumoPlano(conta, Date.parse('2026-12-21T03:00:00Z'));
  assert.equal(depois.venceEm, null);
  assert.doesNotMatch(depois.linha, /termina hoje/);
});

test('link antigo só retoma cobrança emitida durante a gratuidade e preserva descarte de pedido não emitido', async () => {
  for (const emitida of [false, true]) {
    const html = await minhaConta({ verificacao: true, pedido: { ...pagamento, tem_cobranca: emitida } });
    assert.equal(html.includes('Cobrança emitida'), emitida);
    assert.equal(html.includes('A emissão está pausada'), !emitida);
    assert.doesNotMatch(html, /ainda não gerou cobrança/);
    assert.match(html, /Descartar pedido/);
    assert.match(html, /Radar: até 12 propostas por mês/);
    assert.doesNotMatch(html, /Nova compra|Verificar minha loja/);
  }
});

test('erro ou troca de campanha preserva histórico e bloqueia nova compra até confirmar o plano vigente', async () => {
  for (const oferta of [Error('offline'), { ...campanha, plano_codigo: 'outro' }]) {
    const html = await minhaConta({ oferta });
    assert.match(html, /Não foi possível confirmar a gratuidade/);
    assert.match(html, /Descartar pedido/);
    assert.doesNotMatch(html, /Nova compra|Grátis até/);
  }
  const normal = await minhaConta({ oferta: null });
  assert.match(normal, /Nova compra/);
  assert.match(normal, /Retomar pagamento/);
});
