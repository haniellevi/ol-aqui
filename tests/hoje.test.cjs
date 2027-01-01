const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

function banco({ falha, vencidas = [], testes = [], lojas = [], atendimentos = 0, filaLojas = [], falhaFilaLojas = false, premiado = { total: 0, itens: [] }, falhasAbertas = [], sorteios = [] } = {}) {
  const consultas = [];
  return {
    consultas,
    rpc: async (nome, args) => nome === 'admin_premiado_sorteios'
      ? (consultas.push({ sorteios: args }), sorteios ? { data: sorteios, error: null } : { data: null, error: { code: 'XX000', message: 'offline' } })
      : nome === 'admin_falhas_abertas' ? { data: falhasAbertas, error: null }
      : nome === 'admin_premiado_indicacoes'
      ? (consultas.push({ rpc: nome, args }), premiado ? { data: premiado, error: null } : { data: null, error: { code: 'XX000', message: 'offline' } })
      : nome === 'admin_fila_verificacao_loja'
      ? (falhaFilaLojas ? { data: null, error: { code: '42501', message: 'offline' } } : { data: filaLojas, error: null })
      : { data: [], error: null },
    from(tabela) {
      const filtros = [];
      let colunas = '', opcoes;
      const q = {
        select(c, o) { colunas = c; opcoes = o; return q; },
        order() { return q; }, limit() { return q; },
        eq(...a) { filtros.push(['eq', ...a]); return q; },
        is(...a) { filtros.push(['is', ...a]); return q; },
        gt() { return q; }, lt() { return q; }, gte() { return q; }, lte() { return q; },
        in() { return q; }, not() { return q; },
        then(resolve) {
          consultas.push({ tabela, colunas, filtros });
          if (['vitrines_lojas', 'pagamentos'].includes(tabela) && /\bwhatsapp\b/.test(colunas)) return resolve({ data: null, error: { code: '42501', message: 'permission denied for table vitrines_lojas' } });
          if (tabela === falha) return resolve({ data: null, error: { message: 'offline' }, count: null });
          if (colunas.includes('anuncios(count)')) return resolve({ data: null, error: { code: '42501' } });
          if (tabela === 'vitrines_lojas' && colunas.includes('anuncios!vitrine_id(id)')) {
            const semAnuncios = filtros.some(([op, k, v]) => op === 'is' && k === 'anuncios' && v === null);
            return resolve({ data: semAnuncios ? lojas.filter(l => !l.anuncios.length) : lojas, error: null });
          }
          const data = tabela === 'pagamentos' ? vencidas : tabela === 'vitrines_lojas' ? testes : [];
          return resolve({ data, error: null, count: tabela === 'atendimentos_anuncio' ? atendimentos : opcoes?.head ? 0 : null });
        },
      };
      return q;
    },
  };
}

const agora = new Date('2026-11-10T20:00:00Z');
const { tarefasDeHoje } = carregar('src/lib/admin/hoje.ts', { '@/lib/falhas': { registrarFalha: async () => {} } });

test('Hoje carrega com os privilégios reais, sem consultar contatos privados', async () => {
  const db = banco();
  const r = await tarefasDeHoje(db, agora);
  assert.equal(r.erro, false);
  assert.deepEqual(r.tarefas, []);
  assert.ok(db.consultas.filter(q => ['vitrines_lojas', 'pagamentos'].includes(q.tabela)).every(q => !/\bwhatsapp\b/.test(q.colunas)));
});

test('Hoje preserva tarefas carregadas quando outra origem falha', async () => {
  const r = await tarefasDeHoje(banco({ falha: 'funil_lojistas', testes: [{ id: 'loja', nome: 'Loja', teste_expira_em: '2026-11-11T20:00:00Z' }] }), agora);
  assert.equal(r.erro, true);
  assert.equal(r.tarefas[0].tipo, 'teste_acabando');
});

test('Hoje só oferece cobranças vencidas de produção', async () => {
  const db = banco();
  await tarefasDeHoje(db, agora);
  const q = db.consultas.find(q => q.tabela === 'pagamentos');
  assert.match(q.colunas, /asaas_criacoes!inner/);
  assert.ok(q.filtros.some(f => f[0] === 'eq' && f[1] === 'asaas_criacoes.ambiente' && f[2] === 'producao'));
});

test('Hoje mostra atendimento humano como pendência que precisa ser resolvida', async () => {
  const r = await tarefasDeHoje(banco({ atendimentos: 2 }), agora);
  const t = r.tarefas.find(t => t.tipo === 'atendimento');
  assert.ok(t);
  assert.equal(t.adiavel, false);
  assert.equal(t.acao.href, '/admin/anuncios/conversas');
});

test('Hoje não anuncia ausência de pendências quando a consulta falha', async () => {
  const simples = tag => props => React.createElement(tag, null, props.children);
  const { default: Page } = carregar('src/app/admin/hoje/page.tsx', {
    '@/lib/admin/equipe': { exigirTela: async () => ({ supabase: {} }) },
    '@/lib/admin/hoje': { hojeLocal: () => '2026-11-10', NOME_TIPO: {}, quandoFoi: () => '', tarefasDeHoje: async () => ({ tarefas: [], total: 0, feitas: 0, erro: true, falhas: ['Lojas'], max: 10, falhasAbertas: [], ultimaChecagem: null }) },
    '@/components/admin/ui': { Aviso: simples('div'), Titulo: simples('h1'), Numero: simples('div') },
    '@/components/ui/badge': { Badge: simples('span') },
    '@/components/ui/botao': { Botao: simples('button') },
    '@/components/ui/vazio': { Vazio: props => React.createElement('div', null, props.titulo, props.texto, props.children) },
    './botoes': { BotaoFeito: simples('button'), BotaoDesfazer: simples('button') },
  });
  const html = renderToStaticMarkup(await Page());
  assert.doesNotMatch(html, /Nada pendente agora|Tudo feito por hoje/);
  assert.match(html, /não|Não/);
});

test('Hoje junta as lojas esperando a equipe numa tarefa só, que não se adia', async () => {
  const r = await tarefasDeHoje(banco({ filaLojas: [{ id: 'a', atrasada: false }, { id: 'b', atrasada: false }] }), agora);
  const t = r.tarefas.find(t => t.tipo === 'verificacao_loja');
  assert.ok(t);
  assert.equal(t.adiavel, false);
  assert.equal(t.acao.href, '/admin/lojas#fila-lojas');
  assert.match(t.titulo, /^2 /);
  assert.notEqual(t.urgente, true);
  assert.equal(r.erro, false);
});

test('Hoje marca como urgente quando há loja atrasada e fala no singular com uma só', async () => {
  const r = await tarefasDeHoje(banco({ filaLojas: [{ id: 'a', atrasada: true }] }), agora);
  const t = r.tarefas.find(t => t.tipo === 'verificacao_loja');
  assert.equal(t.urgente, true);
  assert.match(t.titulo, /^1 loja /);
  assert.match(t.detalhe, /atrasad/i);
});

test('Hoje não cria tarefa de loja com a fila vazia e tem nome para o tipo', async () => {
  const r = await tarefasDeHoje(banco(), agora);
  assert.equal(r.tarefas.some(t => t.tipo === 'verificacao_loja'), false);
  const { NOME_TIPO } = carregar('src/lib/admin/hoje.ts', { '@/lib/falhas': { registrarFalha: async () => {} } });
  assert.ok(NOME_TIPO.verificacao_loja);
});

test('Hoje avisa quando não deu para conferir as lojas em verificação, sem perder as outras tarefas', async () => {
  const r = await tarefasDeHoje(banco({ falhaFilaLojas: true, atendimentos: 1 }), agora);
  assert.equal(r.erro, true);
  assert.ok(r.falhas.includes('Lojas em verificação'));
  assert.ok(r.tarefas.some(t => t.tipo === 'atendimento'));
  assert.equal(r.tarefas.some(t => t.tipo === 'verificacao_loja'), false);
});

test('Hoje filtra lojas sem anúncio na consulta, sem exigir contagem de colunas privadas', async () => {
  const db = banco({ lojas: [
    { id: 'cheia', nome: 'Com anúncios', anuncios: [{ id: 'item' }] },
    { id: 'nova', nome: 'Nova', anuncios: [] },
  ] });
  const r = await tarefasDeHoje(db, agora);
  assert.equal(r.erro, false);
  assert.deepEqual(r.tarefas.map(t => t.alvo), ['nova']);
  assert.equal(r.tarefas[0].acao.href, '/admin/lojas/nova');
  assert.equal(db.consultas.filter(q => q.tabela === 'vitrines_lojas').length, 2);
});

test('Hoje junta os suspeitos do Mercado Premiado que esperam decisão, de todas as regiões, numa tarefa que não se adia', async () => {
  const db = banco({ premiado: { total: 47, itens: [] } });
  const r = await tarefasDeHoje(db, agora);
  const t = r.tarefas.find(t => t.tipo === 'premiado_suspeitos');
  assert.ok(t);
  assert.match(t.titulo, /^47 indicações esperam/);
  assert.equal(t.adiavel, false);
  assert.equal(t.acao.href, '/admin/premiado?aba=suspeitos');
  assert.deepEqual(db.consultas.find(c => c.rpc).args, { p_regiao: null, p_estado: 'para_decidir', p_pagina: 1 });
  const um = await tarefasDeHoje(banco({ premiado: { total: 1, itens: [] } }), agora);
  assert.match(um.tarefas.find(t => t.tipo === 'premiado_suspeitos').titulo, /^1 indicação espera /);
  assert.equal((await tarefasDeHoje(banco(), agora)).tarefas.length, 0);
  const falhou = await tarefasDeHoje(banco({ premiado: null }), agora);
  assert.ok(falhou.falhas.includes('Mercado Premiado'));
  const { NOME_TIPO } = carregar('src/lib/admin/hoje.ts', { '@/lib/falhas': { registrarFalha: async () => {} } });
  assert.ok(NOME_TIPO.premiado_suspeitos);
});

test('sorteio do Mercado Premiado: confirmar quando há resultado, digitar depois de 3 dias sem ele, e nenhuma das duas é adiável', async () => {
  const s = (id, situacao, fecha_em) => ({ id, regiao_id: 'r1', regiao: 'Corrente', sabado: fecha_em.slice(0, 10), fecha_em, situacao });
  const dias = (n) => new Date(agora.getTime() - n * 86_400_000).toISOString();
  const db = banco({ sorteios: [s('e1', 'pronto', dias(1)), s('e2', 'esperando', dias(3)), s('e3', 'esperando', dias(2.9)), s('e4', 'confirmada', dias(40)), s('e5', 'sem_ganhador', dias(70))] });
  const { tarefas } = await tarefasDeHoje(db, agora);
  assert.deepEqual(tarefas.map((t) => [t.tipo, t.alvo, t.titulo, t.urgente, t.adiavel, t.acao.href]), [
    ['premiado_confirmar', 'e1', 'Confirmar o ganhador do Mercado Premiado', true, false, '/admin/premiado?aba=sorteio&regiao=r1&edicao=e1'],
    ['premiado_digitar', 'e2', 'Digitar o resultado da Loteria Federal', true, false, '/admin/premiado?aba=sorteio&regiao=r1&edicao=e2'],
  ]);
  for (const t of tarefas) assert.match(t.detalhe, /Corrente/);
  assert.deepEqual(db.consultas.find((c) => c.sorteios)?.sorteios, { p_regiao: null });
  const falhou = await tarefasDeHoje(banco({ sorteios: null }), agora);
  assert.ok(falhou.falhas.includes('Sorteio do Mercado Premiado'));
  const { NOME_TIPO } = carregar('src/lib/admin/hoje.ts', { '@/lib/falhas': { registrarFalha: async () => {} } });
  assert.ok(NOME_TIPO.premiado_confirmar && NOME_TIPO.premiado_digitar);
});

test('a falha dos números do Mercado Premiado leva à lista de quem ficou sem número; as outras não ganham link', async () => {
  const falha = tipo => ({ tipo, dia: '2026-11-10', contagem: 2, primeira_vez: '2026-11-10T10:00:00Z', ultima_vez: '2026-11-10T12:00:00Z' });
  const { default: Page } = carregar('src/app/admin/hoje/page.tsx', {
    '@/lib/admin/equipe': { exigirTela: async () => ({ supabase: banco({ falhasAbertas: [falha('premiado_numero'), falha('funil')] }) }) },
    '@/lib/falhas': { registrarFalha: async () => {}, TIPOS_SITUACAO: [] },
    './botoes': { BotaoFeito: () => null, BotaoDesfazer: () => null, BotaoResolverFalha: () => null },
  });
  const html = renderToStaticMarkup(await Page());
  assert.equal((html.match(/href="\/admin\/premiado\?aba=suspeitos#falhas"/g) ?? []).length, 1);
});
