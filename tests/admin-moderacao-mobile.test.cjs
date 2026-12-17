const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = '91000000-0000-4100-8000-000000000001';
const data = '2026-12-16T18:00:00Z';
const acao = async () => assert.fail('Visualizar a fila não pode executar ações');

function ambiente(papel, tabelas, erros = []) {
  const ler = nome => erros.includes(nome) ? { error: {}, data: null } : { data: tabelas[nome] ?? [], error: null };
  const supabase = {
    rpc: async nome => ler(nome),
    from(nome) {
      const q = { select: () => q, eq: () => q, neq: () => q, order: () => q, limit: () => q, then: f => f(ler(nome)) };
      return q;
    },
  };
  return {
    '@/lib/admin/equipe': { exigirTela: async tela => {
      assert.equal(tela, 'moderacao');
      return { supabase, papel };
    } },
    './actions': {
      decidirAnuncio: acao, decidirPedido: acao, resolverDenuncia: acao,
      tirarFotoBanner: acao, moderarRadar: acao,
    },
    './radar-moderacao': { RadarModeracao: () => null },
  };
}

async function fila(...dados) {
  const page = carregar('src/app/admin/moderacao/page.tsx', ambiente(...dados)).default;
  return renderToStaticMarkup(await page({ searchParams: Promise.resolve({}) }));
}

test('Moderação separa denúncias por tipo e mantém os motivos junto do conteúdo certo antes de decidir', async () => {
  const denuncia = { alvo_id: id, motivo: 'golpe', criado_em: data };
  const dados = {
    anuncios: [{ id, titulo: 'Título', motivo_analise: 'Revisar título', descricao: 'Descrição inteira' }],
    radar_pedidos: [{ id, titulo: 'Pedido' }],
    denuncias: [
      { ...denuncia, id: 'a', alvo_tipo: 'anuncio', detalhes: 'Sobre o anúncio' },
      { ...denuncia, id: 'p', alvo_tipo: 'pedido', detalhes: 'Sobre o pedido' },
      { ...denuncia, id: 'c', alvo_tipo: 'conversa', detalhes: 'Sobre a conversa' },
    ],
    moderacao_ia_ligada: true,
  };
  const html = await fila('administrador', dados);
  for (const trecho of ['Sobre o anúncio', 'Sobre o pedido', 'Sobre a conversa']) {
    assert.equal(html.split(trecho).length, 2);
  }
  assert.match(html, /Revisar título.*Sobre o anúncio.*<summary[^>]*>Revisar anúncio.*Descrição inteira.*Aprovar/s);
  assert.match(html, /Sobre o pedido.*<summary[^>]*>Revisar pedido.*Sobre a conversa.*Ler conversa/s);
  assert.match(html, /Congelar anúncio/);
  assert.doesNotMatch(await fila('moderador', dados), /Congelar anúncio|Revisão jurídica/);
});

test('Moderação não mostra fila vazia nem análise desligada por falha de consulta', async () => {
  const html = await fila('moderador', {}, ['anuncios', 'moderacao_ia_ligada']);
  assert.match(html, /role="alert".*Tentar de novo/s);
  assert.match(html, /Análise automática indisponível/);
  assert.doesNotMatch(html, /Nada esperando revisão|Análise automática desligada/);
});

test('Radar mantém retorno, motivo e confirmação de remoção separados da ação reversível', async () => {
  const mocks = ambiente('moderador', {
    radar_pedidos: [{ id, titulo: 'Teste de pedido', total_propostas: 1, status: 'aberto' }],
    radar_propostas: [{ id, status: 'oculta', moderado_motivo: 'Fora do tema' }],
  });
  const { RadarModeracao } = carregar('src/app/admin/moderacao/radar-moderacao.tsx', mocks);
  const html = renderToStaticMarkup(await RadarModeracao({ erro: 'Mensagem do Radar' }));
  assert.match(html, /id="radar".*role="alert".*Mensagem do Radar.*<details/s);
  assert.match(html, /1 proposta · aberto.*Ocultar.*<details>.*apaga também as propostas/s);
  assert.match(html, /Fora do tema.*Devolver ao ar.*<details>.*Não dá para desfazer/s);
  assert.equal((html.match(/name="confirmar_remover"/g) ?? []).length, 2);
  assert.equal((html.match(/name="motivo"/g) ?? []).length, 2);
});
