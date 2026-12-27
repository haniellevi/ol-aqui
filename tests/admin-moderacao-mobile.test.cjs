const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = '91000000-0000-4100-8000-000000000001';
const data = '2026-12-16T18:00:00Z';
const acao = async () => assert.fail('Visualizar a fila não pode executar ações');

function ambiente(papel, tabelas, erros = [], consultas = {}) {
  const ler = nome => erros.includes(nome) ? { error: {}, data: null } : { data: tabelas[nome] ?? [], error: null };
  const supabase = {
    rpc: async nome => ler(nome),
    from(nome) {
      const q = { select: colunas => { consultas[nome] = colunas; return q; },
        eq: () => q, neq: () => q, order: () => q, limit: () => q, then: f => f(ler(nome)) };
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
      decidirAnuncioNaFila: acao, decidirPedidoNaFila: acao, resolverDenunciaNaFila: acao,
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
  assert.match(html, /3 denúncias abertas/);
  const [anuncios, pedidos, soltas] = html.split(/<h2 id="(?:anuncios|pedidos|denuncias)"/).slice(1);
  assert.match(anuncios, /Título.*1 denúncia · Golpe.*Revisar.*<\/summary>.*Revisar título.*Sobre o anúncio.*Descrição inteira.*Aprovar/s);
  assert.match(pedidos, /Pedido.*1 denúncia · Golpe.*Revisar.*<\/summary>.*Sobre o pedido.*Aprovar/s);
  assert.match(soltas, /Outras denúncias \(1\).*Golpe · Conversa.*<\/summary>.*Sobre a conversa.*leitura fica registrada.*Ler conversa.*Procede/s);
  assert.match(html, /Congelar anúncio/);
  assert.doesNotMatch(await fila('moderador', dados), /Congelar anúncio|Revisão jurídica/);
});

test('Denúncias repetidas mostram a quantidade e cada motivo, sem esconder os relatos de quem decide', async () => {
  const dados = {
    anuncios: [{ id, titulo: 'Mercadoria' }],
    denuncias: ['golpe', 'golpe', 'falso'].map((motivo, i) => ({
      id: String(i), motivo, alvo_tipo: 'anuncio', alvo_id: id, detalhes: 'Relato ' + i, criado_em: data,
    })),
  };
  const html = await fila('moderador', dados);
  assert.match(html, /3 denúncias · Golpe, Anúncio falso.*<\/summary>.*Relato 0.*Relato 1.*Relato 2.*decisão vale para todas.*Recusar/s);
  assert.doesNotMatch(html, /Outras denúncias|<details[^>]* open[=> ]/);
});

test('a fila vincula a decisão à versão lida e só exige motivo para a recusa administrativa', async () => {
  const consultas = {};
  const atualizado = '2026-12-20T11:30:07.123456+00:00';
  const dados = { anuncios: [{ id, titulo: 'Mercadoria', atualizado_em: atualizado }] };
  const html = await fila('administrador', dados, [], consultas);
  assert.match(consultas.anuncios, /atualizado_em/);
  assert.ok(html.includes(`name="atualizado" value="${atualizado}"`));
  assert.match(html, /<textarea[^>]*required=""/);
  assert.match(html, /<button[^>]*formNoValidate=""[^>]*>Aprovar<\/button>/i);
  for (const decisao of ['aprovar', 'recusar', 'congelar']) assert.ok(html.includes(`data-decisao="${decisao}"`));
  assert.doesNotMatch(html, /<button[^>]*formNoValidate=""[^>]*>Recusar<\/button>/i);
  const moderador = await fila('moderador', dados);
  assert.doesNotMatch(moderador, /name="atualizado"|<textarea[^>]*required=""/);
});

test('A decisão sobre uma denúncia avulsa fica dentro da revisão e o link da ficha respeita o papel', async () => {
  const dados = { denuncias: [{ id: 'a', alvo_tipo: 'anuncio', alvo_id: id, motivo: 'golpe', criado_em: data }] };
  const html = await fila('administrador', dados);
  assert.match(html, /<details[^>]*>\s*<summary.*Golpe · Anúncio.*<\/summary>.*Sem detalhes adicionais.*Ver anúncio.*Procede.*Não procede.*<\/details>/s);
  assert.ok(html.includes('href="/admin/anuncios/' + id + '"'));
  assert.doesNotMatch(await fila('moderador', dados), /href="\/admin\/anuncios/);
});

test('Moderação não mostra fila vazia nem análise desligada por falha de consulta', async () => {
  const html = await fila('moderador', {}, ['anuncios', 'moderacao_ia_ligada']);
  assert.match(html, /role="alert".*Tentar de novo/s);
  assert.match(html, /Análise automática indisponível/);
  assert.doesNotMatch(html, /Sem denúncias ou itens em análise|Análise automática desligada/);
});

test('A lista de banners recentes é independente da fila de denúncias', async () => {
  const html = await fila('moderador', {}, ['banners_para_moderacao']);
  assert.match(html, /Sem denúncias ou itens em análise/);
  assert.match(html, /role="alert".*banners das lojas.*Tentar de novo/s);
  assert.doesNotMatch(html, /carregar toda a fila/);
});

test('Radar mantém retorno, motivo e confirmação de remoção separados da ação reversível', async () => {
  const mocks = ambiente('moderador', {
    radar_pedidos: [{ id, titulo: 'Teste de pedido', cidade: 'Corrente', criado_em: data, total_propostas: 1, status: 'aberto' }],
    radar_propostas: [{ id, status: 'oculta', moderado_motivo: 'Fora do tema' }],
  });
  const { RadarModeracao } = carregar('src/app/admin/moderacao/radar-moderacao.tsx', mocks, { opcionais: ['./radar-moderacao'] });
  const html = renderToStaticMarkup(await RadarModeracao({ erro: 'Mensagem do Radar' }));
  assert.match(html, /id="radar".*role="alert".*Mensagem do Radar.*<details/s);
  assert.match(html, /@container\/revisao[^>]*>\s*<summary[^>]*@max-2xs\/revisao:flex-col/);
  assert.match(html, /Corrente · <time[^>]*>16\/12\/2026, 15:00<\/time>.*Revisar/s);
  assert.match(html, /1 proposta · aberto.*Ocultar.*<details>.*apaga também as propostas/s);
  assert.match(html, /Fora do tema.*Devolver ao ar.*<details>.*Não dá para desfazer/s);
  assert.equal((html.match(/name="confirmar_remover"/g) ?? []).length, 2);
  assert.equal((html.match(/name="motivo"/g) ?? []).length, 2);
});

test('Radar busca o pedido da proposta pela chave certa e reconhece a retirada pela loja', async () => {
  const consultas = {};
  const mocks = ambiente('administrador', {
    radar_propostas: [{ id, status: 'retirada', radar_pedidos: { titulo: 'Pedido associado' } }],
  }, [], consultas);
  const { RadarModeracao } = carregar('src/app/admin/moderacao/radar-moderacao.tsx', mocks, { opcionais: ['./radar-moderacao'] });
  const html = renderToStaticMarkup(await RadarModeracao({}));
  assert.match(consultas.radar_propostas, /radar_pedidos!radar_propostas_pedido_id_fkey\(titulo\)/);
  assert.match(html, /Pedido associado.*retirada pela loja.*Remover de vez.*name="confirmar_remover"/s);
  assert.doesNotMatch(html, /no ar|Ocultar|Devolver ao ar/);
});

test('Se as propostas falham, a moderação conserva os pedidos e o caminho para tentar de novo', async () => {
  const mocks = ambiente('moderador', {
    radar_pedidos: [{ id, titulo: 'Pedido disponível', status: 'aberto', total_propostas: 1 }],
  }, ['radar_propostas']);
  const { RadarModeracao } = carregar('src/app/admin/moderacao/radar-moderacao.tsx', mocks, { opcionais: ['./radar-moderacao'] });
  const html = renderToStaticMarkup(await RadarModeracao({}));
  assert.match(html, /role="alert".*Não foi possível carregar as propostas.*#radar.*Tentar de novo.*Pedido disponível/s);
  assert.doesNotMatch(html, /Sem pedidos ou propostas/);
});

test('Conversa denunciada preserva o aviso de leitura e a volta à fila, inclusive sem mensagens', async () => {
  for (const resposta of [
    { ok: false, erro: 'Leitura indisponível' },
    { ok: true, mensagens: [] },
    { ok: true, mensagens: [{ id, tipo: 'texto', lado: 'loja', texto: 'Uma mensagem', criado_em: data }] },
  ]) {
    const mocks = ambiente('moderador', {});
    mocks['@/lib/dados/conversas'] = { lerConversaAdmin: async () => resposta };
    const pagina = carregar('src/app/admin/conversas/[id]/page.tsx', mocks, { opcionais: ['./actions', './radar-moderacao'] }).default;
    const html = renderToStaticMarkup(await pagina({ params: Promise.resolve({ id }) }));
    assert.match(html, /href="\/admin\/moderacao#denuncias".*min-h-toque.*Voltar às denúncias/s);
    if (resposta.ok) {
      assert.match(html, /leitura fica registrada/);
      assert.match(html, resposta.mensagens.length ? /Uma mensagem/ : /data-slot="empty"/);
    } else assert.match(html, /role="alert".*Leitura indisponível/s);
  }
});
