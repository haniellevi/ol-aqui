const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = '11111111-0000-4000-8000-111111111111';
const data = '2026-12-16T14:20:00Z';

async function abrir({ papel = 'administrador', situacao = 'ativa', voltar, falha, principal = false } = {}) {
  const chamadas = [];
  const loja = {
    id, nome: 'Casa das Flores', dono_id: 'user_Teste', dono_nome: 'Ana', slug: 'casa-das-flores', tipo: 'loja',
    situacao, status: ['arquivada', 'excluida'].includes(situacao) ? 'suspensa' : situacao,
    cidade: 'Corrente', microrregiao_id: 'r', whatsapp: '5589000000000', anuncios_ativos: 4, limite_anuncios: 10,
  };
  const dados = {
    admin_lojas: [loja],
    admin_ficha_loja: {
      atualizado_em: data, anuncios: 17, pagamentos: 9, cobrancas_pendentes: 1, gerentes: 1, convites: 1,
      historico: [{ id: 'h', acao: 'cortesia', motivo: 'Teste de acesso', criado_em: data }],
    },
    admin_loja_detalhe: { ...loja, atualizado_em: data, formas_pagamento: [] },
    admin_lixeira: { lojas: situacao === 'excluida' ? [{ id, origem: 'conta', apagar_apos: data }] : [] },
    super_convite_dono_pendente: principal ? { final_telefone: '1234', expira_em: data } : null,
  };
  const supabase = {
    rpc(nome) {
      chamadas.push(nome);
      return { data: falha === nome ? null : dados[nome], error: falha === nome, maybeSingle() { return this; } };
    },
    from(nome) {
      return { data: nome === 'microrregioes' ? [{ id: 'r', nome: 'Corrente' }] : [],
        select() { return this; }, neq() { return this; }, order() { return this; } };
    },
  };
  const acoes = new Proxy({}, { get: () => () => assert.fail('A consulta não deve executar ações') });
  const { default: ficha } = carregar('src/app/admin/lojas/[id]/page.tsx', { 'next/navigation': {},
    '@/lib/admin/equipe': { exigirTela: async tela => { assert.equal(tela, 'lojas'); return { papel, supabase }; } },
    '@/lib/admin/auth': { eSuperAdmin: () => principal },
    '@/lib/admin/cortesia-radar': { cortesiaRadarAtiva: () => ({ cortesia: null, erro: false }) },
    '@/lib/admin/gestao-dados': { localidadesGestao: () => ({ regioes: [], cidades: [] }) },
    '@/components/admin/historico-gestao': { HistoricoGestao: () => 'Cadastro alterado' },
    '@/app/admin/imagens-actions': {}, '@/lib/fotos': {}, '@/app/(conta)/_loja/actions': acoes,
    './actions': acoes, '../actions': acoes, './montagem-actions': acoes, './gestao-actions': acoes,
  });
  const html = renderToStaticMarkup(await ficha({ params: Promise.resolve({ id }), searchParams: Promise.resolve({ voltar }) }));
  return { html, chamadas };
}

test('Ficha traz o resumo antes das ações recolhidas e volta à lista filtrada', async () => {
  const { html } = await abrir({ voltar: '/admin/lojas?q=Flores&pagina=2' });
  assert.match(html, /href="\/admin\/lojas\?q=Flores&amp;pagina=2"/);
  assert.match(html, /Casa das Flores[^]*4 de 10 no ar[^]*1 em aberto[^]*<summary[^]*Editar cadastro da loja/);
  assert.doesNotMatch(html, /Corrente · Corrente|<details[^>]* open=""/);
  assert.match(html, /1 gerente · 1 convite/);
  assert.match(html, /<dl class="[^"]*@3xs\/painel:grid-cols-2"/);
  assert.match(html, /<nav aria-label="Atalhos da loja" class="[^"]*flex-col[^"]*@2xs\/ficha:flex-row"/);
  assert.match(html, /href="\/admin\/usuarios\/user_Teste"/);
  assert.match(html, /Cadastro alterado[^]*Teste de acesso/);
  assert.match(html, /name="versao" value="2026-12-16T14:20:00Z"/);
});

test('Suporte e franqueado não recebem comandos de administrador, mesmo com dados excedentes na resposta', async () => {
  for (const papel of ['suporte', 'franqueado']) {
    const { html, chamadas } = await abrir({ papel });
    assert.deepEqual(chamadas, ['admin_lojas', 'admin_ficha_loja']);
    assert.doesNotMatch(html, /Editar cadastro|Titular|Pagamentos|Histórico da loja|Teste de acesso|lixeira|Arquivar|Cortesia do Radar/);
    if (papel === 'suporte') assert.match(html, /WhatsApp[^]*Suspender loja/);
    else assert.doesNotMatch(html, /WhatsApp|gerente|<form/);
  }
});

test('Arquivamento, lixeira junto com a conta e montagem mostram apenas as ações válidas', async () => {
  const arquivo = await abrir({ situacao: 'arquivada' });
  assert.match(arquivo.html, /Restaurar do arquivo/);
  assert.doesNotMatch(arquivo.html, /Editar cadastro|Mover loja para a lixeira|Reativar loja/);
  const lixeira = await abrir({ situacao: 'excluida' });
  assert.match(lixeira.html, /restaure a conta na ficha do titular/);
  assert.doesNotMatch(lixeira.html, /name="operacao"|Editar cadastro|Arquivar loja/);
  const montagem = await abrir({ situacao: 'montagem', principal: true });
  assert.match(montagem.html, /Cadastrar produto[^]*Convite para o dono até[^]*1234[^]*Cancelar convite/);
  assert.doesNotMatch(montagem.html, /href="\/admin\/usuarios\/user_Teste"|Cortesia do Radar/);
  const equipe = await abrir({ situacao: 'montagem' });
  assert.doesNotMatch(equipe.html, /Cadastrar produto|Convidar o dono|Gerar convite/);
});

test('Erro ao abrir a ficha permite repetir sem destinos externos, falha na lixeira mantém edição disponível', async () => {
  const erro = await abrir({ falha: 'admin_ficha_loja', voltar: '//example.org' });
  assert.match(erro.html, /href="\/admin\/lojas"[^]*Tentar de novo/);
  assert.doesNotMatch(erro.html, /<form|example\.org/);
  const parcial = await abrir({ falha: 'admin_lixeira' });
  assert.match(parcial.html, /Editar cadastro[^]*Não foi possível consultar a lixeira/);
  assert.doesNotMatch(parcial.html, /Mover loja para a lixeira/);
});
