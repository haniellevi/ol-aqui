const assert = require('node:assert/strict');
const { test } = require('node:test');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

async function tela({ master = false, falhas = [], consultas = {} } = {}) {
  const dados = {
    destaque_tipos: [{ slug: 'busca', nome: 'Busca local', alvo: 'anuncio', ativo: true, preco_centavos: 300, dias: 2, ordem: 1 }],
    planos: [{ codigo: 'loja', nome: 'Básico' }, { codigo: 'promocional', nome: 'Especial' }],
    microrregioes: [{ id: 'r', nome: 'Vale' }],
    configuracoes: [{ id: '1', chave: 'asaas.ambiente', valor: 'producao' }],
    destaque_creditos_plano: [{ plano_codigo: 'loja', tipo: 'busca', quantidade_mes: 3 }],
    ...consultas,
  };
  const resposta = (chave) => falhas.includes(chave)
    ? { data: null, error: { message: 'Erro interno' } }
    : { data: dados[chave] ?? [], error: null };
  const supabase = {
    rpc: resposta,
    from(tabela) {
      return {
        select(colunas) {
          if (tabela === 'pagamentos') assert.match(colunas, /asaas_criacoes\(ambiente\)/);
          return this;
        },
        eq(chave, valor) { if (chave === 'status') tabela = valor; return this; },
        order() { return this; }, not() { return this; }, in() { return this; }, is() { return this; }, limit() { return this; },
        get data() { return resposta(tabela).data; },
        get error() { return resposta(tabela).error; },
      };
    },
  };
  const pagina = carregar('src/app/admin/destaques/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase }), eSuperAdmin: async () => master },
    '@/lib/asaas': { asaasConfigurado: () => true, webhookConfigurado: () => true },
    '@/lib/supabase/admin': {},
    './actions': new Proxy({}, { get: () => async () => assert.fail('Nenhuma gravação na leitura') }),
  });
  return renderToStaticMarkup(await pagina.default());
}

test('destaques agrupam créditos por plano, preservam códigos e restringem o promocional', async () => {
  const html = await tela();
  assert.match(html, /<legend[^>]*>Básico<\/legend>/);
  assert.match(html, /<input[^>]+name="c:loja:busca"[^>]+value="3"/);
  assert.doesNotMatch(html, /<table|promocional|Especial/);
  assert.match(await tela({ master: true }), /name="c:promocional:busca"/);
  assert.equal((html.match(/bg-laranja /g) ?? []).length, 1);
  for (const id of ['tipos', 'regioes', 'creditos', 'cortesias', 'ativos', 'cobranca']) assert.ok(html.includes(`id="${id}"`));
  assert.match(html, /Nenhum pedido pendente/);
  assert.match(html, /Nenhum destaque ativo/);
  assert.doesNotMatch(html, /Encerrados e cancelados/);
});

test('falha de leitura deixa uma saída, sem zerar créditos ou confundir pendências com lista vazia', async () => {
  const html = await tela({ falhas: ['destaque_creditos_plano', 'pendente', 'pago', 'configuracoes', 'resultados_destaques'] });
  assert.match(html, /role="alert"/);
  assert.match(html, /devoluções/);
  assert.match(html, /Tentar novamente/);
  assert.match(html, /Ambiente desconhecido/);
  assert.match(html, /Busca local/);
  assert.doesNotMatch(html, /Erro interno|Salvar créditos|name="c:|Nenhum pedido pendente|Nenhum destaque ativo|<dl/);
});

test('devoluções aparecem primeiro e cada pedido usa a própria origem e só links HTTPS', async () => {
  const html = await tela({ consultas: {
    pago: [{ id: 'a', valor_centavos: 400, devolver_motivo: 'Sem vaga', asaas_criacoes: { ambiente: 'sandbox' }, link_pagamento: 'http://example.invalid/teste' }],
    pendente: [
      { id: 'b', valor_centavos: 500, forma: 'boleto', destaques: [{ id: '1', status: 'aguardando_pagamento', tipo: 'busca' }], link_pagamento: 'https://example.invalid/fatura' },
      { id: 'c', valor_centavos: 500, forma: 'pix', destaques: { id: '2', status: 'cancelado', tipo: 'busca' }, asaas_criacoes: { ambiente: 'producao' } },
    ],
    resultados_destaques: [{ id: '1', status: 'aguardando_pagamento' }],
  } });
  const devolucoes = html.slice(html.indexOf('id="devolucoes"'), html.indexOf('id="cobranca"'));
  assert.match(devolucoes, /<summary[^>]*>.*Devoluções pendentes.*<\/summary>/);
  assert.match(devolucoes, />Teste</);
  assert.doesNotMatch(devolucoes, /example.invalid/);
  assert.match(html, /Boleto/);
  assert.match(html, /Sem origem registrada/);
  assert.match(html, /href="https:\/\/example.invalid\/fatura"/);
  assert.equal((html.match(/Cancelar pedido/g) ?? []).length, 1);
  assert.doesNotMatch(html, /Encerrados e cancelados/);
});

test('o resumo soma os resultados ativos e separa o histórico', async () => {
  const html = await tela({ consultas: { resultados_destaques: [
    { id: '1', status: 'ativo', vitrine_nome: 'Loja nova', visualizacoes: '32', cliques_whatsapp: '11' },
    { id: '2', status: 'encerrado', vitrine_nome: 'Outra loja', visualizacoes: '45', cliques_whatsapp: '3' },
  ] } });
  const resumo = html.slice(html.indexOf('<dl'), html.indexOf('</dl>'));
  assert.match(html, /<h2[^>]*>\s*<span class="@max-3xs\/painel:hidden">Acompanhamento<\/span>\s*<span class="hidden @max-3xs\/painel:inline">Resumo<\/span>/);
  assert.match(resumo, />32</);
  assert.match(resumo, />11</);
  assert.doesNotMatch(resumo, />77<|>14</);
  assert.match(html, /Encerrados e cancelados/);
  assert.match(html, /Outra loja/);
});
