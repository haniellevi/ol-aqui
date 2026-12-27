const {test} = require('node:test');
const assert = require('node:assert/strict');
const {carregar} = require('./carregar.cjs');
const {renderToStaticMarkup} = require('react-dom/server');
const id = '70000000-0000-4000-a000-000000000002';
const banco = db => ({ '@/lib/supabase/server': {createClient:async()=>db}, '@clerk/nextjs/server': { auth:async()=>({userId:'cliente'}) } });

test('Conversas diferencia ausência de dados, acesso restrito e falha recuperável',async()=>{
  let modo;
  const api = carregar('src/lib/dados/conversas.ts', { '@supabase/supabase-js': {}, ...banco({rpc:async nome=>{
    if(modo==='rede') throw Error('offline');
    if(modo==='erro') return {error:{}};
    if(modo==='invalido') return {data:[{}]};
    return {data:nome==='conversas_ligadas'?false:[]};
  }}), 'next/navigation': {} });
  const ler=()=>[api.conversasLigadas(),api.minhasConversas(),api.detalheConversa(id),api.mensagensDaConversa(id)];
  for(modo of ['erro','rede','invalido']){
    assert.ok((await Promise.allSettled(ler())).every(r=>r.status==='rejected'));
    assert.equal(await api.detalheConversa('inválido'),null);
  }
  modo='normal';
  assert.deepEqual(await Promise.all(ler()),[false,[],null,[]]);
});

test('Radar só sugere categoria inequívoca e permite filtro sem acento',()=>{
  const {categoriasPedido} = carregar('src/lib/categoria-pedido.ts');
  const opcao = {id,nome:'Bicicletas e ciclismo'};
  const grupos=[{id:'1',nome:'Esporte',filhas:[opcao,{id:'2',nome:'Tênis'}]}];
  assert.equal(categoriasPedido(grupos,' Bicicleta ','').sugestao,opcao);
  assert.equal(categoriasPedido(grupos,'bici','').sugestao,null);
  assert.equal(categoriasPedido(grupos,'','tenis').opcoes.length,1);
  grupos.push({id:'3',nome:'Calçados',filhas:[{id:'4',nome:'Tênis'}]});
  assert.equal(categoriasPedido(grupos,'tenis','').sugestao,null);
});

test('busca avançada recebe facetas, UF e preço anterior em uma viagem',async()=>{
  const chamadas=[];
  const dados=carregar('src/lib/dados/anuncios.ts',{ '@supabase/supabase-js': {}, 'next/navigation': {}, ...banco({rpc:async(nome)=>{
    chamadas.push(nome);
    return {data:{anuncios:[{id,uf:'PI',preco_antes_centavos:100,total:1}],total:1,facetas:{ano:1}}};
  }}), 'next/headers': {} });
  const r=await dados.buscarAnuncios({regiao:'corrente-pi',categoria:'carros',facetas:true});
  assert.deepEqual(chamadas,['buscar_facetas_cards']);
  assert.equal(r.anuncios[0].uf,'PI');
  assert.equal(r.anuncios[0].preco_antes_centavos,100);
  assert.equal(r.facetas.ano,1);
});

test('loja filtra antes de paginar, com desempate e totais independentes',async()=>{
  const ordem=[];
  const q={
    select(){return this},eq(c,v){assert.deepEqual([c,v],['vitrine_id',id]);return this},
    in(c,v){assert.deepEqual([c,v],['status',['pausado','expirado']]);return this},
    order(c,v){ordem.push([c,v.ascending]);return this},
    range(a,b){assert.deepEqual([a,b],[480,503]);return {data:[{id,status:'pausado'}]}}
  };
  const dados=carregar('src/lib/dados/anuncios.ts',{ 'next/headers': {}, '@supabase/supabase-js': {}, 'next/navigation': {},...banco({
    from:()=>q,rpc:async(nome,p)=>{assert.equal(nome,'contagens_anuncios_loja');assert.equal(p.p_vitrine,id);return {data:[{situacao:'pausado',quantidade:501}]}}
  }),'@/lib/dados/loja-ativa':{lojaEscolhida:async()=>({id})}});
  assert.equal((await dados.anunciosDaLoja(['pausado','expirado'],21,24))[0].id,id);
  assert.deepEqual(ordem,[['atualizado_em',false],['id',false]]);
  assert.equal((await dados.contagensDaLoja()).get('pausado'),501);
});

test('ajudante vê contexto da loja e plano com Radar antes dos demais',async()=>{
  const pagina=carregar('src/app/(publico)/planos/page.tsx',{ '@supabase/supabase-js': {}, 'next/navigation': {}, 'next/headers': {},
    ...banco({}),'@/lib/dados/conta':{meuPerfilEVitrine:async()=>({vitrine:null,perfil:{microrregiao_id:id}})},
    '@/lib/dados/gratuidade':{gratuidadeRegional:async()=>null},
    '@/lib/dados/loja-ativa':{lojaEscolhida:async()=>({nome:'Loja teste',dono:false})},
    '@/lib/dados/vitrine-completa':{perguntasDosPlanos:async()=>[],planosPublicos:async()=>[
      {nome:'Plano gratuito',codigo:'a',publico:'pf',preco_centavos:0},
      {nome:'Com propostas',codigo:'b',publico:'pj',preco_centavos:4550,periodo_dias:30,acesso_radar:true}
    ]}
  });
  const html=renderToStaticMarkup(await pagina.default({searchParams:Promise.resolve({origem:'radar'})}));
  assert.match(html,/Loja teste/);
  assert.match(html,/Voltar à loja/);
  assert.match(html,/por 30 dias/);
  assert.match(html,/Abrir minha própria loja/);
  assert.ok(html.indexOf('Com propostas')>=0 && html.indexOf('Com propostas')<html.indexOf('Plano gratuito'));
  assert.doesNotMatch(html,/Começar a vender/);
});

test('documentos com marcadores não chegam à publicação',async()=>{
  let chamadas=0;
  const a=carregar('src/app/admin/textos/actions.ts',{ 'next/cache': {},'@/lib/admin/auth':{exigirAdmin:async()=>({supabase:{rpc:async()=>{chamadas++;}}})}});
  const form=new FormData();
  form.set('tipo','privacidade');
  for (const marcador of ['[a preencher pela equipe: razão social]','[A PREENCHER: nome e e-mail]']) {
    form.set('conteudo',marcador);
    assert.match((await a.publicarDocumento({},form)).erro,/pendentes/);
  }
  assert.equal(chamadas,0);
});
