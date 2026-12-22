const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const loja = '94100000-0000-4000-a000-000000000003';
const regiao = '94100000-0000-4000-a000-000000000004';
const pagamento = {
  id: '1', vitrine_id: loja, vitrine_nome: 'Loja Exemplo', ambiente: 'producao', status: 'pendente',
  criado_em: '2026-12-10T12:00:00Z', vencimento: '2026-12-21', tipo: 'assinatura', plano_codigo: 'full',
  link_pagamento: 'https://www.asaas.com/i/exemplo', forma: 'pix', valor_centavos: 9900,
  microrregiao_id: regiao, vitrine_whatsapp: '5500000000000',
};

async function tela({ params = {}, papel = 'financeiro', lista = [pagamento], devolver = [], falha = false } = {}) {
  const dados = { microrregioes: [{ id: regiao, nome: 'Sul' }], planos: [{ codigo: 'full', nome: 'Full' }] };
  const real = carregar('src/lib/admin/pagamentos.ts', { '@/lib/supabase/admin': {} });
  const { default: pagina } = carregar('src/app/admin/pagamentos/page.tsx', {
    '@/lib/admin/equipe': { async exigirTela(tela) {
      assert.equal(tela, 'pagamentos');
      return { papel, supabase: {
        from(nome) {
          const r = { data: dados[nome], order: () => r };
          return { select: () => r };
        },
        async rpc(nome, filtro) {
          assert.equal(nome, 'admin_resumo_pagamentos_filtrado');
          assert.equal(filtro.p_ambiente, params.ambiente === 'todos' ? null : params.ambiente ?? 'producao');
          return falha ? { error: true } : { data: [{ tipo: 'assinatura', status: 'pendente', quantidade: 1, total_centavos: 9900 }] };
        },
      } };
    } },
    '@/lib/admin/pagamentos': {
      ...real,
      listarPagamentos: async () => lista,
      devolucoesAFazer: async () => devolver,
    },
  });
  return renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(params) }));
}

test('Pagamentos mantém filtros, ambiente e escopo da loja visíveis e exporta apenas o recorte aplicado', async () => {
  const params = {loja, regiao, ambiente:'sandbox', de:'2026-12-01', ate:'2026-12-17', tipo:'assinatura', status:'pendente'};
  const html = await tela({params, lista:[{...pagamento, ambiente:'sandbox'}]});
  const resumo = html.match(/<summary[^>]*>(.*?)<\/summary>/s)[1];
  for (const nome of ['Testes', 'Aguardando', 'Plano', 'Sul', '01/12/2026', '17/12/2026']) assert.ok(resumo.includes(nome));
  assert.doesNotMatch(html, /<details[^>]* open=|href="\/admin\/lojas\//);
  assert.match(html, /type="hidden" name="loja"/);
  const csv = html.match(/href="\/admin\/pagamentos\/csv\?([^"]+)"/)[1].replaceAll('&amp;', '&');
  assert.deepEqual(Object.fromEntries(new URLSearchParams(csv)), params);
  assert.ok((await tela({params, papel:'administrador'})).includes('/admin/lojas/'+loja));
});

test('Totais por tipo empilha as células com rótulos e preserva a moeda junto dos centavos', async () => {
  const html = await tela();
  const tabela = html.match(/<table\b.*?<\/table>/s)[0];
  assert.match(tabela, /<thead[^>]*@max-2xs\/painel:sr-only/);
  assert.match(tabela, /<tr[^>]*@max-2xs\/painel:grid/);
  assert.match(tabela, /<th scope="row"[^>]*>Plano<span[^>]*>Aguardando<\/span>/);
  const celulas = [...tabela.matchAll(/<td[^>]*whitespace-nowrap[^>]*><span[^>]*aria-hidden="true"[^>]*@max-2xs\/painel:inline[^>]*>(.*?)<\/span>(.*?)<\/td>/gs)];
  assert.deepEqual(celulas.map(([, rotulo, valor]) => [rotulo, valor]), [['Quantidade', '1'], ['Total', 'R$\u00a099,00']]);
});

test('Pagamentos mantém motivos de devolução visíveis e só permite reenvio de fatura pendente por HTTPS', async () => {
  const p = {...pagamento, status:'pago', devolver_motivo:'Pedido cancelado', pago_em:'2026-12-14T12:30:00Z'};
  const html = await tela({devolver:[p],lista:[p]});
  assert.match(html,/Devoluções a fazer/);
  assert.match(html,/<summary[^>]*>(?:(?!<\/summary>).)*Pedido cancelado/s);
  assert.doesNotMatch(html,/wa\.me|Copiar link/);
  assert.doesNotMatch(await tela({lista:[{...pagamento,link_pagamento:'http://exemplo.test'}]}),/wa\.me|Copiar link|Abrir fatura/);
  const normal = await tela();
  assert.match(normal, /wa\.me/);
  assert.match(normal, /Copiar link/);
  assert.match(normal, /Abrir fatura/);
});

test('Pagamentos distingue falha de consulta de lista vazia e oferece nova tentativa com o mesmo filtro', async () => {
  const html = await tela({falha:true, lista:null, devolver:null, params:{status:'pago'}});
  assert.equal((html.match(/Tentar novamente/g) || []).length, 1);
  assert.match(html, /totais, cobranças, devoluções/);
  assert.match(html, /href="\/admin\/pagamentos\?status=pago"/);
  assert.doesNotMatch(html, /Nenhuma cobrança|Totais dos pagamentos/);
  assert.match(await tela({lista:[]}), /Nenhuma cobrança em produção/);
});

test('Pagamentos mostra a origem de cada cobrança no recorte misto e preserva data local, título e forma no detalhe', async () => {
  const anuncio = { ...pagamento, tipo:'anuncio_avulso', anuncio_titulo:'Mesa de madeira', forma:'boleto' };
  const html = await tela({ params:{ ambiente:'todos' }, lista:[
    { ...anuncio, status:'pago', pago_em:'2026-12-16T01:20:00Z' },
    { ...anuncio, id:'2', ambiente:'sandbox' },
    { ...anuncio, id:'3', ambiente:'sem_origem', status:'cancelado' },
  ] });
  const lista = html.split('aria-labelledby="lista"')[1];
  const resumos = Array.from(lista.matchAll(/<summary[^>]*>(.*?)<\/summary>/gs), m => m[1]);
  assert.equal(resumos.length, 3);
  assert.match(resumos[0], /Pago em 15\/12\/2026.*Produção/);
  assert.match(resumos[1], /Venc\. 21\/12\/2026.*Testes/);
  assert.match(resumos[2], /Pedido em 10\/12\/2026.*Sem origem registrada/);
  assert.doesNotMatch(resumos.join(''), /Mesa de madeira/);
  assert.match(lista, /Mesa de madeira · Boleto/);
  assert.match(lista, /Pago em 15\/12\/2026, 22:20/);
});

test('Pagamentos separa devoluções da busca vazia e oferece uma única saída para limpar filtros', async () => {
  const p = { ...pagamento, status:'pago', devolver_motivo:'Pagamento depois do cancelamento' };
  const html = await tela({ params:{ status:'vencido' }, lista:[], devolver:[p] });
  assert.match(html, /<summary id="devolver"[^>]*>.*Devoluções a fazer \(1\).*ambiente e loja.*<\/summary>/s);
  assert.match(html, /Confira o ambiente antes de devolver no Asaas/);
  assert.match(html, /Pagamento depois do cancelamento/);
  assert.match(html, /Nenhuma cobrança com estes filtros/);
  assert.equal((html.match(/Limpar filtros/g) || []).length, 1);
});
