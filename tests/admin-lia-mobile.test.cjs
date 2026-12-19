const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const painel = {
  custo_mes_centavos: 8120, orcamento_centavos: 10000, alerta_percentual: 80,
  respostas_mes: 34, avaliacoes: { boas: 8, ruins: 2 }, piores: [], buscas_vazias: [],
  por_dia: [{ dia: '2026-12-18', conversas: 12, mensagens: 24, custo: 800 }],
  por_provedor: [{ provedor: 'openrouter', modelo: 'm', custo: 8120, respostas: 34, tokens_entrada: 40, tokens_saida: 16 }],
};
const geral = {
  ativo: true, alerta_percentual: 80, orcamento_mensal_centavos: 10000, cotacao_dolar: 5, reserva_tokens_entrada: 0,
  limite_diario_pessoa: 0, provedor_foto: 'openrouter', modelo_foto: 'm', provedor_conversa: 'openrouter', modelo_conversa: 'm',
  aviso_ia: 'Assistente de IA', boas_vindas: 'Oi!', sugestoes: [], temas_proibidos: [],
};
const dados = {
  configuracoes: [...Object.entries(geral).map(([chave, valor]) => ({ chave: 'robo.' + chave, valor, microrregiao_id: null })),
    { chave: 'robo.ativo', valor: false, microrregiao_id: '1' }],
  microrregioes: [{ id: '1', nome: 'Norte' }],
  robo_modelos: [{ id:'modelo', provedor:'openrouter', modelo:'m', nome:'Modelo', ativo:true, le_imagem:true, usa_ferramentas:true }],
  robo_painel:painel,
};

async function tela(falhas = [], resultado = painel) {
  function ler(t) {
    return {
      data:falhas.includes(t) ? null : t === 'robo_painel' ? resultado : dados[t],
      error:falhas.includes(t) ? { message:'Falha interna' } : null,
      select(campos) { assert.notEqual(campos, '*'); return this; },
      order() {return this;}, like() {return this;},
    };
  }
  const supabase = {from:ler,rpc:ler};
  const { default:pagina } = carregar('src/app/admin/robo/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin:async () => ({supabase}) },
    '@/lib/aki/provedores':{ chavesConfiguradas:() => ({openrouter:true}) },
    './actions':new Proxy({}, { get: () => async () => assert.fail('Sem requisições externas') }),
  });
  return renderToStaticMarkup(await pagina());
}

test('Lia mostra a regra geral, exceção, uso e alerta acima das seções recolhidas', async()=>{
  const html = await tela();
  assert.match(html, /Regra geral.*Ligada.*1 exceção.*Norte.*value="desligar" selected=""/);
  assert.match(html, /81% do orçamento.*Gasto no mês.*R\$\s81,20/);
  assert.match(html, /0 por pessoa\/dia/);
  assert.match(html, /12 conversas.*24 mensagens/);
  assert.match(html, /name="aviso_ia" required=""/);
  assert.equal((html.match(/Consultar modelos/g) || []).length,3);
  assert.doesNotMatch(html,/Vercel|<details[^>]+open=""/);
});

test('sem os dados, a Lia não permite editar valores presumidos nem exibe uso zerado', async()=>{
  const html = await tela(Object.keys(dados));
  assert.match(html, /role="alert".*Tentar de novo/);
  assert.doesNotMatch(html, /Falha interna|Gasto no mês|Ligar a Lia|<form|Nenhum gasto|Nenhuma região/);
  const parcial = await tela(['microrregioes','robo_modelos'], {...painel,custo_mes_centavos:10000});
  assert.match(parcial,/Orçamento mensal atingido/);
  assert.match(parcial,/Salvar textos/);
  assert.doesNotMatch(parcial,/Nenhuma região|Consultar modelos|name="modo"/);
});

test('entrada ausente ou falha de consulta regional não pode desligar a Lia nem apagar exceções', async()=>{
  let gravou = false;
  const supabase = {from:()=>({
    select(){return this;},eq(){return this;},
    maybeSingle(){return {data:null,error:{message:'Falha'}};},
    update(){gravou=true;},insert(){gravou=true;},delete(){gravou=true;},
  })};
  const { ligarGeral,ligarRegiao,salvarLimites } = carregar('src/app/admin/robo/actions.ts',{
    '@/lib/admin/auth':{ exigirAdmin:async()=>({supabase,userId:'admin'}) },
    '@/lib/supabase/admin':{}, '@/lib/aki/provedores':{}, '@/lib/aki/catalogo-ao-vivo':{},
    'next/cache':{ revalidatePath:()=>assert.fail('Sem gravação, sem atualização') },
  });
  const form = new FormData();
  assert.match((await ligarGeral(null,form)).erro,/Confirme/);
  assert.match((await salvarLimites(null,form)).erro,/Mensagens/);
  form.set('microrregiao_id','84e72aa6-82cf-4a05-aec5-caa3a8671435');
  for(const modo of ['ligar','desligar','geral']) {
    form.set('modo',modo);
    assert.match((await ligarRegiao(null,form)).erro,/conferir a regra/);
  }
  assert.equal(gravou,false);
});
