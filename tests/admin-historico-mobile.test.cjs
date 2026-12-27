const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const c = '00000000-0000-4000-b000-000000000123';
const conta = 'user_ficticio';
const agora = '2026-12-19T14:30:00Z';
const motivo = 'Ofício fictício';
const dados = {
  usuario_id: conta, perfil: { id: conta, nome: 'Exemplo' }, aceites: [], lojas: [], lojas_apagadas: [],
  anuncios: [], anuncios_apagados: [], desde: agora, meses_historico: 3, historico_limite: 1,
  historico: [{ criado_em: agora, acao: 'UPDATE', tabela: 'perfis', campos: { nome: ['Anterior', 'Posterior'] } }],
};
const item = { tipo: 'pedido', estado: 'retido', retencao_id: '42', titulo: 'Pedido de exemplo', estado_comercial: 'ativo' };

async function tela(params, { falha, fila = [], relatorio = false } = {}) {
  const chamadas = [];
  const erro = { ok: false, erro: 'Acesso negado.' };
  const supabase = { rpc: async (nome, args) => {
    assert.equal(nome, 'compliance_fila_retencoes');
    assert.equal(args.p_consulta, c);
    chamadas.push('fila');
    return falha === 'fila' ? { error: { message: 'Erro interno' } } : { data: fila };
  } };
  const ler = (nome, valor) => async () => {
    chamadas.push(nome);
    return falha === nome ? erro : { ok: true, dados: valor };
  };
  const arquivo = relatorio ? 'relatorio/[id]/page.tsx' : 'page.tsx';
  const pagina = carregar('src/app/admin/compliance/' + arquivo, {
    '@/lib/admin/auth': { exigirAdmin: async () => { chamadas.push('admin'); return { supabase, userId: 'admin' }; } },
    '@/lib/admin/equipe': { ipDoNavegador: async () => null },
    '@/lib/dados/equipe': { emailsDaConta: async () => { chamadas.push('email'); return ['teste@example.test']; } },
    '@/lib/dados/compliance': {
      registrarEntrada: async () => { chamadas.push('entrada'); return falha !== 'entrada'; },
      lerConsulta: async () => { chamadas.push('consulta'); return falha === 'consulta' ? null : { id: c, motivo, vence_em: agora }; },
      buscarCompliance: ler('busca', [{ id: conta, titulo: 'Fictício', tipo: 'conta', usuario_id: conta }]),
      dadosDaConta: ler('conta', dados),
      lerRelatorio: ler('relatorio', { dados, cabecalho: {
        relatorio_id: c, motivo: 'Relatório fictício', motivo_consulta: motivo, gerado_em: agora, impresso_em: agora,
      } }),
    },
    'next/link': { default: () => assert.fail('As leituras auditadas não devem ser antecipadas') },
    'next/navigation': { useRouter: () => ({}) },
    './actions': { abrirConsulta: async () => null, pedirRelatorio: async () => null },
    './retencoes-actions': { registrarRetencao: async () => null },
  }, { opcionais: ['./retencoes-actions'] }).default;
  return { chamadas, html: renderToStaticMarkup(await pagina({ params, searchParams: params })) };
}

test('exige motivo antes da busca, registra a entrada e impede leituras sem consulta válida', async () => {
  const { html, chamadas } = await tela({});
  assert.deepEqual(chamadas, ['admin', 'entrada']);
  assert.match(html, /Consultas e histórico.*ordem judicial.*polícia.*Motivo da consulta.*required=""[^>]*.*data, a hora e seu IP.*min-h-acao.*Começar consulta/);
  for (const falha of ['entrada', 'consulta']) {
    const t = await tela({ c, conta, q: 'Exemplo' }, { falha });
    assert.deepEqual(t.chamadas, falha === 'entrada' ? ['admin', 'entrada'] : ['admin', 'entrada', 'consulta']);
    assert.match(t.html, /role="alert"/);
    assert.doesNotMatch(t.html, /Exemplo|Fictício|Gerar relatório|Retenções e revisão manual/);
  }
});

test('busca aparece antes da fila, preserva o termo no link auditado e separa os motivos de retenção', async () => {
  const fila = Array.from({ length: 51 }, (_, i) => ({ ...item, id: 'pedido' + i }));
  const { html } = await tela({ c, q: 'Ana & Bia' }, { fila });
  assert.match(html, /Buscar pessoa ou anúncio.*Resultados \(1\).*q=Ana%20%26%20Bia&amp;conta=user_ficticio#conta.*Retenções e revisão manual \(50\+\).*retencoes=1#retencoes/);
  assert.doesNotMatch(html, /href="[^"]*(?:Ofício|Of%C3%ADcio)|pedido50|<details open/);
  const ids = Array.from(html.matchAll(/ id="([^"]+)"/g), m => m[1]);
  assert.equal(ids.length, new Set(ids).size);
  assert.equal(ids.filter(id => id.startsWith('motivo-pedido-')).length, 50);
});

test('falhas na conta e na fila não exibem e-mail nem sugerem fila vazia', async () => {
  const contaNegada = await tela({ c, conta }, { falha: 'conta' });
  assert.ok(!contaNegada.chamadas.includes('email'));
  assert.doesNotMatch(contaNegada.html, /Gerar relatório/);
  const { html } = await tela({ c, retencoes: '2' }, { falha: 'fila' });
  assert.match(html, /<details open.*role="alert".*retencoes=2#retencoes.*Tentar novamente/);
  assert.doesNotMatch(html, /Nenhuma retenção|Erro interno/);
});

test('campos ficam recolhidos na tela e completos na impressão autorizada', async () => {
  const t = await tela({ c, conta });
  assert.deepEqual(t.chamadas, ['admin', 'entrada', 'consulta', 'conta', 'email', 'fila']);
  assert.match(t.html, /Não use esses dados.*<details.*Cadastro.*teste@example.test.*Campos alterados.*Gerar relatório/);
  assert.doesNotMatch(t.html, /<details[^>]* open=/);
  const negado = await tela({ id: c }, { relatorio: true, falha: 'relatorio' });
  assert.deepEqual(negado.chamadas, ['admin', 'relatorio']);
  assert.doesNotMatch(negado.html, /Imprimir ou salvar|teste@example.test/);
  const { html } = await tela({ id: c }, { relatorio: true });
  assert.doesNotMatch(html, /<details/);
  assert.match(html, /Imprimir ou salvar em PDF.*Relatório fictício.*Ofício fictício.*Lista cortada.*Anterior.*Posterior.*porta lógica/);
});
