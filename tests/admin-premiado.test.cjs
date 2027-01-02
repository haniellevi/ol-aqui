const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { PassThrough } = require('node:stream');
const { renderToPipeableStream, renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const REGIAO = '50000000-0000-4000-a000-000000000001';
const OUTRA = '50000000-0000-4000-a000-000000000002';
const EDICAO = '50000000-0000-4000-a000-000000000003';
const VELHA = '50000000-0000-4000-a000-000000000004';
const LOJA = '50000000-0000-4000-a000-000000000005';
const ID = '50000000-0000-4000-a000-000000000006';
const formulario = (dados) => { const f = new FormData(); for (const [k, v] of Object.entries(dados)) for (const x of [v].flat()) f.append(k, x); return f; };

const PADROES = {
  'premiado.ligado': false, 'premiado.numeros_captura': 1, 'premiado.numeros_indicou': 5, 'premiado.numeros_indicado': 2,
  'premiado.numeros_anuncio_primeiro': 5, 'premiado.numeros_anuncio_outros': 1, 'premiado.numeros_loja': 5,
  'premiado.loja_anuncios_minimo': 3, 'premiado.numeros_radar': 3, 'premiado.numeros_vendido': 1, 'premiado.vendidos_maximo': 5,
  'premiado.anuncio_dias_minimo': 7, 'premiado.dias_captura': [1, 5], 'premiado.limite_periodo': 0,
  'premiado.exigir_acao_real': false, 'premiado.indicacoes_dia_alerta': 10,
};
const ajuste = (chave, valor, regiao = null) => ({ id: `${chave}:${regiao ?? 'geral'}`, chave, valor, microrregiao_id: regiao,
  descricao: `Descrição de ${chave}`, publico: true, atualizado_em: '2027-01-01T12:00:00Z' });
const AJUSTES = Object.entries(PADROES).map(([c, v]) => ajuste(c, v));

const RESUMO = {
  edicao: { id: EDICAO, sabado: '2027-02-06', abre_em: '2027-01-02T03:00:00Z', fecha_em: '2027-02-06T03:00:00Z', status: 'aberta', aberta: true,
    premio_titulo: 'Bicicleta aro 29', premio_texto: 'Com capacete', premio_foto_url: 'https://fotos.test/bici.webp', loja: { id: LOJA, nome: 'Casa das Bikes', slug: 'casa-das-bikes', ativa: true } },
  participantes: 120, numeros: 1540, em_analise: 21, ocupados: 1600, cliques: 333, confirmados: 84, por_participante: 0.7,
  por_acao: [{ acao: 'indicou', numeros: 420, pessoas: 60 }, { acao: 'captura', numeros: 300, pessoas: 110 }],
  periodos: [{ id: EDICAO, sabado: '2027-02-06' }, { id: VELHA, sabado: '2027-01-02' }],
};
const indicacao = (mais = {}) => ({ id: ID, estado: 'em_analise', motivo: null, suspeitas: ['mesmo_aparelho', 'mesma_internet'], indicador: 'Maria das Dores', indicado: 'João Batista',
  numeros_indicador: 5, numeros_indicado: 2, fecha_em: '2027-02-06T03:00:00Z', aberta: true, criado_em: '2027-01-05T15:00:00Z', confirmado_em: '2027-01-05T16:00:00Z',
  decidido_em: null, decidido_por: null, ...mais });

// As abas são componentes que esperam o banco: só o desenho em fluxo espera por elas.
const desenhar = (arvore) => new Promise((ok, falha) => {
  const partes = [];
  const saida = new PassThrough();
  saida.on('data', (p) => partes.push(p)).on('end', () => ok(Buffer.concat(partes).toString().replaceAll('<!-- -->', '').replace(/^(<link [^>]*>)+/, '')));
  const { pipe } = renderToPipeableStream(arvore, { onAllReady: () => pipe(saida), onError: falha });
});
const semGravar = async () => assert.fail('Consulta sem gravação');
const visivel = (html) => html.replace(/<[^>]*>/g, ' ');

async function tela(busca = {}, op = {}) {
  const pedidos = [];
  const tabelas = { microrregioes: [{ id: OUTRA, nome: 'Barreiras' }, { id: REGIAO, nome: 'Corrente' }], configuracoes: AJUSTES,
    vitrines_lojas: [{ id: LOJA, nome: 'Casa das Bikes', cidade: 'Corrente' }], premiado_falhas: [], perfis: [], documentos_legais: [{ id: 'd1' }], ...op.tabelas };
  const funcoes = { admin_premiado_resumo: RESUMO, admin_premiado_indicacoes: { total: 1, itens: [indicacao()] }, ...op.funcoes };
  const erro = { data: null, count: null, error: { code: 'XX000', message: 'Detalhe interno do banco' } };
  const supabase = {
    rpc: async (nome, args) => {
      pedidos.push({ nome, args });
      assert.ok(Object.hasOwn(funcoes, nome), nome);
      if (op.falhas?.includes(nome)) return erro;
      const r = typeof funcoes[nome] === 'function' ? funcoes[nome](args) : funcoes[nome];
      return r?.code ? { data: null, error: r } : { data: r, error: null };
    },
    from(tabela) {
      assert.ok(Object.hasOwn(tabelas, tabela), tabela);
      const q = { tabela, filtros: [] };
      for (const metodo of ['select', 'eq', 'in', 'order', 'limit', 'range']) q[metodo] = (...a) => { q.filtros.push([metodo, ...a]); return q; };
      q.then = (resolver) => { pedidos.push(q); resolver(op.falhas?.includes(tabela) ? erro : { data: tabelas[tabela], count: op.contagem?.[tabela] ?? tabelas[tabela].length, error: null }); };
      return q;
    },
  };
  const { default: pagina } = carregar('src/app/admin/premiado/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => { if (op.semPermissao) throw Error('NEXT_NOT_FOUND'); return { supabase, userId: 'admin' }; } },
    'next/navigation': { redirect: (para) => { throw Error(`NEXT_REDIRECT:${para}`); } },
    './actions': { salvarPremio: semGravar, decidirIndicacao: semGravar, digitarResultado: semGravar, confirmarSorteio: semGravar, salvarEntrega: semGravar, salvarConfig: semGravar, criarExcecao: semGravar, removerExcecao: semGravar },
    '@/app/admin/configuracoes/actions': { salvarConfig: semGravar, criarExcecao: semGravar }, '@/app/admin/imagens-actions': {},
  });
  const html = await desenhar(await pagina({ searchParams: Promise.resolve(busca) }));
  return { html, pedidos };
}
const laranjas = (html) => (html.match(/<(?:button|a)[^>]*\bbg-(?:laranja|primary)\b(?!\/)[^>]*>/g) ?? []).length;

function acoes(op = {}) {
  const chamadas = [], apagadas = [], falhas = [], atualizou = [];
  const modulo = carregar('src/app/admin/premiado/actions.ts', {
    '@/lib/admin/auth': { exigirAdmin: async () => {
      if (op.semPermissao) throw Error('NEXT_NOT_FOUND');
      return { supabase: { rpc: async (nome, args) => { chamadas.push({ nome, args }); return { data: op.data ?? null, error: op.erro ?? null }; } }, userId: 'admin' };
    } },
    '@/lib/conta-exclusao': { apagarDaFila: async (url) => { apagadas.push(url); if (op.arquivoFalha) throw Error('fora do ar'); } },
    '@/lib/falhas': { registrarFalha: async (tipo) => { falhas.push(tipo); } },
    'next/cache': { revalidatePath() { atualizou.push(true); } },
    'next/navigation': { unstable_rethrow(e) { if (e.message?.startsWith('NEXT_')) throw e; } },
  });
  return { ...modulo, chamadas, apagadas, falhas, atualizou };
}
const PREMIO = { regiao: REGIAO, sabado: '2027-02-06', titulo: '  Bicicleta ', texto: 'Aro 29', premio_foto_url: 'https://fotos.test/bici.webp', loja: LOJA };

test('quem não é administrador não abre a tela nem usa as ações', async () => {
  for (const aba of ['periodo', 'sorteio', 'suspeitos', 'regras']) await assert.rejects(tela({ aba }, { semPermissao: true }), /NEXT_NOT_FOUND/);
  const a = acoes({ semPermissao: true });
  await assert.rejects(a.salvarPremio(null, formulario(PREMIO)), /NEXT_NOT_FOUND/);
  await assert.rejects(a.decidirIndicacao(ID, true, ''), /NEXT_NOT_FOUND/);
  assert.deepEqual(a.chamadas, []);
  const { podeVerLink } = carregar('src/lib/tipos-equipe.ts');
  for (const papel of ['moderador', 'financeiro', 'suporte', 'franqueado', null]) assert.equal(podeVerLink(papel, '/admin/premiado'), false);
  assert.equal(podeVerLink('administrador', '/admin/premiado'), true);
});

test('prêmio: sem nome é recusado antes do banco; certo vai com o período que a tela mostrava', async () => {
  for (const ruim of [{ titulo: '' }, { titulo: '   ' }, { regiao: 'x' }, { sabado: 'amanhã' }, { loja: 'x' }, { premio_foto_url: 'http://fotos.test/a.webp' }]) {
    const a = acoes();
    const r = await a.salvarPremio(null, formulario({ ...PREMIO, ...ruim }));
    assert.ok(r.erro, JSON.stringify(ruim));
    assert.deepEqual(a.chamadas, []);
  }
  assert.match((await acoes().salvarPremio(null, formulario({ ...PREMIO, titulo: ' ' }))).erro, /nome do prêmio/);
  const a = acoes({ data: EDICAO });
  assert.ok((await a.salvarPremio(null, formulario(PREMIO))).ok);
  assert.deepEqual(a.chamadas, [{ nome: 'admin_premiado_salvar_premio', args: { p_regiao: REGIAO, p_sabado: '2027-02-06', p_titulo: 'Bicicleta', p_texto: 'Aro 29', p_foto_url: 'https://fotos.test/bici.webp', p_loja_id: LOJA } }]);
  const b = acoes({ data: EDICAO });
  await b.salvarPremio(null, formulario({ ...PREMIO, texto: '', premio_foto_url: '', loja: '' }));
  assert.deepEqual([b.chamadas[0].args.p_texto, b.chamadas[0].args.p_foto_url, b.chamadas[0].args.p_loja_id], [null, null, null]);
});

test('período fechado e espera demais chegam como o banco escreveu; o resto não mostra detalhe interno', async () => {
  const fechado = { code: '55000', message: 'Este período já fechou.' };
  assert.equal((await acoes({ erro: fechado }).decidirIndicacao(ID, true, '')).erro, 'Este período já fechou.');
  assert.equal((await acoes({ erro: fechado }).decidirIndicacao(ID, false, 'x')).erro, 'Este período já fechou.');
  assert.equal((await acoes({ erro: fechado }).salvarPremio(null, formulario(PREMIO))).erro, 'Este período já fechou.');
  const espera = 'Outra ação destas pessoas está em andamento. Tente de novo em instantes.';
  assert.equal((await acoes({ erro: { code: '55P03', message: espera } }).decidirIndicacao(ID, true, '')).erro, espera);
  assert.equal((await acoes({ erro: { code: '22023', message: 'O amigo ainda não confirmou o WhatsApp.' } }).decidirIndicacao(ID, true, '')).erro, 'O amigo ainda não confirmou o WhatsApp.');
  const interno = await acoes({ erro: { code: 'XX000', message: 'relation premiado_x' } }).decidirIndicacao(ID, true, '');
  assert.ok(interno.erro);
  assert.doesNotMatch(interno.erro, /relation|premiado_x/);
});

const decisao = (estado, numeros_indicador, numeros_indicado) => ({ estado, numeros_indicador, numeros_indicado });
test('decisão: aprovar e recusar dizem o que aconteceu, e aprovar que termina recusada não parece sucesso', async () => {
  const a = acoes({ data: decisao('valendo', 5, 1) });
  assert.deepEqual(await a.decidirIndicacao(ID, true, ''), { ok: 'Indicação aprovada. Quem indicou: 5 números. O amigo: 1 número.', encerrada: true, numeros: { indicador: 5, indicado: 1, valendo: true } });
  assert.deepEqual(a.chamadas[0], { nome: 'admin_premiado_decidir', args: { p_id: ID, p_aprovar: true, p_motivo: null } });
  const b = acoes({ data: decisao('recusada', 0, 0) });
  assert.match((await b.decidirIndicacao(ID, false, ' Mesma pessoa ')).ok, /[Rr]ecusada/);
  assert.equal(b.chamadas[0].args.p_motivo, 'Mesma pessoa');
  const c = await acoes({ data: decisao('recusada', 0, 0) }).decidirIndicacao(ID, true, '');
  assert.equal(c.ok, undefined);
  assert.match(c.erro, /recusada/);
  assert.match(c.erro, /WhatsApp/);
  assert.deepEqual(c.numeros, { indicador: 0, indicado: 0, valendo: false });
  assert.equal(c.encerrada, true, 'já está decidida: os botões saem da tela');
  const d = acoes();
  assert.ok((await d.decidirIndicacao('x', true, '')).erro);
  assert.ok((await d.decidirIndicacao(ID, 'sim', '')).erro);
  assert.deepEqual(d.chamadas, []);
});

test('decisão: aprovar com alguém em zero não parece sucesso, e a mensagem diz quem ficou sem', async () => {
  for (const [quem, amigo, trecho] of [[0, 2, /^Indicação aprovada, mas quem indicou ficou sem número\. Quem indicou: 0 números\. O amigo: 2 números\.$/],
    [5, 0, /^Indicação aprovada, mas o amigo ficou sem número\. Quem indicou: 5 números\. O amigo: 0 números\.$/],
    [0, 0, /^Indicação aprovada, mas ninguém ganhou número\.$/]]) {
    const r = await acoes({ data: decisao('valendo', quem, amigo) }).decidirIndicacao(ID, true, '');
    assert.equal(r.ok, undefined);
    assert.equal(r.erro, undefined, 'a decisão foi gravada: não é erro');
    assert.match(r.atencao, trecho);
    assert.equal(r.encerrada, true);
    assert.deepEqual(r.numeros, { indicador: quem, indicado: amigo, valendo: true });
  }
  const acabou = 'Acabaram os números deste período, e ninguém ganharia nada. A indicação continua esperando.';
  const r = await acoes({ erro: { code: '55000', message: acabou } }).decidirIndicacao(ID, true, '');
  assert.deepEqual(r, { erro: acabou }, 'sem números no período: continua aberta, com os botões');
});

test('decisão: o cartão troca os números pelos da resposta e explica o zero como depois de recarregar', () => {
  const { DadosIndicacao } = carregar('src/app/admin/premiado/formularios.tsx', { '@/app/admin/configuracoes/actions': {}, './actions': {}, '@/app/admin/imagens-actions': {} });
  const ver = (numeros) => visivel(renderToStaticMarkup(React.createElement(DadosIndicacao, { numeros }))).replace(/\s+/g, ' ');
  assert.match(ver({ indicador: 5, indicado: 2, valendo: true }), /Quem indicou 5 números O amigo 2 números/);
  assert.doesNotMatch(ver({ indicador: 5, indicado: 2, valendo: true }), /sem número/);
  assert.match(ver({ indicador: 0, indicado: 2, valendo: true }), /Quem indicou ficou sem número/);
  assert.match(ver({ indicador: 5, indicado: 0, valendo: true }), /O amigo ficou sem número/);
  assert.match(ver({ indicador: 0, indicado: 0, valendo: true }), /Os dois ficaram sem número/);
  assert.doesNotMatch(ver({ indicador: 0, indicado: 0, valendo: false }), /sem número/, 'só explica a que está valendo');
  const fonte = require('node:fs').readFileSync('src/app/admin/premiado/formularios.tsx', 'utf8');
  assert.match(fonte, /retorno\?\.numeros \?\? /, 'a decisão atualiza os números do cartão');
});

test('Período: abre primeiro, com as abas na ordem, o fechamento, o prêmio e os números da seção 6', async () => {
  const { html, pedidos } = await tela({ regiao: REGIAO });
  const abas = [...html.split('</nav>')[0].matchAll(/<a[^>]*>([^<]+)<\/a>/g)].map((m) => m[1]);
  assert.deepEqual(abas, ['Período', 'Sorteio', 'Suspeitos', 'Regras']);
  assert.match(html, /aria-current="page"[^>]*>Período/);
  assert.deepEqual(pedidos.find((p) => p.nome === 'admin_premiado_resumo').args, { p_regiao: REGIAO, p_edicao: null });
  assert.match(html, /sexta-feira, 5 de fevereiro/, 'fecha no fim da sexta');
  for (const texto of ['Pessoas participando', 'Números entregues', 'Toques em links de indicação', 'Amigos confirmados', 'Amigos confirmados por participante',
    'Acima de 1, o programa cresce sozinho. Abaixo de 1, ele ajuda, mas depende de divulgação.', 'Bicicleta aro 29', 'Casa das Bikes', 'Indicou um amigo']) assert.ok(html.includes(texto), texto);
  for (const valor of ['>120<', '>1.540<', '>333<', '>84<', '>0,7<']) assert.ok(html.includes(valor), valor);
  assert.match(html, /21 em análise/);
  assert.match(html, /name="sabado" value="2027-02-06"/);
  assert.match(html, /<input(?=[^>]*required)[^>]*name="titulo"/);
  assert.match(html, /name="premio_foto_url"/);
  assert.match(html, /name="loja"/);
  assert.equal(laranjas(html), 1, 'um botão laranja');
  assert.doesNotMatch(html, /Pix|dinheiro/i);
});

test('Período anterior: mostra o prêmio e os números, sem formulário para mudar', async () => {
  const fechada = { ...RESUMO, edicao: { ...RESUMO.edicao, id: VELHA, sabado: '2027-01-02', aberta: false } };
  const { html, pedidos } = await tela({ regiao: REGIAO, edicao: VELHA }, { funcoes: { admin_premiado_resumo: fechada } });
  assert.equal(pedidos.find((p) => p.nome === 'admin_premiado_resumo').args.p_edicao, VELHA);
  assert.match(html, /Bicicleta aro 29/);
  assert.match(html, /já fechou/);
  assert.doesNotMatch(html, /name="titulo"|Salvar prêmio/);
  assert.equal(pedidos.some((p) => p.tabela === 'vitrines_lojas'), false);
});

test('o filtro diz "Lista até" e só a data, igual nas duas abas, com o período aberto em primeiro e uma vez só', async () => {
  const opcoes = (html) => [...html.matchAll(/<option([^>]*)>([^<]*)</g)].map((o) => o[2] + (/selected/.test(o[1]) ? ' *' : '')).filter((o) => /\d|tual/.test(o));
  const aberto = await tela({ regiao: REGIAO });
  assert.match(visivel(aberto.html), /Região.*Lista até/s);
  assert.equal(opcoes(aberto.html)[0], '05/02/2027 *');
  const fechada = { ...RESUMO, edicao: { ...RESUMO.edicao, id: VELHA, sabado: '2027-01-02', aberta: false } };
  const velho = await tela({ regiao: REGIAO, edicao: VELHA }, { funcoes: { admin_premiado_resumo: fechada } });
  assert.deepEqual(opcoes(velho.html), ['05/02/2027', '01/01/2027 *']);
  assert.match(velho.html, /<option value="">05\/02\/2027/, 'o aberto continua sem ID no endereço');
  const peloId = await tela({ regiao: REGIAO, edicao: EDICAO });
  assert.equal(opcoes(peloId.html).filter((o) => o.startsWith('05/02/2027')).length, 1, 'o aberto pedido pelo ID não aparece duas vezes');
  assert.equal(opcoes(peloId.html)[0], '05/02/2027 *');
  const semAberto = await tela({ regiao: REGIAO, edicao: VELHA }, { funcoes: { admin_premiado_resumo: { ...fechada, periodos: [{ id: VELHA, sabado: '2026-12-05' }] } } });
  assert.deepEqual(opcoes(semAberto.html), ['Atual', '04/12/2026 *'], 'período aberto que ainda não nasceu no banco');
  const sorteado = await sorteio();
  assert.match(visivel(sorteado.html), /Região.*Lista até/s);
  assert.deepEqual(opcoes(sorteado.html), ['18/12/2026 *', '06/11/2026']);
  for (const html of [aberto.html, sorteado.html]) assert.doesNotMatch(html, />Até \d|Período atual/);
});

test('Período que não é desta região volta ao atual; falha de leitura tem saída e não vira zero', async () => {
  await assert.rejects(tela({ regiao: REGIAO, edicao: VELHA }, { funcoes: { admin_premiado_resumo: { code: 'P0002', message: 'Período não encontrado.' } } }), new RegExp(`NEXT_REDIRECT:/admin/premiado\\?aba=periodo&regiao=${REGIAO}$`));
  const { html } = await tela({ regiao: REGIAO }, { falhas: ['admin_premiado_resumo'] });
  assert.match(html, /role="alert"/);
  assert.match(html, /Tentar novamente/);
  assert.doesNotMatch(html, /Detalhe interno|Pessoas participando|Salvar prêmio/);
});

test('Período: avisa quando os números acabaram e quando estão perto de acabar', async () => {
  const com = async (ocupados) => (await tela({ regiao: REGIAO }, { funcoes: { admin_premiado_resumo: { ...RESUMO, ocupados } } })).html;
  assert.doesNotMatch(await com(89999), /Acabaram os números|Os números estão acabando/);
  assert.match(await com(90000), /Os números estão acabando[^<]*10\.000/);
  assert.match(await com(100000), /Acabaram os números/);
});

test('Período sem prêmio e sem ninguém: o formulário já vem aberto e a conta não divide por zero', async () => {
  const vazio = { ...RESUMO, edicao: { ...RESUMO.edicao, id: null, premio_titulo: null, premio_texto: null, premio_foto_url: null, loja: null },
    participantes: 0, numeros: 0, em_analise: 0, ocupados: 0, cliques: 0, confirmados: 0, por_participante: null, por_acao: [], periodos: [] };
  const { html } = await tela({ regiao: REGIAO }, { funcoes: { admin_premiado_resumo: vazio } });
  assert.match(html, /<details[^>]* open=""/);
  assert.match(html, /Nenhum prêmio cadastrado/);
  assert.doesNotMatch(html, /NaN|null|undefined/);
});

test('Loja do prêmio fora do ar continua escolhida e o painel avisa', async () => {
  const { html } = await tela({ regiao: REGIAO }, { funcoes: { admin_premiado_resumo: { ...RESUMO, edicao: { ...RESUMO.edicao, loja: { id: OUTRA, nome: 'Loja antiga', slug: 'loja-antiga', ativa: false } } } } });
  assert.match(html, new RegExp(`name="loja" value="${OUTRA}"`));
  assert.match(html, /fora do ar/);
});

test('Suspeitos: começa pelos que esperam decisão, de todas as regiões, com o motivo em palavras', async () => {
  const { html, pedidos } = await tela({ aba: 'suspeitos' });
  assert.deepEqual(pedidos.find((p) => p.nome === 'admin_premiado_indicacoes').args, { p_regiao: null, p_estado: 'para_decidir', p_pagina: 1 });
  assert.match(html, /Maria das Dores indicou João Batista/);
  assert.match(html, /mesmo aparelho/i);
  assert.match(html, /mesma internet/i);
  assert.doesNotMatch(visivel(html), /mesmo_aparelho|mesma_internet|em_analise|para_decidir/);
  assert.match(html, /internet do celular/, 'avisa que internet dividida não prova nada');
  assert.match(html, /Aprovar/);
  assert.match(html, /Recusar/);
  assert.equal(laranjas(html), 0);
});

test('Suspeitos: cada motivo que o banco escreve tem palavra simples, e o texto do painel aparece como foi escrito', async () => {
  const { MOTIVO_INDICACAO, NOME_SUSPEITA } = carregar('src/lib/premiado/regras.ts');
  const sql = require('node:fs').readFileSync('supabase/migrations/20270102030000_premiado_indicacao.sql', 'utf8');
  const cabecalho = sql.slice(0, sql.indexOf('-- 1. Tabelas'));
  const doBanco = [...cabecalho.matchAll(/^--\s+(?:recusada|em_analise):\s+(.*)$/gm)].flatMap((m) => [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]));
  assert.deepEqual(doBanco.sort(), ['amigo_nao_participa', 'falha_no_credito', 'numeros_acabaram', 'programa_desligado', 'recusada_no_painel', 'whatsapp_repetido']);
  for (const m of doBanco) assert.ok(MOTIVO_INDICACAO[m], m);
  const marcas = [...sql.match(/suspeitas <@ array\[([^\]]+)\]/)[1].matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
  assert.equal(marcas.length, 3);
  for (const m of marcas) assert.ok(NOME_SUSPEITA[m], m);
  const { html } = await tela({ aba: 'suspeitos', situacao: 'em_analise' }, { funcoes: { admin_premiado_indicacoes: { total: 2, itens: [
    indicacao({ suspeitas: [], motivo: 'falha_no_credito', numeros_indicador: 0, numeros_indicado: 0 }),
    indicacao({ id: LOJA, estado: 'recusada', motivo: 'Mesma pessoa, conferi por telefone', aberta: false, decidido_por: 'Raniel', decidido_em: '2027-01-06T12:00:00Z' }),
  ] } } });
  assert.match(html, /[Nn]ão deu certo na hora; aprovar dá os números/);
  assert.match(html, /Mesma pessoa, conferi por telefone/);
  assert.match(html, /Raniel/);
  assert.equal((html.match(/>Aprovar</g) ?? []).length, 1, 'a decidida não tem botões');
});

test('Suspeitos: mostra quantos números cada um recebeu, quem ficou com zero, e período fechado sem botões', async () => {
  const { html } = await tela({ aba: 'suspeitos', situacao: 'valendo' }, { funcoes: { admin_premiado_indicacoes: { total: 2, itens: [
    indicacao({ estado: 'valendo', suspeitas: [], numeros_indicador: 0, aberta: false }),
    indicacao({ id: LOJA, aberta: false, indicado: null }),
  ] } } });
  assert.match(html, /Quem indicou ficou sem número/);
  for (const [quem, amigo, frase] of [[5, 0, /O amigo ficou sem número/], [0, 0, /Os dois ficaram sem número/]]) {
    const outra = await tela({ aba: 'suspeitos', situacao: 'valendo' }, { funcoes: { admin_premiado_indicacoes: { total: 1, itens: [
      indicacao({ estado: 'valendo', suspeitas: [], numeros_indicador: quem, numeros_indicado: amigo, aberta: false })] } } });
    assert.match(outra.html, frase, 'depois de recarregar, a explicação é a mesma');
  }
  assert.match(html, /Conta apagada/);
  assert.match(html, /Este período já fechou/);
  assert.doesNotMatch(html, />Aprovar<|>Recusar</);
});

test('Suspeitos: páginas de 30, sem esconder ninguém, com filtro que continua na troca de página', async () => {
  const muitos = { total: 61, itens: Array.from({ length: 30 }, (_, n) => indicacao({ id: `${n}` })) };
  const { html, pedidos } = await tela({ aba: 'suspeitos', situacao: 'valendo', regiao: REGIAO, pagina: '2' }, { funcoes: { admin_premiado_indicacoes: muitos } });
  assert.deepEqual(pedidos.find((p) => p.nome === 'admin_premiado_indicacoes').args, { p_regiao: REGIAO, p_estado: 'valendo', p_pagina: 2 });
  assert.match(html, /61 indicações/);
  assert.match(html, /Página 2 de 3/);
  assert.match(html, /href="[^"]*situacao=valendo[^"]*regiao=[^"]*pagina=3"/);
  await assert.rejects(tela({ aba: 'suspeitos', pagina: '9' }, { funcoes: { admin_premiado_indicacoes: { total: 3, itens: [] } } }), /NEXT_REDIRECT:\/admin\/premiado\?aba=suspeitos$/);
  const todas = await tela({ aba: 'suspeitos', situacao: 'todas' });
  assert.equal(todas.pedidos.find((p) => p.nome === 'admin_premiado_indicacoes').args.p_estado, null);
  const estranha = await tela({ aba: 'suspeitos', situacao: 'x', regiao: 'x', pagina: '-3' });
  assert.deepEqual(estranha.pedidos.find((p) => p.nome === 'admin_premiado_indicacoes').args, { p_regiao: null, p_estado: 'para_decidir', p_pagina: 1 });
});

test('Suspeitos: lista vazia tem saída; falha de leitura não parece lista vazia', async () => {
  const vazia = await tela({ aba: 'suspeitos' }, { funcoes: { admin_premiado_indicacoes: { total: 0, itens: [] } } });
  assert.match(vazia.html, /Nenhuma indicação esperando decisão/);
  assert.match(vazia.html, /href="\/admin\/premiado\?aba=suspeitos&amp;situacao=todas"/);
  const falhou = await tela({ aba: 'suspeitos' }, { falhas: ['admin_premiado_indicacoes', 'premiado_falhas'] });
  assert.match(falhou.html, /Tentar novamente/);
  assert.doesNotMatch(falhou.html, /Nenhuma indicação|Detalhe interno/);
});

test('Números que não saíram: some quando vazia; com itens diz quem, o que perdeu e quando, e pagina', async () => {
  assert.doesNotMatch((await tela({ aba: 'suspeitos' })).html, /id="falhas"/);
  const linhas = [
    { id: 3, usuario_id: 'u1', acao: 'anuncio', criado_em: '2027-01-07T12:00:00Z' },
    { id: 2, usuario_id: 'u9', acao: 'tirar', criado_em: '2027-01-06T12:00:00Z' },
    { id: 1, usuario_id: null, acao: 'telefone', criado_em: '2027-01-05T12:00:00Z' },
  ];
  const { html, pedidos } = await tela({ aba: 'suspeitos', falhas: '2' }, { tabelas: { premiado_falhas: linhas, perfis: [{ id: 'u1', nome: 'Antônia Ferreira' }] }, contagem: { premiado_falhas: 65 } });
  const consulta = pedidos.find((p) => p.tabela === 'premiado_falhas');
  const colunas = consulta.filtros.find((f) => f[0] === 'select')[1];
  assert.doesNotMatch(colunas, /erro|\*/, 'o detalhe técnico não vai para a tela');
  assert.deepEqual(consulta.filtros.find((f) => f[0] === 'range'), ['range', 30, 59]);
  assert.deepEqual(pedidos.find((p) => p.tabela === 'perfis').filtros.find((f) => f[0] === 'in')[2], ['u1', 'u9']);
  const lista = html.slice(html.indexOf('id="falhas"'));
  assert.match(lista, /de todas as regiões/, 'a lista não segue o filtro de região, e diz isso');
  assert.match(lista, /Antônia Ferreira/);
  assert.match(lista, /Conta apagada/);
  assert.match(lista, /não recebeu os números do anúncio/i);
  assert.match(lista, /07\/01\/2027/);
  assert.match(lista, /Página 2 de 3/);
  const { NOME_FALHA_PREMIADO } = carregar('src/lib/premiado/regras.ts');
  for (const acao of ['anuncio', 'vendido', 'loja', 'radar', 'tirar', 'devolver', 'indicacao', 'telefone']) assert.ok(NOME_FALHA_PREMIADO[acao], acao);
});

test('Regras: liga e desliga no topo e todos os ajustes, com exceção por região e dias da semana pelo nome', async () => {
  const ajustes = [...AJUSTES, ajuste('premiado.numeros_indicou', 8, OUTRA), ajuste('premiado.dias_captura', [2, 6], OUTRA)];
  const { html } = await tela({ aba: 'regras', regiao: REGIAO }, { tabelas: { configuracoes: ajustes } });
  for (const chave of Object.keys(PADROES).filter((c) => c !== 'premiado.ligado')) assert.ok(html.includes(`id="${chave}"`), chave);
  assert.ok(html.indexOf('Desligado') > 0 && html.indexOf('Desligado') < html.indexOf('id="premiado.'), 'o botão vem antes dos ajustes');
  const dias = html.split('id="premiado.dias_captura"')[1].split('id="premiado.')[0];
  assert.match(dias, /segunda e sexta/);
  assert.match(dias, /terça e sábado/, 'a exceção da região também em palavras');
  assert.equal((dias.match(/type="checkbox"/g) ?? []).length, 14, 'sete dias no ajuste e sete na exceção nova');
  assert.match(dias, /<input(?=[^>]*value="1")(?=[^>]*checked)[^>]*type="checkbox"|<input(?=[^>]*type="checkbox")(?=[^>]*value="1")(?=[^>]*checked)[^>]*>/);
  assert.doesNotMatch(dias, /hora/i);
  assert.match(html.split('id="premiado.limite_periodo"')[1].split('</summary>')[0], /Sem limite/, 'zero ali é sem limite, não nenhum número');
  const indicou = html.split('id="premiado.numeros_indicou"')[1].split('id="premiado.')[0];
  assert.match(indicou, /1 exceção regional/);
  assert.match(indicou, /Barreiras[\s\S]*Remover exceção/);
  assert.doesNotMatch(indicou, /<option value="50000000-0000-4000-a000-000000000002"/, 'região que já tem exceção não aparece para criar outra');
});

test('Regras: o botão liga e desliga a região, sem trava', async () => {
  const aberto = (await tela({ aba: 'regras', regiao: REGIAO })).html;
  assert.doesNotMatch(aberto, /ainda não está pront/);
  assert.match(aberto, /Ligar em Corrente/);
  assert.doesNotMatch(aberto, /<button[^>]*disabled=""[^>]*>(?:<span[^>]*>)?Ligar em Corrente/);
  assert.equal(laranjas(aberto), 1);
  const ligado = (await tela({ aba: 'regras', regiao: REGIAO }, { tabelas: { configuracoes: [...AJUSTES, ajuste('premiado.ligado', true, REGIAO)] } })).html;
  assert.match(ligado, /Ligado/);
  assert.match(ligado, /Desligar em Corrente/);
  assert.match(ligado, new RegExp(`name="id" value="premiado.ligado:${REGIAO}"`));
});

test('Ligar e desligar perguntam antes, com o texto combinado', () => {
  const { perguntaDoBotao } = carregar('src/lib/premiado/regras.ts');
  const ligar = perguntaDoBotao('Corrente', true);
  assert.equal(`${ligar.titulo} ${ligar.texto}`, 'Ligar o Mercado Premiado em Corrente? Os números começam a valer agora e aparecem no site.');
  const desligar = perguntaDoBotao('Corrente', false);
  assert.match(desligar.titulo, /^Desligar o Mercado Premiado em Corrente\?$/);
  assert.match(desligar.texto, /números já entregues continuam/);
  assert.match(desligar.texto, /site/);
  const fonte = require('node:fs').readFileSync('src/app/admin/premiado/formularios.tsx', 'utf8');
  assert.match(fonte, /confirmarAntes\(confirmar, perguntaDoBotao\(/);
  assert.doesNotMatch(fonte, /window\.confirm/);
});

test('360 px: nenhuma aba tem tabela, largura fixa ou coluna que não encolhe, e nome comprido quebra', async () => {
  const comprido = 'Mariadasgraçasdoperpétuosocorro'.repeat(3);
  for (const busca of [{ aba: 'periodo', regiao: REGIAO }, { aba: 'sorteio', regiao: REGIAO }, { aba: 'suspeitos' }, { aba: 'regras', regiao: REGIAO }]) {
    const { html } = await tela(busca, { funcoes: { admin_premiado_sorteios: LISTA, admin_premiado_previa: { ...PREVIA, ganhador: { ...PREVIA.ganhador, nome: comprido } }, admin_premiado_indicacoes: { total: 1, itens: [indicacao({ indicador: comprido, indicado: comprido })] } } });
    assert.doesNotMatch(html, /<table|overflow-x|(?<!max-)\bw-\[|min-w-\[/);
    assert.match(html, /^<div class="[^"]*\[overflow-wrap:anywhere\]/);
    assert.doesNotMatch(html, /text-\[/);
  }
});

test('foto do prêmio usa o envio do painel, só para administrador e região que existe', async () => {
  const ambiente = (op = {}) => {
    const caminhos = [];
    const modulo = carregar('src/app/admin/imagens-actions.ts', {
      '@/lib/admin/auth': { exigirAdmin: async () => { if (op.semPermissao) throw Error('NEXT_NOT_FOUND'); return { supabase: { rpc: async (nome, args) => {
        assert.deepEqual([nome, args], ['admin_premiado_previa', { p_edicao: EDICAO }]);
        return op.previa?.code ? { data: null, error: op.previa } : { data: { ...PREVIA, situacao: 'confirmada', ...op.previa }, error: null };
      }, from: (t) => {
        assert.equal(t, 'microrregioes');
        const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: op.semRegiao ? null : { id: REGIAO }, error: null }) };
        return q;
      } } }; } },
      '@/lib/supabase/admin': { supabaseAdmin: () => ({ storage: { from: () => ({
        createSignedUploadUrl: async (c) => { caminhos.push(c); return { data: { signedUrl: 'https://envio.test' }, error: null }; },
        getPublicUrl: (c) => ({ data: { publicUrl: `https://fotos.test/${c}` } }),
      }) } }) },
      'next/navigation': { unstable_rethrow(e) { if (e.message?.startsWith('NEXT_')) throw e; } },
    });
    return { ...modulo, caminhos };
  };
  await assert.rejects(ambiente({ semPermissao: true }).prepararFotoGestao('premio', REGIAO, 'premio_foto_url', 'webp'), /NEXT_NOT_FOUND/);
  for (const [op, args] of [[{}, ['premio', 'x', 'premio_foto_url', 'webp']], [{}, ['premio', REGIAO, 'logo_url', 'webp']], [{ semRegiao: true }, ['premio', REGIAO, 'premio_foto_url', 'webp']]]) {
    const a = ambiente(op);
    assert.ok((await a.prepararFotoGestao(...args)).erro);
    assert.deepEqual(a.caminhos, []);
  }
  // A foto de quem ganhou fica na pasta da conta, para sair junto com ela. Quem diz a conta é o banco, não a tela.
  const ganhador = ambiente();
  assert.match((await ganhador.prepararFotoGestao('ganhador', EDICAO, 'foto_ganhador_url', 'webp')).urlPublica, /^https:\/\/fotos\.test\/user_g1\/premiado\/admin-[0-9a-f-]+\.webp$/);
  for (const [op, args] of [[{}, ['ganhador', 'x', 'foto_ganhador_url', 'webp']], [{}, ['ganhador', EDICAO, 'avatar_url', 'webp']], [{}, ['premio', REGIAO, 'foto_ganhador_url', 'webp']],
    [{ previa: { situacao: 'pronto' } }, ['ganhador', EDICAO, 'foto_ganhador_url', 'webp']], [{ previa: { ganhador: { ...PREVIA.ganhador, id: null } } }, ['ganhador', EDICAO, 'foto_ganhador_url', 'webp']],
    [{ previa: { ganhador: null } }, ['ganhador', EDICAO, 'foto_ganhador_url', 'webp']], [{ previa: { code: 'P0002', message: 'x' } }, ['ganhador', EDICAO, 'foto_ganhador_url', 'webp']]]) {
    const b = ambiente(op);
    assert.ok((await b.prepararFotoGestao(...args)).erro, JSON.stringify([op, args]));
    assert.deepEqual(b.caminhos, []);
  }
  const a = ambiente();
  assert.match((await a.prepararFotoGestao('premio', REGIAO, 'premio_foto_url', 'webp')).urlPublica, new RegExp(`^https://fotos.test/premiado/${REGIAO}/admin-[0-9a-f-]+\\.webp$`));
});

test('Configurações leva ao Mercado Premiado, inclusive pelo grupo de ajustes', async () => {
  const { entradaAdminAtiva } = carregar('src/lib/admin/navegacao.ts');
  assert.equal(entradaAdminAtiva('/admin/premiado'), '/admin/configuracoes');
  const consulta = { select: () => consulta, eq: () => consulta, order: async () => ({ data: [], error: null }) };
  const { default: pagina } = carregar('src/app/admin/configuracoes/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase: { from: () => consulta } }), eSuperAdmin: async () => true },
    './actions': {},
  });
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({ grupo: 'premiado' }) }));
  assert.match(html, /href="\/admin\/premiado\?aba=regras"/);
  assert.doesNotMatch(html, /Nenhum ajuste disponível/);
  const { LinkArea } = carregar('src/components/admin/link-area.tsx');
  for (const href of ['/admin/premiado', '/admin/premiado?aba=regras']) assert.equal(LinkArea({ href }).type, 'a', 'troca de aba recarrega os formulários');
  assert.ok(React.isValidElement(LinkArea({ href: '/admin/premiado' })));
});

// ---------------------------------------------------------------- Sorteio

const SORTEIO = (id, sabado, situacao, regiao_id = REGIAO) => ({ id, regiao_id, regiao: 'Corrente', sabado, fecha_em: `${sabado}T03:00:00Z`, situacao });
const PREVIA = {
  id: EDICAO, regiao_id: REGIAO, sabado: '2026-12-19', sexta: '2026-12-18', situacao: 'pronto', procurando: false, busca_em: '2026-12-20T01:00:00Z', busca_falhou: false,
  resultado: { numero: '33701', concurso: 6128, data: '2026-12-23', digitado: false, digitado_por: null },
  ganhador: { id: 'user_g1', numero: '33700', nome: 'Antônia Ferreira', cidade: 'Corrente', acao: 'anuncio', anuncio: 'no_ar', whatsapp_depois: false },
  vizinhos: ['33700', '33703', '33698', '33710', '33690', '33650', '33760', '33600', '33850', '33500'], total_numeros: 1540, total_pessoas: 120,
  confirmado_em: null, confirmado_por: null, entregue_em: null, foto_url: null, foto_autorizada: false,
};
const LISTA = [SORTEIO(EDICAO, '2026-12-19', 'pronto'), SORTEIO(VELHA, '2026-11-07', 'confirmada')];
const sorteio = (previa = {}, op = {}) => tela({ aba: 'sorteio', regiao: REGIAO, ...op.busca }, {
  ...op, funcoes: { admin_premiado_sorteios: op.lista ?? LISTA, admin_premiado_previa: previa.code ? previa : { ...PREVIA, ...previa }, ...op.funcoes },
});
const LIGADO_NA_REGIAO = { tabelas: { configuracoes: [...AJUSTES, ajuste('premiado.ligado', true, REGIAO)] } };
const conteudo = (html) => visivel(html.split('</nav>').slice(1).join('</nav>')).replace(/\s+/g, ' ');

test('Sorteio: só períodos fechados, abre no que espera confirmação, e o endereço de outra região volta ao certo', async () => {
  const lista = [SORTEIO(ID, '2027-01-02', 'esperando'), ...LISTA];
  const { html, pedidos } = await sorteio({}, { lista });
  assert.match(html, /aria-current="page"[^>]*>Sorteio/);
  assert.deepEqual(pedidos.find((p) => p.nome === 'admin_premiado_sorteios').args, { p_regiao: REGIAO });
  assert.deepEqual(pedidos.find((p) => p.nome === 'admin_premiado_previa').args, { p_edicao: EDICAO }, 'o pronto vem antes do que ainda espera o resultado');
  assert.ok(!pedidos.some((p) => p.nome === 'admin_premiado_resumo'));
  assert.match(html, new RegExp(`<option(?=[^>]*value="${EDICAO}")(?=[^>]*selected)[^>]*>18/12/2026<`));
  assert.doesNotMatch(html, /Período atual/);
  assert.deepEqual((await sorteio({}, { busca: { edicao: VELHA } })).pedidos.find((p) => p.nome === 'admin_premiado_previa').args, { p_edicao: VELHA });
  const soEspera = await sorteio({ situacao: 'esperando', resultado: null, ganhador: null, vizinhos: null }, { lista: [SORTEIO(ID, '2027-01-02', 'esperando'), SORTEIO(VELHA, '2026-11-07', 'confirmada')] });
  assert.deepEqual(soEspera.pedidos.find((p) => p.nome === 'admin_premiado_previa').args, { p_edicao: ID });
  const volta = new RegExp(`NEXT_REDIRECT:/admin/premiado\\?aba=sorteio&regiao=${REGIAO}$`);
  await assert.rejects(sorteio({}, { busca: { edicao: OUTRA } }), volta);
  await assert.rejects(sorteio({ code: 'P0002', message: 'x' }, { busca: { edicao: VELHA } }), volta);
});

test('Sorteio: sem lista fechada que tenha dado número é lista vazia com saída; falha de leitura nunca parece vazio nem "sem ganhador"', async () => {
  const vazio = await sorteio({}, { lista: [] });
  assert.match(vazio.html, /Nenhum sorteio ainda/);
  assert.match(vazio.html, /quando fechar uma lista que deu algum número/, 'lista que fechou sem número não aparece');
  assert.match(vazio.html, /href="\/admin\/premiado\?aba=periodo&amp;regiao=/);
  assert.ok(!vazio.pedidos.some((p) => p.nome === 'admin_premiado_previa'));
  for (const falha of ['admin_premiado_sorteios', 'admin_premiado_previa']) {
    const { html } = await sorteio({}, { falhas: [falha] });
    assert.match(html, /Tentar novamente/);
    assert.doesNotMatch(html, /Nenhuma lista|Ninguém|Confirmar ganhador|Encerrar|Detalhe interno/, falha);
  }
});

test('Sorteio esperando: diz o que falta, a última busca e se falhou, com a página da Caixa e o campo para digitar', async () => {
  const esperando = { situacao: 'esperando', procurando: true, resultado: null, ganhador: null, vizinhos: null };
  const nunca = conteudo((await sorteio({ ...esperando, busca_em: null })).html);
  assert.match(nunca, /esperando o resultado da Loteria Federal/i);
  assert.match(nunca, /Nenhuma busca foi feita ainda/);
  assert.match(nunca, /1\.540 números de 120 pessoas/);
  const ok = await sorteio(esperando);
  assert.match(conteudo(ok.html), /Última busca: 19\/12\/2026/);
  assert.doesNotMatch(conteudo(ok.html), /falhou/);
  assert.match(ok.html, /<a(?=[^>]*href="https:\/\/loterias\.caixa\.gov\.br\/Paginas\/Federal\.aspx")(?=[^>]*rel="[^"]*noopener)[^>]*>/);
  for (const campo of ['numero', 'concurso', 'data', 'edicao']) assert.match(ok.html, new RegExp(`name="${campo}"`));
  assert.match(ok.html, /<input type="hidden" name="visto" value="null"/, 'sem resultado, diz que não viu nenhum');
  assert.match(ok.html, /<input(?=[^>]*name="data")(?=[^>]*min="2026-12-19")/, 'só depois da sexta');
  assert.doesNotMatch(ok.html, /Confirmar ganhador|Encerrar sem ganhador|Corrigir/);
  const falhou = await sorteio({ ...esperando, busca_falhou: true });
  assert.match(conteudo(falhou.html), /A última busca falhou/);
  assert.match(falhou.html, /<details[^>]*open=""/, 'com a busca falhando o campo já vem aberto');
  const parou = await sorteio({ ...esperando, procurando: false });
  assert.match(conteudo(parou.html), /busca automática parou/i);
  assert.match(parou.html, /<details[^>]*open=""/);
  for (const t of [nunca, conteudo(falhou.html)]) assert.doesNotMatch(t, /33700|Antônia/);
});

test('Sorteio pronto: resultado com a origem, ganhador com o contato na ficha, totais, vizinhos e um botão laranja', async () => {
  const { html } = await sorteio({}, LIGADO_NA_REGIAO);
  const t = conteudo(html);
  for (const certo of [/33701/, /Concurso 6128/, /23 de dezembro de 2026/, /Veio da Caixa/, /Antônia Ferreira/, /33700/, /Publicou um anúncio/, /1\.540 números de 120 pessoas/, /33700.*33703.*33698.*33500/]) assert.match(t, certo);
  assert.match(html, /href="\/admin\/usuarios\/user_g1"[^>]*>Ver contato/);
  assert.match(html, /<button[^>]*>(?:<span[^>]*>)?Confirmar ganhador/);
  assert.equal(laranjas(html), 1, 'um botão laranja');
  assert.match(html, /<summary[^>]*>Corrigir o resultado/);
  assert.match(html, /<input type="hidden" name="visto" value="\{&quot;numero&quot;:&quot;33701&quot;,&quot;concurso&quot;:6128,&quot;data&quot;:&quot;2026-12-23&quot;\}"/, 'a correção leva o resultado que a tela mostra');
  assert.doesNotMatch(html, /<details[^>]*open=""/, 'corrigir fica recolhido');
  assert.doesNotMatch(t, /apagado|bloqueado|Prêmio entregue|está desligado/);
  assert.match(conteudo((await sorteio({ resultado: { ...PREVIA.resultado, digitado: true, digitado_por: 'Raniel' } })).html), /Digitado por Raniel/);
  assert.match(conteudo((await sorteio({ resultado: { ...PREVIA.resultado, digitado: true } })).html), /Digitado por conta apagada/i);
  assert.match(conteudo((await sorteio()).html), /está desligado em Corrente/, 'desligado, o site não mostra');
});

test('Sorteio pronto: anúncio do número vencedor apagado ou bloqueado avisa antes do botão; os outros não', async () => {
  const com = async (anuncio, acao = 'anuncio') => (await sorteio({ ganhador: { ...PREVIA.ganhador, acao, anuncio } })).html;
  for (const [anuncio, texto] of [['apagado', /foi apagado/], ['bloqueado', /foi bloqueado/]]) {
    const html = await com(anuncio);
    assert.ok(html.search(texto) > 0 && html.search(texto) < html.indexOf('Confirmar ganhador'), anuncio);
  }
  for (const [anuncio, acao] of [['no_ar', 'anuncio'], ['vendido', 'vendido'], ['fora_do_ar', 'anuncio'], [null, 'captura']]) assert.doesNotMatch(await com(anuncio, acao), /foi apagado|foi bloqueado/);
});

test('Sorteio pronto: WhatsApp de quem ganha confirmado depois de a lista fechar só avisa, antes do botão', async () => {
  const AVISO = /confirmou o WhatsApp depois que a lista fechou/;
  const com = async (ganhador, mais = {}) => (await sorteio({ ganhador: { ...PREVIA.ganhador, ...ganhador }, ...mais })).html;
  const html = await com({ whatsapp_depois: true });
  assert.ok(html.search(AVISO) > 0 && html.search(AVISO) < html.indexOf('Confirmar ganhador'));
  assert.match(html, /<button(?![^>]* disabled="")[^>]*>(?:<span[^>]*>)?Confirmar ganhador/, 'não impede de confirmar');
  const dois = await com({ whatsapp_depois: true, anuncio: 'apagado' });
  assert.match(dois, AVISO);
  assert.match(dois, /foi apagado/, 'um aviso não esconde o outro');
  assert.doesNotMatch(await com({}), AVISO);
  assert.doesNotMatch(await com({ whatsapp_depois: true }, { situacao: 'confirmada', confirmado_em: '2026-12-24T12:00:00Z', confirmado_por: 'Raniel' }), AVISO);
});

test('Sorteio sem ninguém concorrendo: diz isso e só encerra sem ganhador', async () => {
  const { html } = await sorteio({ ganhador: null, vizinhos: [], total_numeros: 0, total_pessoas: 0 });
  assert.match(conteudo(html), /Ninguém concorre/);
  assert.match(html, /Encerrar sem ganhador/);
  assert.doesNotMatch(html, /Confirmar ganhador|Ver contato|mais próximos/);
  assert.equal(laranjas(html), 1);
});

test('Sorteio confirmado: o que foi gravado e a entrega; nada mais para mudar no resultado', async () => {
  const fim = { situacao: 'confirmada', confirmado_em: '2026-12-24T12:00:00Z', confirmado_por: 'Raniel' };
  const { html } = await sorteio(fim);
  const t = conteudo(html);
  assert.match(t, /Confirmado por Raniel em 24\/12\/2026/);
  assert.match(t, /Antônia Ferreira/);
  assert.match(html, /name="entregue"/);
  assert.match(t, /Prêmio entregue/);
  assert.match(t, /A pessoa autorizou mostrar a foto no site/);
  assert.doesNotMatch(html, /Confirmar ganhador|Encerrar|Corrigir|name="numero"|name="foto_ganhador_url"/);
  assert.equal(laranjas(html), 1);
  const foto = (await sorteio({ ...fim, entregue_em: '2026-12-26T12:00:00Z', foto_url: 'https://fotos.test/g.webp', foto_autorizada: true })).html;
  assert.match(foto, /<input(?=[^>]*name="entregue")(?=[^>]*checked)/);
  assert.match(foto, /<input(?=[^>]*name="foto_ganhador_url")(?=[^>]*value="https:\/\/fotos\.test\/g\.webp")/);
  assert.match(conteudo(foto), /26\/12\/2026/);
  for (const nome of [null, 'Antônia']) {
    const semConta = (await sorteio({ ...fim, ganhador: { ...PREVIA.ganhador, id: null, nome, cidade: null } })).html;
    assert.match(conteudo(semConta), nome ? /Antônia Conta apagada/ : /Conta apagada/);
    assert.equal(conteudo(semConta).split('Conta apagada').length, 2, 'uma vez só');
    assert.doesNotMatch(semConta, /Ver contato|name="autorizada"/, 'sem conta não há foto para mostrar');
    assert.match(semConta, /name="entregue"/);
  }
  const sem = (await sorteio({ ...fim, situacao: 'sem_ganhador', ganhador: null, vizinhos: [], total_numeros: 0, total_pessoas: 0 })).html;
  assert.match(conteudo(sem), /Encerrado sem ganhador/);
  assert.doesNotMatch(sem, /name="entregue"|Encerrar sem ganhador|Corrigir/);
});

test('digitar o resultado: aceita 5 números ou os 6 da Caixa com zero na frente; o resto é recusado antes do banco, com explicação', async () => {
  const CERTO = { edicao: EDICAO, numero: '33701', concurso: '6128', data: '2026-12-23' };
  for (const [numero, vai] of [['33701', '33701'], [' 033701 ', '33701'], ['00000', '00000'], ['000000', '00000']]) {
    const a = acoes();
    assert.ok((await a.digitarResultado(null, formulario({ ...CERTO, numero }))).ok);
    assert.deepEqual(a.chamadas, [{ nome: 'admin_premiado_digitar_resultado', args: { p_edicao: EDICAO, p_concurso: 6128, p_data: '2026-12-23', p_numero: vai, p_resultado_visto: null } }]);
  }
  // Vai também o resultado que a tela mostrava; recusado porque mudou, a tela se atualiza.
  const visto = { numero: '56338', concurso: 6127, data: '2026-12-19' };
  const b = acoes({ erro: { code: '40001', message: 'O resultado mudou. Confira de novo.' } });
  assert.equal((await b.digitarResultado(null, formulario({ ...CERTO, visto: JSON.stringify(visto) }))).erro, 'O resultado mudou. Confira de novo.');
  assert.deepEqual(b.chamadas[0].args.p_resultado_visto, visto);
  assert.ok(b.atualizou.length);
  const c = acoes();
  assert.ok((await c.digitarResultado(null, formulario({ ...CERTO, visto: '{quebrado' }))).erro);
  assert.deepEqual(c.chamadas, []);
  for (const [mais, texto] of [[{ numero: '133701' }, /5 números/], [{ numero: '3701' }, /5 números/], [{ numero: '33.701' }, /5 números/], [{ numero: '' }, /5 números/], [{ concurso: '0' }, /concurso/], [{ concurso: '-5' }, /concurso/],
    [{ concurso: '6128a' }, /concurso/], [{ concurso: '99999999999' }, /concurso/], [{ data: '' }, /data/], [{ data: '2026-02-31' }, /data/], [{ data: '23/12/2026' }, /data/], [{ edicao: 'x' }, /[Pp]eríodo/]]) {
    const a = acoes();
    assert.match((await a.digitarResultado(null, formulario({ ...CERTO, ...mais }))).erro, texto, JSON.stringify(mais));
    assert.deepEqual(a.chamadas, []);
  }
  assert.equal((await acoes({ erro: { code: '55000', message: 'Este sorteio já foi confirmado e não muda mais.' } }).digitarResultado(null, formulario(CERTO))).erro, 'Este sorteio já foi confirmado e não muda mais.');
});

// O resultado inteiro que a tela mostra: os 5 números, o concurso e a data.
const VISTO = { numero: '33701', concurso: 6128, data: '2026-12-23' };

test('confirmar: manda o número e o resultado que a tela mostrou, e a recusa chega como o banco escreveu', async () => {
  const a = acoes({ data: 'confirmada' });
  assert.match((await a.confirmarSorteio(null, { edicao: EDICAO, numero: '33700', resultado: VISTO })).ok, /confirmado/i);
  assert.deepEqual(a.chamadas, [{ nome: 'admin_premiado_confirmar', args: { p_edicao: EDICAO, p_numero_visto: '33700', p_resultado_visto: VISTO } }]);
  const b = acoes({ data: 'sem_ganhador' });
  assert.match((await b.confirmarSorteio(null, { edicao: EDICAO, numero: null, resultado: VISTO })).ok, /sem ganhador/);
  assert.equal(b.chamadas[0].args.p_numero_visto, null, 'sem ganhador vai nulo, não texto vazio');
  const mudou = { code: '40001', message: 'O resultado mudou. Confira de novo.' };
  assert.equal((await acoes({ erro: mudou }).confirmarSorteio(null, { edicao: EDICAO, numero: '33700', resultado: VISTO })).erro, mudou.message);
  for (const ruim of [{ edicao: 'x', numero: '33700', resultado: VISTO }, { edicao: EDICAO, numero: '3370', resultado: VISTO }, { edicao: EDICAO, numero: '33700', resultado: null }, { edicao: EDICAO, numero: '33700', resultado: '33701' }, { edicao: EDICAO, numero: '33700', resultado: { ...VISTO, numero: '3370' } }, { edicao: EDICAO, numero: '', resultado: VISTO }]) {
    const c = acoes({ data: 'confirmada' });
    assert.ok((await c.confirmarSorteio(null, ruim)).erro, JSON.stringify(ruim));
    assert.deepEqual(c.chamadas, []);
  }
});

test('a janela de confirmar diz o número, e vale o que ela mostrou mesmo que a tela mude por baixo', async () => {
  const enviados = [], perguntas = [];
  let responder;
  const { FormConfirmar } = carregar('src/app/admin/premiado/formularios.tsx', {
    react: { ...React, useRef: () => ({ current: null }), useEffect: () => {}, useActionState: () => [null, (dados) => enviados.push(dados), false], startTransition: (f) => f() },
    '@/components/ui/confirmar': { useConfirmar: () => (p) => { perguntas.push(p); return new Promise((ok) => { responder = ok; }); }, confirmarAntes: () => () => {} },
    '@/app/admin/configuracoes/actions': {}, './actions': {}, '@/app/admin/imagens-actions': {},
  });
  const botao = (no) => (!no || typeof no !== 'object' ? null : Array.isArray(no) ? no.map(botao).find(Boolean) : no.props?.onClick ? no : botao(no.props?.children));
  const props = { edicao: EDICAO, numero: '33700', resultado: VISTO, aberto: true };
  const clique = botao(FormConfirmar(props)).props.onClick();
  props.numero = '11111'; props.resultado = { ...VISTO, numero: '22222' };
  assert.match(perguntas[0].titulo, /33700/);
  assert.match(perguntas[0].texto, /Depois de confirmar, o resultado aparece no site e não muda mais\./);
  responder(true);
  await clique;
  assert.deepEqual(enviados, [{ edicao: EDICAO, numero: '33700', resultado: VISTO }]);
  const naoQuis = botao(FormConfirmar({ edicao: EDICAO, numero: null, resultado: VISTO, aberto: true })).props.onClick();
  assert.match(perguntas[1].titulo, /sem ganhador/);
  responder(false);
  await naoQuis;
  assert.equal(enviados.length, 1, 'cancelar não envia');
});

test('entrega: foto só vai com a autorização marcada, e a mensagem só fala da foto quando ela está no site', async () => {
  const mandar = async (campos, data = { foto_no_site: false, foto_retirada: null }, op = {}) => { const a = acoes({ data, ...op }); const r = await a.salvarEntrega(null, formulario({ edicao: EDICAO, ...campos })); return { r, a, args: a.chamadas[0]?.args }; };
  const foto = 'https://fotos.test/g.webp', comFoto = { entregue: 'on', autorizada: 'on', foto_ganhador_url: foto };
  assert.deepEqual((await mandar(comFoto)).args, { p_edicao: EDICAO, p_entregue: true, p_foto: foto, p_autorizada: true });
  assert.deepEqual((await mandar({ foto_ganhador_url: foto })).args, { p_edicao: EDICAO, p_entregue: false, p_foto: null, p_autorizada: false });
  assert.equal((await mandar(comFoto, { foto_no_site: true, foto_retirada: null })).r.ok, 'Entrega salva. A foto aparece no resultado.');
  assert.equal((await mandar(comFoto)).r.ok, 'Entrega salva.', 'programa desligado, conta na lixeira ou sorteio mais novo: não promete');
  assert.equal((await mandar({ entregue: 'on' })).r.ok, 'Entrega salva.');
  const ruim = await mandar({ autorizada: 'on', foto_ganhador_url: 'http://fotos.test/g.webp' });
  assert.match(ruim.r.erro, /https/);
  assert.equal(ruim.args, undefined);
});

test('entrega: a foto trocada ou retirada é apagada depois de o banco aceitar; se falhar, a entrega continua salva e fica anotado', async () => {
  const antiga = 'https://fotos.test/user_g1/premiado/admin-1.webp', campos = { edicao: EDICAO, entregue: 'on' };
  const a = acoes({ data: { foto_no_site: false, foto_retirada: antiga } });
  assert.ok((await a.salvarEntrega(null, formulario(campos))).ok);
  assert.deepEqual([a.apagadas, a.falhas], [[antiga], []]);
  const falhou = acoes({ data: { foto_no_site: false, foto_retirada: antiga }, arquivoFalha: true });
  assert.equal((await falhou.salvarEntrega(null, formulario(campos))).ok, 'Entrega salva.');
  assert.deepEqual(falhou.falhas, ['limpeza_lixeira']);
  for (const op of [{ data: { foto_no_site: true, foto_retirada: null } }, { erro: { code: '55P03', message: 'Este sorteio está sendo mudado agora.' } }]) {
    const b = acoes(op);
    await b.salvarEntrega(null, formulario(campos));
    assert.deepEqual(b.apagadas, [], 'nada saiu do banco, nada sai do armazenamento');
  }
});

test('Sorteio: quem não é administrador não digita, não confirma e não registra entrega', async () => {
  const a = acoes({ semPermissao: true });
  await assert.rejects(a.digitarResultado(null, formulario({})), /NEXT_NOT_FOUND/);
  await assert.rejects(a.confirmarSorteio(null, {}), /NEXT_NOT_FOUND/);
  await assert.rejects(a.salvarEntrega(null, formulario({})), /NEXT_NOT_FOUND/);
  assert.deepEqual(a.chamadas, []);
});

test('Regras: desligado e sem regulamento publicado, avisa com o caminho; só informa', async () => {
  const ver = async (documentos, op = {}) => tela({ aba: 'regras', regiao: REGIAO }, { ...op, tabelas: { ...op.tabelas, documentos_legais: documentos } });
  const sem = await ver([]);
  assert.match(visivel(sem.html), /O regulamento ainda não foi publicado\./);
  assert.match(sem.html, /href="\/admin\/textos\?aba=termos&amp;doc=premiado"/);
  assert.ok(sem.html.indexOf('O regulamento ainda') < sem.html.indexOf('Ligar em Corrente'), 'acima do botão');
  assert.doesNotMatch(sem.html, /<button[^>]*disabled=""[^>]*>(?:<span[^>]*>)?Ligar em Corrente/, 'não impede');
  assert.deepEqual(sem.pedidos.find((p) => p.tabela === 'documentos_legais').filtros.find((f) => f[0] === 'eq'), ['eq', 'tipo', 'premiado']);
  assert.doesNotMatch((await ver([{ id: 'd1' }])).html, /regulamento ainda não/);
  assert.doesNotMatch((await ver([], LIGADO_NA_REGIAO)).html, /regulamento ainda não/);
  assert.doesNotMatch((await ver([], { falhas: ['documentos_legais'] })).html, /regulamento ainda não/, 'sem leitura, não afirma');
});
