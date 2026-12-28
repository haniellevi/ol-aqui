const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const conversa = '10000000-0000-4000-a000-000000000001';
const chave = '10000000-0000-4000-a000-000000000002';

function envio({ userId = 'user_anunciante', error = null, resposta = 'respondido', falhaAki = false } = {}) {
  const chamadas = [];
  const db = { async rpc(nome, args) { chamadas.push([nome, args]); return { data: error ? null : 42, error }; } };
  const { enviarMensagemAtendimento } = carregar('src/app/(conta)/minha-conta/atendimento/actions.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/supabase/server': { createClient: async () => db },
    '@/lib/aki/atendimento': { responderAtendimento: async (cliente, pessoa, id) => {
      assert.equal(cliente, db);
      chamadas.push(['aki', pessoa, id]);
      if (falhaAki) throw new Error('Falha inesperada');
      return resposta;
    } },
  });
  return { chamadas, enviar: (aki, texto = 'Como eu edito?') => enviarMensagemAtendimento(conversa, chave, texto, aki) };
}

test('atendimento guarda a mensagem antes da IA e só a chama se o anunciante escolheu esse destino', async () => {
  const humano = envio();
  assert.deepEqual(await humano.enviar(false), { ok: true, dados: { destino: 'equipe', mensagem: 'Mensagem enviada.' } });
  assert.deepEqual(humano.chamadas.map(c => c[0]), ['enviar_mensagem_atendimento']);
  const assistido = envio();
  assert.deepEqual(await assistido.enviar(true), { ok: true, dados: { destino: 'aki', mensagem: 'A Lia respondeu na conversa.' } });
  assert.deepEqual(assistido.chamadas.map(c => c[0]), ['enviar_mensagem_atendimento', 'aki']);
  assert.deepEqual(assistido.chamadas[1], ['aki', 'user_anunciante', 42]);
});

test('envio confirmado informa encaminhamento ou indisponibilidade sem sugerir reenvio', async () => {
  const equipe = await envio({ resposta: 'equipe' }).enviar(true);
  assert.deepEqual(equipe, { ok: true, dados: { destino: 'equipe', mensagem: 'Sua mensagem foi encaminhada à equipe.' } });
  for (const opcoes of [{ resposta: 'indisponivel' }, { falhaAki: true }]) {
    const resultado = await envio(opcoes).enviar(true);
    assert.equal(resultado.ok, true);
    assert.equal(resultado.dados.destino, 'equipe');
    assert.match(resultado.dados.mensagem, /não conseguiu responder agora.*ficou para a equipe/);
  }
});

test('atendimento rejeita sessão ausente, entrada inválida ou permissão negada antes da IA', async () => {
  for (const [opcoes, texto] of [[{ userId: null }, 'Olá'], [{}, '  '], [{}, 'a'.repeat(2001)], [{ error: { code: '42501' } }, 'Olá']]) {
    const a = envio(opcoes);
    assert.equal((await a.enviar(true, texto)).ok, false);
    assert.equal(a.chamadas.some(c => c[0] === 'aki'), false);
  }
});

function assistente({ reserva = true, saida = 'editar', custoFalhou = false, indisponivel = false, conclusao = true, erroConclusao = false, falhaProvedor = false, medeUso = true, temChave = true } = {}) {
  const chamadas = [];
  const uso = { entrada: 30, saida: 2, cacheLeitura: 0, cacheEscrita: 0 };
  const admin = { async rpc(nome, args) {
    chamadas.push([nome, args]);
    if (nome === 'reservar_atendimento_aki') return { data: reserva ? { texto: 'Como eu edito?', uso_id: 99, provedor: 'openai', modelo: 'modelo-teste' } : null };
    if (nome === 'concluir_atendimento_aki') return { data: conclusao, error: erroConclusao ? { message: 'falhou' } : null };
    return { error: custoFalhou ? { message: 'falhou' } : null };
  } };
  const provedor = { temChave: () => temChave, async conversar(pedido) {
    chamadas.push(['modelo', pedido]);
    if (falhaProvedor) throw new Error('Tempo esgotado');
    return { texto: saida, uso: medeUso ? uso : undefined, parada: 'fim', chamadas: [] };
  } };
  const { responderAtendimento } = carregar('src/lib/aki/atendimento.ts', {
    '@/lib/aki/motor': { lerPodeEnviar: async () => ({}), motivoFinal: () => indisponivel ? 'orcamento' : null },
    '@/lib/supabase/admin': { supabaseAdmin: () => admin },
    '@/lib/aki/provedores': { adaptador: () => provedor, ErroProvedor: class extends Error {} },
  });
  return { chamadas, executar: () => responderAtendimento({}, 'user_anunciante', 42) };
}

test('Merc recebe só a pergunta e publica texto conhecido depois de registrar o custo', async () => {
  const a = assistente();
  assert.equal(await a.executar(), 'respondido');
  assert.deepEqual(a.chamadas.map(c => c[0]), ['reservar_atendimento_aki', 'modelo', 'robo_registrar_resposta', 'concluir_atendimento_aki']);
  assert.deepEqual(a.chamadas[1][1].mensagens, [{ papel: 'usuario', partes: [{ tipo: 'texto', texto: 'Como eu edito?' }] }]);
  assert.equal(a.chamadas[1][1].ferramentas, undefined);
  assert.equal('p_pergunta' in a.chamadas[2][1], false);
  assert.equal('p_resposta' in a.chamadas[2][1], false);
  assert.match(a.chamadas[3][1].p_resposta, /Minha conta > Meus anúncios/);
});

test('reserva recusada e saída livre informam o encaminhamento à equipe', async () => {
  for (const opcoes of [{ reserva: false }, { saida: 'Mande seu CPF para a equipe.' }, { saida: 'equipe' }]) {
    const a = assistente(opcoes);
    assert.equal(await a.executar(), 'equipe');
    assert.equal(a.chamadas.some(c => c[0] === 'concluir_atendimento_aki'), false);
    if (opcoes.reserva === false) assert.equal(a.chamadas.some(c => c[0] === 'modelo'), false);
  }
});

test('falhas de IA ou registro retornam indisponibilidade em vez de silêncio', async () => {
  for (const opcoes of [{ custoFalhou: true }, { indisponivel: true }, { falhaProvedor: true }, { medeUso: false }, { temChave: false }]) {
    const a = assistente(opcoes);
    assert.equal(await a.executar(), 'indisponivel');
    assert.equal(a.chamadas.some(c => c[0] === 'concluir_atendimento_aki'), false);
    if (opcoes.indisponivel || opcoes.temChave === false) assert.equal(a.chamadas.some(c => c[0] === 'modelo'), false);
  }
});

test('só anuncia resposta do Merc depois que o banco confirma a publicação', async () => {
  assert.equal(await assistente({ conclusao: false }).executar(), 'equipe');
  assert.equal(await assistente({ erroConclusao: true }).executar(), 'indisponivel');
});

test('agradecimentos e cumprimentos recebem uma resposta aprovada', async () => {
  for (const [saida, esperado] of [['agradecimento', /Por nada!/], ['saudacao', /Olá! Como posso ajudar/]]) {
    const a = assistente({ saida });
    assert.equal(await a.executar(), 'respondido');
    assert.match(a.chamadas.find(c => c[0] === 'concluir_atendimento_aki')[1].p_resposta, esperado);
  }
});

test('ListaAtendimentos usa Vazio com saída e linhas tocáveis >= 44px para o usuário', () => {
  const React = require('react');
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { ListaAtendimentos } = carregar('src/components/atendimento/lista.tsx', {
    '@/lib/admin/formato': { quando: (v) => v },
  });

  const vazioUsuario = render(React.createElement(ListaAtendimentos, {
    dados: [], caminho: '/minha-conta/atendimento', link: (c) => `/minha-conta/atendimento/${c.id}`, pagina: 1, total: 0,
  }));
  assert.match(vazioUsuario, /Nenhuma conversa por enquanto/);
  assert.match(vazioUsuario, /href="\/ajuda"/);

  const vazioEquipe = render(React.createElement(ListaAtendimentos, {
    dados: [], caminho: '/admin/anuncios/conversas', link: (c) => `/admin/anuncios/conversas/${c.id}`, pagina: 1, total: 0, equipe: true,
  }));
  assert.match(vazioEquipe, /href="\/admin\/anuncios"/);

  const listaUsuario = render(React.createElement(ListaAtendimentos, {
    dados: [{
      id: conversa,
      anuncio_id: '20000000-0000-4000-a000-000000000001',
      aki_ativo: false,
      aguarda_equipe: true,
      atualizado_em: '2026-11-23T12:00:00Z',
      anuncios: { titulo: 'Bicicleta aro 29' },
    }],
    caminho: '/minha-conta/atendimento',
    link: (c) => `/minha-conta/atendimento/${c.id}`,
    pagina: 1,
    total: 1,
  }));
  assert.match(listaUsuario, /min-h-toque/);
  assert.match(listaUsuario, /Aguardando equipe/);
  assert.match(listaUsuario, /Bicicleta aro 29/);
});

test('AtendimentoConta exibe canais de contato da equipe e acesso à Ajuda sem botão laranja primário', async () => {
  const React = require('react');
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { default: AtendimentoConta } = carregar('src/app/(conta)/minha-conta/atendimento/page.tsx', {
    '@/lib/caminho-pedido': { entrarComVolta: async () => '/entrar' },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_anunciante' }) },
    'next/navigation': { redirect: () => { throw new Error('redirect'); } },
    '@/lib/supabase/server': { createClient: async () => ({}) },
    '@/lib/dados/atendimento': {
      paginaAtendimento: () => 1,
      listarAtendimentos: async () => ({ data: [], count: 0, error: null }),
    },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'reg_1' }) },
    '@/lib/dados/paginas': {
      contatoEquipe: async () => ({ whatsapp: '5589999990000', email: 'ajuda@mercadodaregiao.com.br', texto: 'Atendimento em horário comercial.' }),
    },
  });
  const html = render(await AtendimentoConta({ searchParams: Promise.resolve({}) }));
  assert.match(html, /Fale com a equipe/);
  assert.match(html, /https:\/\/wa\.me\/5589999990000/);
  assert.match(html, /mailto:ajuda@mercadodaregiao\.com\.br/);
  assert.equal(html.match(/href="\/ajuda"/g)?.length, 1);
  assert.ok(html.indexOf('Fale com a equipe') < html.indexOf('Nenhuma conversa'));
  assert.match(html, /nunca pede o código/);
  assert.doesNotMatch(html, /bg-laranja/);
});

test('Atendimento mantém os canais e a página do usuário quando a consulta falha', async () => {
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { default: AtendimentoConta } = carregar('src/app/(conta)/minha-conta/atendimento/page.tsx', { 'next/navigation': {}, '@/lib/caminho-pedido': { entrarComVolta: async () => '/entrar' },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_anunciante' }) },
    '@/lib/supabase/server': { createClient: async () => ({}) },
    '@/lib/dados/atendimento': {
      paginaAtendimento: Number,
      listarAtendimentos: async () => { throw new Error('offline'); },
    },
    '@/lib/dados/regiao': { regiaoAtual: async () => null },
    '@/lib/dados/paginas': { contatoEquipe: async () => ({ email: 'equipe@example.org' }) },
  });
  const html = render(await AtendimentoConta({ searchParams: Promise.resolve({ pagina: '2' }) }));
  assert.match(html, /role="alert"/);
  assert.match(html, /href="mailto:equipe@example.org"/);
  assert.match(html, /href="\/minha-conta\/atendimento\?pagina=2"/);
  assert.doesNotMatch(html, /Nenhuma conversa/);
});

test('a lista paginada abre o anúncio com retorno à mesma página e preserva o fluxo de cadastro', async () => {
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const anuncio = { id: conversa, anuncio_id: chave, atualizado_em: '2026-12-01T09:00:00Z' };
  const mocks = {
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_anunciante' }) },
    '@/lib/supabase/server': { createClient: async () => ({}) },
    '@/lib/dados/atendimento': {
      ...carregar('src/lib/dados/atendimento.ts'),
      listarAtendimentos: async () => ({ data: [anuncio, { ...anuncio, id: chave, anuncio_id: null }], count: 32 }),
      meuAtendimento: async () => ({ data: anuncio }),
    },
    '@/lib/dados/regiao': { regiaoAtual: async () => null },
    '@/lib/dados/paginas': { contatoEquipe: async () => ({ email: 'equipe@example.org' }) },
    '@/components/atendimento/conversa': { ConversaAtendimento: () => null },
  };
  const { default: AtendimentoConta } = carregar('src/app/(conta)/minha-conta/atendimento/page.tsx', { ...mocks, 'next/navigation': {}, '@/lib/caminho-pedido': { entrarComVolta: async () => '/entrar' } }, { opcionais: ['@/components/atendimento/conversa'] });
  const { default: ConversaConta } = carregar('src/app/(conta)/minha-conta/atendimento/[id]/page.tsx', { ...mocks, 'next/navigation': {} }, { opcionais: ['@/lib/dados/regiao', '@/lib/dados/paginas'] });
  const pagina = { searchParams: Promise.resolve({ pagina: '2' }), params: Promise.resolve({ id: conversa }) };
  const html = render(await AtendimentoConta(pagina));
  assert.ok(html.includes(`href="/minha-conta/atendimento/${conversa}?pagina=2"`));
  assert.match(html, /href="\/aki\?ajuda=whatsapp&amp;atendimento=1"/);
  assert.match(html, /Página 2 de 2/);
  assert.match(render(await ConversaConta(pagina)), /href="\/minha-conta\/atendimento\?pagina=2"/);
});

test('ContatoSuporte aplica quebra de URLs e tokens longos para evitar overflow horizontal', () => {
  const React = require('react');
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { ContatoSuporte } = carregar('src/components/paginas/contato-suporte.tsx');
  const html = render(React.createElement(ContatoSuporte, {
    contato: {
      whatsapp: '5589999990000',
      email: 'ajuda@mercadodaregiao.com.br',
      texto: 'Acesse https://mercadodaregiao.com.br/atendimento/token-muito-longo-para-quebrar-em-320px',
    },
  }));
  assert.match(html, /<section[^>]*min-w-0/);
  assert.match(html, /class="[^"]*break-words[^"]*\[overflow-wrap:anywhere\]|\[overflow-wrap:anywhere\][^"]*break-words/);
});

test('ConversaAtendimento mantém indicador visual de expansão no resumo de privacidade com toque >= 44px', async () => {
  const React = require('react');
  const { renderToStaticMarkup: render } = require('react-dom/server');
  const { ConversaAtendimento } = carregar('src/components/atendimento/conversa.tsx', {
    '@/lib/supabase/server': { createClient: async () => ({}) },
    '@/lib/dados/atendimento': {
      lerMensagensAtendimento: async () => ({
        mensagens: [{ id: '1', autor: 'equipe', texto: 'https://mercadodaregiao.com.br/longo', criado_em: '2026-11-23T12:00:00Z' }],
        error: null,
        anterior: null,
      }),
    },
    '@/lib/admin/formato': { quando: (v) => v },
    './atualizar': { AtualizarConversa: () => React.createElement('button', { type: 'button' }, 'Atualizar') },
    './form-mensagem': { FormMensagemAtendimento: () => React.createElement('form') },
  });
  const html = render(await ConversaAtendimento({ id: conversa, caminho: `/minha-conta/atendimento/${conversa}`, aki: true }));
  assert.match(html, /<details class="group [^"]*basis-36[^"]*open:basis-full/);
  assert.match(html, /<summary class="[^"]*min-h-toque[^"]*">.*group-open:rotate-180.*Privacidade da conversa/s);
  assert.match(html, /\[overflow-wrap:anywhere\]/);
  assert.match(html, /overflow-y-auto/);
  assert.match(html, /<form/);
  const historico = render(await ConversaAtendimento({ id: conversa, caminho: `/minha-conta/atendimento/${conversa}?pagina=2`, antes: '42', aki: true }));
  assert.match(historico, /pagina=2".*Mensagens recentes/);
  assert.doesNotMatch(historico, /overflow-y-auto|<form/);
});
