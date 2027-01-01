const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const { tipoDe, tipoDaChave, valorDoForm, valorParaForm, CATALOGO, CHAVES_COM_CONFIRMACAO, OPCOES_FIXAS } = carregar('src/lib/admin/config.ts');
const { configGenericaEditavel, permiteExcecaoRegional } = carregar('src/lib/admin/config-visibilidade.ts');

// Banco de mentira: uma linha de configuração em memória. A gravação só acontece se o filtro de versão bater.
// Hoje ligar o Mercado Premiado é recusado: o sorteio ainda não existe. Isto mostra como fica depois dele.
const sorteioPronto = () => ({ '@/lib/premiado/regras': { ...carregar('src/lib/premiado/regras.ts'), SORTEIO_PRONTO: true } });
const SEM_SORTEIO = /^O sorteio do Mercado Premiado ainda não está pronto\. Até lá, ele não pode ser ligado\.$/;

function acoes(atual, { superAdmin = true, mais = {} } = {}) {
  const alteracoes = [];
  const db = {
    from(tabela) {
      // Ligar e desligar o Mercado Premiado lê o nome da região para dizer onde
      if (tabela === 'microrregioes') { const r = { select: () => r, eq: () => r, maybeSingle: async () => ({ data: { nome: 'Corrente' }, error: null }) }; return r; }
      assert.equal(tabela, 'configuracoes');
      const q = {
        filtros: {},
        upd: null,
        select() { return q; },
        eq(coluna, valor) { q.filtros[coluna] = valor; return q; },
        is() { return q; },
        not() { return q; },
        update(v) { q.upd = v; return q; },
        single: async () => ({ data: atual, error: null }),
        maybeSingle: async () => {
          const bate = q.filtros.id === 'config' && q.filtros.atualizado_em === atual.atualizado_em;
          if (!bate) return { data: null, error: null };
          alteracoes.push(q.upd);
          return { data: { id: 'config' }, error: null };
        },
      };
      return q;
    },
  };
  const api = carregar('src/app/admin/configuracoes/actions.ts', {
    '@/lib/admin/auth': {
      exigirAdmin: async () => ({ supabase: db, userId: 'admin' }),
      exigirSuperAdmin: async () => { if (!superAdmin) throw new Error('NEXT_NOT_FOUND'); return { supabase: db, userId: 'admin' }; },
    },
    'next/cache': { revalidatePath() {} }, ...mais,
  });
  return { ...api, alteracoes };
}

function formulario(campos) {
  const f = new FormData();
  f.set('id', 'config');
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

test('radar.prazos_horas é lista de números e a tela não a trata como mapa', () => {
  assert.equal(tipoDaChave('radar.prazos_horas', [24, 72, 168]), 'lista_de_numeros');
  assert.equal(tipoDe([24, 72, 168]), 'lista_de_numeros');
  assert.equal(tipoDe({ veiculo: 5000 }), 'mapa');
});

test('salvar radar.prazos_horas sem mexer grava a lista de números de volta', async () => {
  const atual = { chave: 'radar.prazos_horas', valor: [24, 72, 168], microrregiao_id: null, atualizado_em: 'v1' };
  const a = acoes(atual);
  const r = await a.salvarConfig(null, formulario({ valor: valorParaForm('lista_de_numeros', atual.valor), versao: 'v1' }));
  assert.ok(r.ok, r.erro);
  assert.deepEqual(a.alteracoes[0].valor, [24, 72, 168]);
});

test('um mapa salvo numa chave de lista de números é recusado sem gravar nada', async () => {
  const atual = { chave: 'radar.prazos_horas', valor: [24], microrregiao_id: null, atualizado_em: 'v1' };
  const a = acoes(atual);
  const r = await a.salvarConfig(null, formulario({ valor: 'a = 5', versao: 'v1' }));
  assert.ok(r.erro);
  assert.equal(a.alteracoes.length, 0);
});

test('lista de números recusa zero, negativo, texto, fração e lista vazia', () => {
  for (const ruim of ['0', '-3', 'abc', '2,5', '24\n0', '', '   ']) {
    assert.throws(() => valorDoForm('lista_de_numeros', ruim), undefined, `aceitou: ${JSON.stringify(ruim)}`);
  }
  assert.deepEqual(valorDoForm('lista_de_numeros', '24\n72\n168'), [24, 72, 168]);
});

test('ida e volta do formulário devolve o mesmo valor em cada chave do catálogo', () => {
  const exemplos = {
    'radar.prazos_horas': [24, 72, 168],
    'avulso.preco_centavos': 990,
    'busca.atalho_centavos': 0,
    'robo.orcamento_mensal_centavos': 3000,
    'radar_ia.orcamento_mensal_centavos': 3000,
  };
  for (const [chave, valor] of Object.entries(exemplos)) {
    const tipo = tipoDaChave(chave, valor);
    assert.deepEqual(valorDoForm(tipo, valorParaForm(tipo, valor)), valor, chave);
  }
});

test('preço em centavos: a pessoa digita reais; 9,90 grava 990 e 1.490 grava 149000', async () => {
  const atual = { chave: 'avulso.preco_centavos', valor: 990, microrregiao_id: null, atualizado_em: 'v1' };
  for (const ruim of ['9.9', '-5', '', 'abc', '9,999', '1,5,5']) {
    const a = acoes(atual);
    const r = await a.salvarConfig(null, formulario({ valor: ruim, versao: 'v1' }));
    assert.ok(r.erro, `aceitou ${JSON.stringify(ruim)}`);
    assert.equal(a.alteracoes.length, 0);
  }
  const a = acoes(atual);
  const r = await a.salvarConfig(null, formulario({ valor: '9,90', versao: 'v1' }));
  assert.ok(r.ok, r.erro);
  assert.equal(a.alteracoes[0].valor, 990);
  assert.equal(typeof a.alteracoes[0].valor, 'number');
  const b = acoes(atual);
  assert.ok((await b.salvarConfig(null, formulario({ valor: '1.490', versao: 'v1' }))).ok);
  assert.equal(b.alteracoes[0].valor, 149000);
});

test('o formulário de centavos mostra reais, não centavos', () => {
  assert.equal(valorParaForm('centavos', 990), '9,90');
  assert.equal(valorParaForm('centavos', 149000), '1490,00');
  assert.equal(valorParaForm('centavos', null), '');
});

test('valor estragado de radar.prazos_horas (mapa) abre como lista de números e não quebra a tela', () => {
  assert.equal(valorParaForm(tipoDaChave('radar.prazos_horas', { 0: 24, 1: 72 }), { 0: 24, 1: 72 }), '24\n72');
  assert.equal(valorParaForm('lista_de_numeros', null), '');
});

test('limite da Lia recusa acima do teto e diz o teto da chave', async () => {
  const atual = { chave: 'robo.lojista_creditos_full', valor: 10, microrregiao_id: null, atualizado_em: 'v1' };
  const a = acoes(atual);
  const r = await a.salvarConfig(null, formulario({ valor: '1001', versao: 'v1' }));
  assert.match(r.erro, /de zero a 1\.000/);
  assert.equal(a.alteracoes.length, 0);
  const imagem = { chave: 'robo.max_geracoes_imagem_mes', valor: 10, microrregiao_id: null, atualizado_em: 'v1' };
  const b = acoes(imagem);
  assert.ok((await b.salvarConfig(null, formulario({ valor: '100000', versao: 'v1' }))).ok);
  const c = acoes(imagem);
  assert.match((await c.salvarConfig(null, formulario({ valor: '100001', versao: 'v1' }))).erro, /de zero a 100\.000/);
});

test('número com milhar brasileiro: 1.500 vira 1500, 100.000 vira 100000 e 1,5 vira 1.5', () => {
  assert.equal(valorDoForm('numero', '1.500'), 1500);
  assert.equal(valorDoForm('numero', '100.000'), 100000);
  assert.equal(valorDoForm('numero', '1,5'), 1.5);
  assert.equal(valorDoForm('numero', '1.500.000'), 1500000);
  assert.throws(() => valorDoForm('numero', '1.5'), /ponto só para milhar/);
  assert.throws(() => valorDoForm('numero', '1,5,5'), /Digite um número/);
});

test('avulso.publico só aceita as opções fixas: Todos com maiúscula é recusado', async () => {
  assert.deepEqual(OPCOES_FIXAS['avulso.publico'].map((o) => o.valor), ['pf', 'todos']);
  const atual = { chave: 'avulso.publico', valor: 'pf', microrregiao_id: null, atualizado_em: 'v1' };
  const recusado = acoes(atual);
  assert.ok((await recusado.salvarConfig(null, formulario({ valor: 'Todos', versao: 'v1' }))).erro);
  assert.equal(recusado.alteracoes.length, 0);
  const aceito = acoes(atual);
  assert.ok((await aceito.salvarConfig(null, formulario({ valor: 'todos', versao: 'v1' }))).ok);
  assert.equal(aceito.alteracoes[0].valor, 'todos');
});

test('limites de créditos da Lia recusam negativo e fração, aceitam zero', async () => {
  const atual = { chave: 'robo.lojista_creditos_full', valor: 10, microrregiao_id: null, atualizado_em: 'v1' };
  for (const ruim of ['-1', '1.5']) {
    const a = acoes(atual);
    assert.ok((await a.salvarConfig(null, formulario({ valor: ruim, versao: 'v1' }))).erro, ruim);
    assert.equal(a.alteracoes.length, 0);
  }
  const a = acoes(atual);
  assert.ok((await a.salvarConfig(null, formulario({ valor: '0', versao: 'v1' }))).ok);
  assert.equal(a.alteracoes[0].valor, 0);
});

test('chaves de limite da Lia não oferecem exceção regional, nem as que o banco só lê na linha geral', () => {
  for (const chave of ['robo.lojista_creditos_full', 'robo.max_geracoes_imagem_mes', 'radar_ia.ativa', 'verificacao.whatsapp_loja', 'conversas.ativa']) {
    assert.equal(permiteExcecaoRegional(chave), false, chave);
    assert.equal(configGenericaEditavel(chave, true), false, chave);
  }
  assert.equal(permiteExcecaoRegional('radar.dias_pedido'), true);
});

test('o formulário manda a versão lida e recusa quando outra pessoa salvou antes', async () => {
  const atual = { chave: 'hoje.max_tarefas', valor: 10, microrregiao_id: null, atualizado_em: 'v2' };
  const velha = acoes(atual);
  const r = await velha.salvarConfig(null, formulario({ valor: '12', versao: 'v1' }));
  assert.match(r.erro, /Outra pessoa mudou este ajuste/);
  assert.equal(velha.alteracoes.length, 0);
  const semVersao = acoes(atual);
  assert.ok((await semVersao.salvarConfig(null, formulario({ valor: '12' }))).erro);
  assert.equal(semVersao.alteracoes.length, 0);
  const igual = acoes(atual);
  assert.ok((await igual.salvarConfig(null, formulario({ valor: '12', versao: 'v2' }))).ok);
  assert.equal(igual.alteracoes[0].valor, 12);
});

test('asaas.ambiente: quem não é o administrador principal não grava nada', async () => {
  const atual = { chave: 'asaas.ambiente', valor: 'sandbox', microrregiao_id: null, atualizado_em: 'v1' };
  const comum = acoes(atual, { superAdmin: false });
  const r = await comum.salvarConfig(null, formulario({ valor: 'producao', versao: 'v1' }));
  assert.ok(r.erro);
  assert.equal(comum.alteracoes.length, 0);
  const principal = acoes(atual, { superAdmin: true });
  assert.ok((await principal.salvarConfig(null, formulario({ valor: 'producao', versao: 'v1' }))).ok);
  assert.equal(principal.alteracoes[0].valor, 'producao');
});

test('chaves que mudam cobrança ou mensagem para todos pedem confirmação, e asaas.ambiente é uma delas', () => {
  assert.ok(CHAVES_COM_CONFIRMACAO.has('asaas.ambiente'));
  assert.ok(CHAVES_COM_CONFIRMACAO.has('avulso.preco_centavos'));
  assert.equal(CHAVES_COM_CONFIRMACAO.has('busca.facetas_ativas'), false);
  assert.ok(Object.keys(CATALOGO).every((c) => typeof CATALOGO[c] === 'string'));
});

const novas = carregar('src/lib/admin/config.ts');
const visibilidade = carregar('src/lib/admin/config-visibilidade.ts');

const LISTAS_DE_TEXTO = [
  'moderacao.palavras_bloqueadas', 'moderacao.termos_sensiveis_anuncios', 'planos.perguntas_frequentes',
  'radar.avisos_escolha', 'radar.avisos_ligados', 'robo.sugestoes', 'robo.temas_proibidos',
  'vitrine.banner_cores', 'vitrine.formas_pagamento',
];

test('lista de textos guardada como objeto abre como lista e pode ser consertada pela tela', async () => {
  for (const chave of LISTAS_DE_TEXTO) {
    assert.equal(novas.tipoDaChave(chave, { 0: 'um', 1: 'dois' }), 'lista', chave);
  }
  assert.equal(novas.valorParaForm('lista', { 0: 'arma', 1: 'droga' }), 'arma\ndroga');
  assert.equal(novas.valorParaForm('lista', null), '');
  const estragada = { chave: 'moderacao.palavras_bloqueadas', valor: { 0: 'arma' }, microrregiao_id: null, atualizado_em: 'v1' };
  const a = acoes(estragada);
  const r = await a.salvarConfig(null, formulario({ valor: 'arma\ndroga', versao: 'v1' }));
  assert.ok(r.ok, r.erro);
  assert.deepEqual(a.alteracoes[0].valor, ['arma', 'droga']);
});

test('as sete chaves novas têm o tipo certo e seus grupos têm nome na tela', () => {
  assert.equal(novas.tipoDaChave('documentos.acesso_restrito', false), 'simnao');
  assert.equal(novas.tipoDaChave('robo.exigir_sem_retencao', true), 'simnao');
  assert.equal(novas.tipoDaChave('conversas.radar_exige_plano', false), 'simnao');
  assert.equal(novas.tipoDaChave('whatsapp.exigir_confirmacao', true), 'simnao');
  assert.equal(novas.tipoDaChave('conversas.leitura_apos_decisao_dias', 0), 'numero');
  assert.equal(novas.tipoDaChave('falhas.rotina_sem_rodar_horas', 48), 'numero');
  assert.equal(novas.tipoDaChave('radar.whatsapp_texto_versao', 'avisos-whatsapp-v1'), 'texto');
  for (const grupo of ['falhas', 'privacidade', 'whatsapp']) assert.ok(novas.NOMES_GRUPO[grupo], grupo);
});

test('dias e horas de chaves novas são inteiros: fração e negativo não são gravados', async () => {
  const dias = { chave: 'conversas.leitura_apos_decisao_dias', valor: 0, microrregiao_id: null, atualizado_em: 'v1' };
  for (const ruim of ['1,5', '-1', 'abc', '3651']) {
    const a = acoes(dias);
    assert.ok((await a.salvarConfig(null, formulario({ valor: ruim, versao: 'v1' }))).erro, ruim);
    assert.equal(a.alteracoes.length, 0);
  }
  assert.ok((await acoes(dias).salvarConfig(null, formulario({ valor: '30', versao: 'v1' }))).ok);
  const horas = { chave: 'falhas.rotina_sem_rodar_horas', valor: 48, microrregiao_id: null, atualizado_em: 'v1' };
  // O banco trata 0 como 48 em silêncio: a tela recusa zero para não gravar o que não vale.
  for (const ruim of ['0', '-2', '2,5']) {
    const a = acoes(horas);
    assert.ok((await a.salvarConfig(null, formulario({ valor: ruim, versao: 'v1' }))).erro, ruim);
    assert.equal(a.alteracoes.length, 0);
  }
  assert.ok((await acoes(horas).salvarConfig(null, formulario({ valor: '72', versao: 'v1' }))).ok);
});

test('texto de versão do aviso de WhatsApp não pode ficar vazio', async () => {
  const atual = { chave: 'radar.whatsapp_texto_versao', valor: 'avisos-whatsapp-v1', microrregiao_id: null, atualizado_em: 'v1' };
  const a = acoes(atual);
  assert.ok((await a.salvarConfig(null, formulario({ valor: '  ', versao: 'v1' }))).erro);
  assert.equal(a.alteracoes.length, 0);
  assert.ok((await acoes(atual).salvarConfig(null, formulario({ valor: 'avisos-whatsapp-v2', versao: 'v1' }))).ok);
});

test('documentos.acesso_restrito só o administrador principal altera; as quatro chaves de regra pedem confirmação', async () => {
  const atual = { chave: 'documentos.acesso_restrito', valor: false, microrregiao_id: null, atualizado_em: 'v1' };
  const comum = acoes(atual, { superAdmin: false });
  assert.ok((await comum.salvarConfig(null, formulario({ valor: 'true', versao: 'v1' }))).erro);
  assert.equal(comum.alteracoes.length, 0);
  assert.ok((await acoes(atual).salvarConfig(null, formulario({ valor: 'true', versao: 'v1' }))).ok);
  for (const chave of ['documentos.acesso_restrito', 'robo.exigir_sem_retencao', 'conversas.radar_exige_plano', 'whatsapp.exigir_confirmacao']) {
    assert.ok(novas.CHAVES_COM_CONFIRMACAO.has(chave), chave);
  }
  assert.ok(novas.CHAVES_SO_ADMIN_PRINCIPAL.has('asaas.ambiente'));
  assert.ok(novas.CHAVES_SO_ADMIN_PRINCIPAL.has('documentos.acesso_restrito'));
});

test('chaves que o banco lê só na linha geral não oferecem exceção regional; robo.exigir_sem_retencao aceita', () => {
  for (const chave of ['documentos.acesso_restrito', 'conversas.radar_exige_plano', 'conversas.leitura_apos_decisao_dias', 'whatsapp.exigir_confirmacao', 'falhas.rotina_sem_rodar_horas', 'radar.whatsapp_texto_versao']) {
    assert.equal(visibilidade.permiteExcecaoRegional(chave), false, chave);
  }
  assert.equal(visibilidade.permiteExcecaoRegional('robo.exigir_sem_retencao'), true);
});

test('asaas.ambiente diz o efeito: Produção cobra de verdade', () => {
  assert.equal(novas.efeitoDaMudanca('asaas.ambiente', 'texto', 'producao'), 'Produção cobra de verdade.');
  assert.equal(novas.efeitoDaMudanca('asaas.ambiente', 'texto', 'sandbox'), 'Teste (sandbox) não cobra de verdade.');
});

test('valor zero em chave onde zero desliga diz que desliga', () => {
  assert.equal(novas.efeitoDaMudanca('avulso.preco_centavos', 'centavos', '0,00'), 'Com zero, o anúncio avulso deixa de ser oferecido.');
  assert.equal(novas.efeitoDaMudanca('robo.max_geracoes_imagem_mes', 'numero', '0'), 'Com zero, a Lia para de gerar imagens.');
  assert.equal(novas.efeitoDaMudanca('robo.lojista_tentativas_dia', 'numero', '0'), 'Com zero, a Lia fica desligada para a conta.');
  assert.equal(novas.efeitoDaMudanca('avulso.preco_centavos', 'centavos', '9,90'), undefined);
});

test('pergunta de confirmação mostra em reais o que o servidor gravaria; valor recusado não vira pergunta', () => {
  const { valorGravadoLegivel } = carregar('src/lib/admin/config.ts');
  assert.equal(valorGravadoLegivel('centavos', '1.490'), '1490,00');
  assert.equal(valorGravadoLegivel('centavos', '9,90'), '9,90');
  assert.equal(valorGravadoLegivel('centavos', '9.90'), null);
  assert.equal(valorGravadoLegivel('centavos', ''), null);
  assert.equal(valorGravadoLegivel('numero', '5'), null);
});

const PREMIADO = {
  'premiado.ligado': false, 'premiado.numeros_captura': 1, 'premiado.numeros_indicou': 5, 'premiado.numeros_indicado': 2,
  'premiado.numeros_anuncio_primeiro': 5, 'premiado.numeros_anuncio_outros': 1, 'premiado.numeros_loja': 5,
  'premiado.loja_anuncios_minimo': 3, 'premiado.numeros_radar': 3, 'premiado.numeros_vendido': 1, 'premiado.vendidos_maximo': 5,
  'premiado.anuncio_dias_minimo': 7, 'premiado.dias_captura': [1, 5], 'premiado.limite_periodo': 0,
  'premiado.exigir_acao_real': false, 'premiado.indicacoes_dia_alerta': 10,
};

test('Mercado Premiado: fora do formulário genérico, mas a tela própria grava o valor e a exceção da região', async () => {
  assert.equal(novas.NOMES_GRUPO.premiado, 'Mercado Premiado');
  for (const [chave, valor] of Object.entries(PREMIADO)) {
    const tipo = typeof valor === 'boolean' ? 'simnao' : Array.isArray(valor) ? 'dias_da_semana' : 'numero';
    assert.equal(novas.CATALOGO[chave], tipo, chave);
    assert.equal(configGenericaEditavel(chave), false, chave);
    assert.equal(configGenericaEditavel(chave, true), false, chave);
    assert.equal(permiteExcecaoRegional(chave), true, chave);
    for (const microrregiao_id of [null, 'regiao']) {
      const a = acoes({ chave, valor, microrregiao_id, atualizado_em: 'v1' }, { mais: sorteioPronto() });
      const r = await a.salvarConfig(null, formulario({ valor: valorParaForm(tipo, valor), versao: 'v1' }));
      assert.ok(r.ok, `${chave}: ${r.erro}`);
      assert.deepEqual(a.alteracoes[0].valor, valor, chave);
    }
  }
});

test('Mercado Premiado: a exceção regional é criada pela mesma ação e a régua antifraude segue fora do site', async () => {
  const inseridas = [];
  const bases = { 'premiado.ligado': { publico: true, valor: false }, 'premiado.indicacoes_dia_alerta': { publico: false, valor: 10 } };
  let chave;
  const q = {
    select: () => q, eq: (coluna, v) => { if (coluna === 'chave') chave = v; return q; }, is: () => q,
    single: async () => ({ data: { grupo: 'premiado', descricao: 'd', ...bases[chave] }, error: null }),
    maybeSingle: async () => ({ data: { nome: 'Corrente' }, error: null }),
    insert: async (linha) => { inseridas.push(linha); return { error: null }; },
  };
  const { criarExcecao } = carregar('src/app/admin/configuracoes/actions.ts', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase: { from: () => q }, userId: 'admin' }), exigirSuperAdmin: async () => assert.fail('não precisa') },
    'next/cache': { revalidatePath() {} }, ...sorteioPronto(),
  });
  for (const [nome, valor] of [['premiado.ligado', 'true'], ['premiado.indicacoes_dia_alerta', '20']]) {
    const r = await criarExcecao(null, formulario({ chave: nome, microrregiao_id: 'regiao', valor }));
    assert.equal(r.ok, nome === 'premiado.ligado' ? 'Mercado Premiado ligado em Corrente.' : 'Exceção criada para a região.', r.erro);
  }
  const comum = { microrregiao_id: 'regiao', grupo: 'premiado', descricao: 'd', atualizado_por: 'admin' };
  assert.deepEqual(inseridas, [
    { ...comum, chave: 'premiado.ligado', valor: true, publico: true },
    { ...comum, chave: 'premiado.indicacoes_dia_alerta', valor: 20, publico: false },
  ]);
});

test('Mercado Premiado: quantidades são inteiros de 0 a 100; o limite por pessoa vai a 100.000', async () => {
  for (const [chave, valor] of Object.entries(PREMIADO).filter(([, v]) => typeof v === 'number')) {
    const teto = chave === 'premiado.limite_periodo' ? 100000 : 100;
    const atual = { chave, valor, microrregiao_id: null, atualizado_em: 'v1' };
    for (const ruim of ['-1', '1,5', String(teto + 1)]) {
      const a = acoes(atual);
      assert.ok((await a.salvarConfig(null, formulario({ valor: ruim, versao: 'v1' }))).erro, `${chave} aceitou ${ruim}`);
      assert.equal(a.alteracoes.length, 0);
    }
    for (const bom of ['0', String(teto)]) assert.ok((await acoes(atual).salvarConfig(null, formulario({ valor: bom, versao: 'v1' }))).ok, `${chave} recusou ${bom}`);
  }
});

test('Mercado Premiado: enquanto o sorteio não está pronto, o servidor recusa ligar, no geral e na região; desligar funciona', async () => {
  for (const microrregiao_id of [null, 'regiao']) {
    const a = acoes({ chave: 'premiado.ligado', valor: false, microrregiao_id, atualizado_em: 'v1' });
    assert.match((await a.salvarConfig(null, formulario({ valor: 'true', versao: 'v1' }))).erro, SEM_SORTEIO);
    assert.equal(a.alteracoes.length, 0);
    const b = acoes({ chave: 'premiado.ligado', valor: true, microrregiao_id, atualizado_em: 'v1' });
    assert.ok((await b.salvarConfig(null, formulario({ valor: 'false', versao: 'v1' }))).ok);
  }
  const q = { select: () => q, eq: () => q, is: () => q, single: async () => ({ data: { grupo: 'premiado', valor: false, publico: true }, error: null }), insert: async () => assert.fail('não grava') };
  const { criarExcecao } = carregar('src/app/admin/configuracoes/actions.ts', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase: { from: () => q }, userId: 'admin' }) }, 'next/cache': { revalidatePath() {} },
  });
  assert.match((await criarExcecao(null, formulario({ chave: 'premiado.ligado', microrregiao_id: 'regiao', valor: 'true' }))).erro, SEM_SORTEIO);
});

// Banco de mentira com as duas linhas de "premiado.ligado" (geral e região) e o nome da região
function ligarNaRegiao({ geral, regional, pronto = true, semNome = false, falhaGeral = false }) {
  const gravadas = [];
  const linha = { geral: { id: 'g', chave: 'premiado.ligado', grupo: 'premiado', valor: geral, microrregiao_id: null, atualizado_em: 'v1' },
    regional: { id: 'r', chave: 'premiado.ligado', grupo: 'premiado', valor: regional, microrregiao_id: 'regiao', atualizado_em: 'v1' } };
  const from = (tabela) => {
    let acao = 'ler', alvo = 'geral';
    const q = { select: () => q, not: () => q, is: () => { alvo = 'geral'; return q; },
      eq: (c, v) => { if (c === 'id' && tabela === 'configuracoes') alvo = v === 'g' ? 'geral' : 'regional'; return q; },
      update: (d) => { acao = 'mudar'; gravadas.push(d); return q; }, delete: () => { acao = 'apagar'; return q; },
      insert: async (d) => { gravadas.push(d); return { error: null }; },
      single: async () => q.maybeSingle(),
      maybeSingle: async () => {
        if (tabela === 'microrregioes') return semNome ? { data: null, error: { message: 'x' } } : { data: { nome: 'Corrente' }, error: null };
        if (acao === 'apagar') gravadas.push('apagou');
        if (acao === 'ler' && alvo === 'geral' && falhaGeral) return { data: null, error: { message: 'x' } };
        return { data: linha[alvo], error: null };
      } };
    return q;
  };
  const api = carregar('src/app/admin/configuracoes/actions.ts', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase: { from }, userId: 'admin' }) }, 'next/cache': { revalidatePath() {} },
    ...(pronto ? sorteioPronto() : {}),
  });
  return { ...api, gravadas };
}

test('Mercado Premiado: tirar a exceção desligada não liga a região enquanto o sorteio não está pronto', async () => {
  const remover = async (op) => { const a = ligarNaRegiao(op); return { r: await a.removerExcecao(null, formulario({ id: 'r' })), gravadas: a.gravadas }; };
  for (const op of [{ geral: true, regional: false }, { geral: false, regional: false, falhaGeral: true }].map((o) => ({ ...o, pronto: false }))) {
    const { r, gravadas } = await remover(op);
    assert.match(r.erro, /ainda não está pronto|Não foi possível/);
    assert.deepEqual(gravadas, [], 'nada apagado');
  }
  assert.match((await remover({ geral: true, regional: false, pronto: false })).r.erro, SEM_SORTEIO);
  for (const op of [{ geral: false, regional: true, pronto: false }, { geral: true, regional: false }]) {
    const { r, gravadas } = await remover(op);
    assert.ok(r.ok, r.erro);
    assert.deepEqual(gravadas, ['apagou']);
  }
});

test('Mercado Premiado: ligar e desligar dizem o que mudou e onde, nas duas formas de gravar', async () => {
  const mudar = (op, valor) => ligarNaRegiao({ geral: false, ...op }).salvarConfig(null, formulario({ id: 'r', valor, versao: 'v1' }));
  assert.deepEqual(await mudar({ regional: false }, 'true'), { ok: 'Mercado Premiado ligado em Corrente.' });
  assert.deepEqual(await mudar({ regional: true }, 'false'), { ok: 'Mercado Premiado desligado em Corrente.' });
  const criar = (valor, op) => ligarNaRegiao({ geral: true, ...op }).criarExcecao(null, formulario({ chave: 'premiado.ligado', microrregiao_id: 'regiao', valor }));
  assert.deepEqual(await criar('false'), { ok: 'Mercado Premiado desligado em Corrente.' });
  assert.deepEqual(await criar('true', { semNome: true }), { ok: 'Mercado Premiado ligado nesta região.' }, 'sem o nome, a gravação continua valendo');
});

test('Mercado Premiado: dias da semana são de 0 a 6, pelo menos um, sem repetir, e a mensagem não fala em horas', async () => {
  const atual = { chave: 'premiado.dias_captura', valor: [1, 5], microrregiao_id: null, atualizado_em: 'v1' };
  const varios = (...dias) => { const f = formulario({ versao: 'v1' }); for (const d of dias) f.append('valor', d); return f; };
  for (const ruim of [['7'], ['-1'], ['1,5'], ['segunda'], ['1', '24'], [], ['']]) {
    const a = acoes(atual);
    const r = await a.salvarConfig(null, varios(...ruim));
    assert.match(r.erro ?? '', /dia/, `aceitou ${ruim}`);
    assert.doesNotMatch(r.erro, /hora|prazo/i);
    assert.equal(a.alteracoes.length, 0);
  }
  const a = acoes(atual);
  assert.ok((await a.salvarConfig(null, varios('6', '0', '3', '3'))).ok);
  assert.deepEqual(a.alteracoes[0].valor, [0, 3, 6]);
  const { nomesDosDias } = carregar('src/lib/admin/config.ts');
  assert.equal(nomesDosDias([1, 5]), 'segunda e sexta');
  assert.equal(nomesDosDias([0, 3, 6]), 'domingo, quarta e sábado');
  assert.equal(nomesDosDias('estragado'), 'nenhum dia');
});
