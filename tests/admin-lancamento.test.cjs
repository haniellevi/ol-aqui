const {test}=require('node:test');
const assert=require('node:assert/strict');
const {carregar}=require('./carregar.cjs');
test('GA4 permanece desligado; simulador exige finalidade, ambiente e ocorrência válida',()=>{
 const g=carregar('src/lib/metricas/ga4.ts');
 assert.equal(g.configuracaoGa4('', 'producao').status,'nao_configurado');
 assert.equal(g.configuracaoGa4('G-TESTE911','producao').habilitado,false);
 assert.equal(g.configuracaoGa4('email@teste.invalid','producao').status,'invalido');
 const rows=[],sim=g.criarSimuladorGa4(e=>rows.push(e));
 const cfg=g.configuracaoGa4('G-TESTE911','simulacao');
 const evt={nome:'page_view',rota:'/loja/exemplo?q=segredo#token'};
 const id='91100000-0000-4000-a000-000000000001';
 assert.equal(sim(cfg,{estatistica:false,marketing:true},evt,id),false);
 assert.equal(sim(g.configuracaoGa4('G-TESTE911','producao'),{estatistica:true},evt,id),false);
 assert.equal(rows.length,0);
 assert.equal(sim(cfg,{estatistica:true},evt,id),true);
 assert.equal(sim(cfg,{estatistica:true},evt,id),false);
 assert.equal(rows.length,1);
 assert.deepEqual(rows[0],{name:'page_view',params:{route_model:'/loja/:loja',source:'interno',cohort:'consentida_v1'}});
 assert.equal(sim(cfg,{estatistica:true},{...evt,email:'segredo'},id.replace(/1$/,'2')),false);
 assert.equal(sim(cfg,{estatistica:true},{nome:'page_view',rota:'/minha-conta'},id.replace(/1$/,'3')),false);
 assert.equal(sim(cfg,{estatistica:true},evt,'sentinela'),false);
});
test('links e QR usam somente origem ativa na allowlist e destinos do gerador',()=>{
 const {linkComOrigem}=carregar('src/lib/metricas/links.ts');
 assert.equal(linkComOrigem('https://teste.invalid','/lojas','radio',['radio']),'https://teste.invalid/lojas?origem=radio');
 for(const [path,origin,active] of [['/lojas','email@teste.invalid',['email@teste.invalid']],['/lojas','radio',[]],['//outro.invalid','radio',['radio']],['/lojas?q=segredo','radio',['radio']],['/minha-conta','radio',['radio']]]) assert.equal(linkComOrigem('https://teste.invalid',path,origin,active),'');
});
test('simulador não tenta reenviar ocorrência cujo transporte lançou exceção',()=>{
 const g=carregar('src/lib/metricas/ga4.ts');let tentativas=0;
 const sim=g.criarSimuladorGa4(()=>{tentativas++;throw Error('falha sintética')});
 const run=()=>sim(g.configuracaoGa4('G-TESTE911','simulacao'),{estatistica:true},{nome:'page_view',rota:'/'},'91100000-0000-4000-a000-000000000006');
 assert.equal(run(),false);assert.equal(run(),false);assert.equal(tentativas,1);
});
test('intervalos equivalentes e base zero não criam crescimento fictício',()=>{
 const a=carregar('src/lib/admin/lancamento.ts');
 const r=a.periodoLancamento({dias:'7'},'2026-11-25');
 assert.deepEqual(r,{de:'2026-11-19',ate:'2026-11-25',anteriorDe:'2026-11-12',anteriorAte:'2026-11-18',aviso:null});
 assert.equal(a.variacao(3,0),'Sem base anterior');
 assert.equal(a.variacao(0,0),'Sem base anterior');
 assert.equal(a.variacao(6,3),'+100%');
 assert.equal(a.periodoLancamento({dias:'30'},'2026-11-25').de,'2026-10-27');
 assert.equal(a.periodoLancamento({dias:'90'},'2026-11-25').de,'2026-08-28');
 assert.ok(a.periodoLancamento({de:'2026-02-31',ate:'2026-11-25'},'2026-11-25').aviso);
});
test('leitura rejeita falha/malformação e preserva base zero válida',()=>{
 const a=carregar('src/lib/admin/lancamento.ts'),{lancamento}=require('./fixtures/lancamento.cjs');
 assert.equal(a.lerLancamento(null),null);
 assert.equal(a.lerLancamento({...lancamento,oferta:{}}),null);
 assert.equal(a.lerLancamento(lancamento).medicao.sessoes,15);
 assert.equal(a.lerLancamento({...lancamento,medicao:{...lancamento.medicao,pageviews:-1}}),null);
});
test('painel diferencia contatos, vendas, pagamentos e indisponibilidade, sem criar zero por erro',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const {lancamento}=require('./fixtures/lancamento.cjs');
 const {PainelLancamento}=carregar('src/app/admin/painel-lancamento.tsx',{'./preparacao-ga4':{PreparacaoGa4:()=>null}});
 const periodo={de:'2026-11-19',ate:'2026-11-25',anteriorDe:'2026-11-12',anteriorAte:'2026-11-18',aviso:null};
 const html=renderToStaticMarkup(React.createElement(PainelLancamento,{atual:lancamento,anterior:lancamento,periodo}));
 assert.match(html,/Contatos observados/);assert.match(html,/Vendas declaradas/);assert.match(html,/Recebimentos confirmados/);
 assert.match(html,/10 lojas/);assert.match(html,/48 horas/);assert.match(html,/24 horas/);
 assert.match(html,/sem anúncio/);assert.match(html,/Corrente/);assert.match(html,/coorte/);
 assert.match(html,/Período aberto/);
 const erro=renderToStaticMarkup(React.createElement(PainelLancamento,{atual:null,anterior:null,periodo}));
 assert.match(erro,/indisponíveis/);assert.doesNotMatch(erro,/Recebimentos confirmados/);
 const misto=renderToStaticMarkup(React.createElement(PainelLancamento,{atual:{...lancamento,corte:'2026-11-20T12:00:00Z'},anterior:lancamento,periodo}));
 assert.match(misto,/Comparação de tráfego indisponível/);
 const fechado=renderToStaticMarkup(React.createElement(PainelLancamento,{atual:lancamento,anterior:lancamento,periodo:{...periodo,ate:'2026-11-24'}}));
 assert.doesNotMatch(fechado,/Período aberto/);assert.match(fechado,/0% ante período anterior/);
});
test('Resultados preserva acesso por papel, consulta duas janelas e mantém atual quando anterior falha',async()=>{
 const {lancamento}=require('./fixtures/lancamento.cjs');
 let papel='suporte',calls=[];
 const page=carregar('src/app/admin/page.tsx',{
  'next/navigation':{redirect:p=>{throw Error('redirect:'+p)}},
  '@/lib/admin/equipe':{exigirEquipe:async()=>({papel,supabase:{rpc:async(name,args)=>{calls.push({name,args});return calls.length===1?{data:lancamento,error:null}:{data:null,error:{message:'offline'}}}}})},
  './estatisticas':{Estatisticas:()=>null},'./painel-lancamento':{PainelLancamento:()=>null}
 });
 await assert.rejects(()=>page.default({searchParams:Promise.resolve({dias:'7'})}),/redirect:\/admin\/lojas/);
 assert.equal(calls.length,0);
 papel='administrador';const tree=await page.default({searchParams:Promise.resolve({de:'2025-11-01',ate:'2025-11-07'})});
 assert.equal(calls.length,3);assert.equal(calls[0].name,'admin_lancamento');
 assert.deepEqual(calls[1].args,{p_de:'2025-10-25',p_ate:'2025-10-31'});
 assert.equal(calls[2].name,'admin_linha_partida');assert.deepEqual(calls[2].args,{p_de:'2025-11-01',p_ate:'2025-11-07'});
 assert.ok(tree.props.children[1].props.atual);assert.equal(tree.props.children[1].props.anterior,null);
 assert.equal(tree.props.children[1].props.partida,null,'linha de partida com falha vira indisponível, sem derrubar o painel');
});
test('Resultados pula a comparação enquanto o período estiver aberto e não consulta o resumo no histórico', async () => {
 const chamadas = [];
 const { default: pagina } = carregar('src/app/admin/page.tsx', { 'next/navigation': {},
   '@/lib/admin/equipe': { exigirEquipe: async () => ({
     papel: 'administrador', supabase: { rpc: async (_, filtro) => { chamadas.push(filtro); return {error: true}; } },
   }) },
   './estatisticas': { Estatisticas: () => null }, './painel-lancamento': { PainelLancamento: () => null },
 });
 const { hojeFortaleza } = carregar('src/lib/admin/relatorios.ts');
 const hoje = hojeFortaleza();
 for (const dias of ['7', '30', '90']) {
   await pagina({ searchParams: Promise.resolve({dias}) });
   assert.equal(chamadas.length, 2, 'atual e linha de partida');
   assert.equal(chamadas[0].p_ate, hoje);
   assert.equal(chamadas[1].p_ate, hoje);
   chamadas.length = 0;
 }
 await pagina({ searchParams: Promise.resolve({visao:'historico'}) });
 assert.equal(chamadas.length, 0);
});
test('atalho de período informa a espera sem perder o nome da opção', () => {
 const React = require('react'), {renderToStaticMarkup} = require('react-dom/server');
 const {AtalhosPeriodo} = carregar('src/app/admin/atalhos-periodo.tsx', {
   react: { ...React, useState: () => [7, () => {}] },
   'next/link': {default: () => assert.fail('A troca de período usa navegação direta')},
 });
 const html = renderToStaticMarkup(React.createElement(AtalhosPeriodo, {opcoes:[7,30,90], ativo:30}));
 assert.equal((html.match(/<a href="\/admin\?dias=/g) || []).length, 3);
 assert.match(html, /7 dias/);
 assert.match(html, /role="status"[^>]*>Atualizando resultados/);
});
test('tráfego fora da retenção não recebe comparação como se fosse base completa',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const {lancamento}=require('./fixtures/lancamento.cjs');
 const {PainelLancamento}=carregar('src/app/admin/painel-lancamento.tsx',{'./preparacao-ga4':{PreparacaoGa4:()=>null}});
 const atual={...lancamento,gerado_em:'2030-01-01T12:00:00Z',corte:'2028-01-01T12:00:00Z',rollout_inicio:'2028-01-01T12:00:00Z',rollout_fim:'2028-01-02T12:00:00Z'};
 const periodo={de:'2029-01-08',ate:'2029-01-14',anteriorDe:'2029-01-01',anteriorAte:'2029-01-07',aviso:null};
 const render=p=>renderToStaticMarkup(React.createElement(PainelLancamento,{atual,anterior:atual,periodo:p})).match(/<section aria-labelledby="trafego-consentido">([\s\S]*?)<\/section>/)[1];
 assert.match(render(periodo),/Comparação de tráfego indisponível/);
 assert.doesNotMatch(render({...periodo,de:'2029-12-08',ate:'2029-12-14',anteriorDe:'2029-12-01',anteriorAte:'2029-12-07'}),/Comparação de tráfego indisponível/);
});

test('Resultados destaca só o período ativo e preserva as datas quando a consulta falha', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { lancamento } = require('./fixtures/lancamento.cjs');
  const relatorios = carregar('src/lib/admin/relatorios.ts');
  const { periodoLancamento } = carregar('src/lib/admin/lancamento.ts');
  const { PainelLancamento } = carregar('src/app/admin/painel-lancamento.tsx', {
    '@/lib/admin/relatorios': { ...relatorios, hojeFortaleza: () => lancamento.ate },
    './preparacao-ga4': { PreparacaoGa4: () => null },
  });
  const render = (params, atual) => renderToStaticMarkup(React.createElement(PainelLancamento, {
    atual, anterior: null, periodo: periodoLancamento(params, lancamento.ate),
  }));
  const html = render({ dias: '7' }, lancamento);
  assert.doesNotMatch(html, /Período anterior de|Os dados do período anterior estão indisponíveis/);
  const fechado = render({ de: '2026-11-01', ate: '2026-11-07' }, lancamento);
  assert.match(fechado, /Os dados do período anterior estão indisponíveis/);
  const ativo = html.match(/<a [^>]*aria-current="true"[^>]*>/g);
  assert.equal(ativo.length, 1);
  assert.match(ativo[0], /href="\/admin\?dias=7"/);
  assert.match(html, /href="\/admin\/moderacao#radar"/);
  const erro = render({ de: '2026-11-01', ate: '2026-11-07' }, null);
  assert.doesNotMatch(erro, /aria-current="true"/);
  assert.match(erro, /Tentar novamente/);
  assert.match(erro, /href="\/admin\/hoje"/);
  assert.match(erro, /type="hidden" name="de" value="2026-11-01"/);
  assert.match(erro, /type="hidden" name="ate" value="2026-11-07"/);
});
test('linha de partida: leitura rejeita formato errado e aceita zeros e listas vazias',()=>{
 const a=carregar('src/lib/admin/lancamento.ts');
 const zero={contas:0,whatsapp:0,primeiro_anuncio_criado:0,primeiro_anuncio_publicado:0,lojas:0};
 const vazia={de:'2001-01-01',ate:'2001-01-31',gerado_em:'2001-02-01T00:00:00Z',total:zero,regioes:[],dias:[]};
 assert.deepEqual(a.lerLinhaPartida(vazia),vazia);
 const boa={...vazia,total:{...zero,contas:1,lojas:1},regioes:[{regiao:'Corrente',...zero,contas:1,lojas:1}],dias:[{dia:'2001-01-10',regiao:'Corrente',...zero,contas:1,lojas:1}]};
 assert.deepEqual(a.lerLinhaPartida(boa),boa);
 assert.equal(a.lerLinhaPartida(null),null);
 assert.equal(a.lerLinhaPartida({...vazia,total:undefined}),null);
 assert.equal(a.lerLinhaPartida({...vazia,total:{...zero,contas:-1}}),null);
 assert.equal(a.lerLinhaPartida({...vazia,total:{...zero,contas:1.5}}),null);
 assert.equal(a.lerLinhaPartida({...vazia,total:{...zero,contas:'3'}}),null);
 assert.equal(a.lerLinhaPartida({...vazia,de:'nao-data'}),null);
 assert.equal(a.lerLinhaPartida({...vazia,regioes:[{regiao:'Corrente',...zero,contas:'3'}]}),null);
 assert.equal(a.lerLinhaPartida({...vazia,regioes:[{...zero}]}),null);
 assert.equal(a.lerLinhaPartida({...vazia,dias:[{dia:'10/01/2001',regiao:'Corrente',...zero}]}),null);
 assert.equal(a.lerLinhaPartida({...vazia,dias:'[]'}),null);
});
test('painel mostra a linha de partida sem suprimir números pequenos e isola a falha da consulta',()=>{
 const React=require('react'),{renderToStaticMarkup}=require('react-dom/server');
 const {lancamento}=require('./fixtures/lancamento.cjs');
 const {PainelLancamento}=carregar('src/app/admin/painel-lancamento.tsx',{'./preparacao-ga4':{PreparacaoGa4:()=>null}});
 const periodo={de:'2001-01-01',ate:'2001-01-31',anteriorDe:'2000-12-02',anteriorAte:'2000-12-31',aviso:null};
 const zero={contas:0,whatsapp:0,primeiro_anuncio_criado:0,primeiro_anuncio_publicado:0,lojas:0};
 const partida={de:'2001-01-01',ate:'2001-01-31',gerado_em:'2001-02-01T00:00:00Z',total:{...zero,contas:3,lojas:2},
  regioes:[{regiao:'Região fictícia',...zero,contas:3,lojas:2}],dias:[{dia:'2001-01-10',regiao:'Região fictícia',...zero,contas:3,lojas:1}]};
 const html=renderToStaticMarkup(React.createElement(PainelLancamento,{atual:lancamento,anterior:lancamento,periodo,partida}));
 assert.match(html,/Linha de partida/);
 assert.match(html,/Região fictícia/);
 assert.match(html,/Total do período/);
 assert.match(html,/>3</);
 assert.doesNotMatch(html,/Linha de partida indisponível/);
 const falha=renderToStaticMarkup(React.createElement(PainelLancamento,{atual:lancamento,anterior:lancamento,periodo,partida:null}));
 assert.match(falha,/Linha de partida indisponível/);
 assert.match(falha,/Lojas e Radar/);
 assert.match(falha,/Procura sem resultado/);
});
