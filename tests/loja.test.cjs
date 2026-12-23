const {test}=require('node:test');const assert=require('node:assert/strict');
const React=require('react');const {renderToStaticMarkup:render}=require('react-dom/server');const {carregar}=require('./carregar.cjs');
const {loja,produto}=require('./fixtures/loja.cjs');
const caminho='src/app/(publico)/loja/[slug]/';
const nav={notFound(){throw Error('404');},useRouter(){return {push(){},refresh(){}};}};
function dados(op={}) {let chamadas=[]; const banco={rpc:async(n,p)=>{chamadas.push([n,p]);if(op.rede)throw Error('offline');return {data:op.data,error:op.error??null};},from:()=>({select(){return this;},eq:async()=>({data:op.config??[],error:op.error??null})})};return {chamadas,...carregar('src/lib/dados/vitrine-completa.ts',{'@/lib/supabase/server':{createClient:async()=>banco},'@clerk/nextjs/server':{}})};}
function tela(op={}) {op.leituras=[];return carregar(caminho+'page.tsx',{'next/navigation':nav,'@/lib/dados/busca-vitrine':{buscarProdutosVitrine:async(...args)=>{op.buscaArgs=args;return op.resultados??[];}},'@/lib/dados/vitrine-completa':{vitrinePublica:async()=>{op.leituras.push('vitrine');if(op.erroLoja)throw Error('interno');return op.v===null?null:{...loja,...op.v};},anunciosVitrine:async()=>{op.leituras.push('produtos');if(op.erroProdutos)throw Error('interno');return op.anuncios??[produto(1),produto(2),produto(3)];},anunciosPorPaginaVitrine:async()=>{op.leituras.push('paginação');if(op.erroConfig)throw Error('interno');return op.tamanho??2;},vitrineNovaAtiva:async()=>!!op.nova},'@clerk/nextjs/server':{auth:async()=>({userId:op.usuario??null})},'@/lib/dados/favoritos':{favoritosEntre:async(ids)=>{op.idsFavoritos=ids;return op.favoritos===undefined?new Set():op.favoritos;}},'@/app/(conta)/minha-conta/favoritos/actions':{definirFavorito:async()=>({ok:true,dados:{favorito:true}})},...op.mocks});}
async function html(op={}) {return render(await tela(op).default({params:Promise.resolve({slug:'loja-teste'}),searchParams:Promise.resolve(op.sp??{})}));}
test('loja: leitura distingue inexistente de falha e rejeita resposta malformada',async()=>{
 assert.equal(await dados({data:null}).vitrinePublica('loja-teste'),null);
 for(const op of [{error:{}},{rede:true},{data:[]},{data:{...loja,total_anuncios:-1}},{data:{...loja,slug:'outra'}}]) await assert.rejects(dados(op).vitrinePublica('loja-teste'));
 const d=dados({data:loja});assert.equal((await d.vitrinePublica(' LOJA-TESTE ')).slug,'loja-teste');assert.equal(await d.vitrinePublica('../segredo'),null);assert.equal(d.chamadas.length,1);
 // P5c: a equipe vê a prévia da loja em montagem; estado desconhecido continua recusado.
 assert.equal((await dados({data:{...loja,status:'montagem'}}).vitrinePublica('loja-teste')).status,'montagem');
 await assert.rejects(dados({data:{...loja,status:'qualquer'}}).vitrinePublica('loja-teste'));
});
test('loja: produtos validam identificador, ordem e página; erro não vira vazio',async()=>{
 for(const op of [{data:null},{error:{}},{rede:true},{data:[{id:'errado',na_pagina:true}]}]) await assert.rejects(dados(op).anunciosVitrine(loja.id));
 assert.deepEqual(await dados({data:[]}).anunciosVitrine(loja.id),[]);
 for(const args of [['x'],[loja.id,'x'],[loja.id,'recentes',0],[loja.id,'recentes',1001]]) await assert.rejects(dados({data:[]}).anunciosVitrine(...args));
 const d=dados({data:[produto(1)]});await d.anunciosVitrine(loja.id,'menor_preco',2);assert.deepEqual(d.chamadas[0][1],{p_vitrine_id:loja.id,p_ordem:'menor_preco',p_pagina:2});
});
test('loja: paginação usa configuração regional e não disfarça falha',async()=>{
 const config=[{microrregiao_id:null,valor:120},{microrregiao_id:loja.microrregiao_id,valor:'2,5'}];
 assert.equal(await dados({config}).anunciosPorPaginaVitrine(loja.microrregiao_id),3);assert.equal(await dados().anunciosPorPaginaVitrine(null),120);await assert.rejects(dados({error:{}}).anunciosPorPaginaVitrine(null));
});
test('loja: contato tem destino e texto corretos, copiar link e atalhos acessíveis',async()=>{
 const h=await html();const url=new URL(h.match(/href="(https:\/\/wa.me\/[^\"]+)"/)[1].replaceAll('&amp;','&'));
 assert.equal(url.pathname,'/5589999990002');assert.match(url.searchParams.get('text'),/https:\/\/mercadodaregiao.com.br\/loja\/loja-teste/);
 for(const t of ['Copiar link da loja','Informações da loja','Ver anúncios','Formas de pagamento','Como chegar','Instagram','Sobre nós','Faz entrega']) assert.ok(h.includes(t),t);
 assert.doesNotMatch(h,/Editar minha vitrine/);
 assert.doesNotMatch(h,/Negocie com cuidado|O contato acontece diretamente com a loja/);
});
test('loja: contato inválido e vitrine inativa não têm WhatsApp; prévia não oferece divulgação',async()=>{
 for(const whatsapp of [null,'','123','javascript:alert(1)']) {const h=await html({v:{whatsapp}});assert.doesNotMatch(h,/https:\/\/wa.me/);assert.match(h,/Contato por WhatsApp indisponível/);}
 const h=await html({v:{status:'suspensa',e_dono:true,site_url:'https://loja-inativa.example',telefone_publico:'5589999990002'}});assert.match(h,/Editar minha vitrine/);assert.match(h,/Prévia da vitrine fora do ar/);assert.doesNotMatch(h,/https:\/\/wa.me|Copiar link da loja|https:\/\/instagram|google.com\/maps|loja-inativa.example|href="tel:/);
});
test('loja: erro dos produtos mantém informações e contato, sem simular lista vazia',async()=>{
 for(const op of [{erroProdutos:true},{erroConfig:true}]) {const h=await html(op);assert.match(h,/Não conseguimos carregar os anúncios/);assert.match(h,/Tentar novamente/);assert.match(h,/Chamar no WhatsApp/);assert.doesNotMatch(h,/ainda não tem anúncio/);}
 assert.match(await html({erroLoja:true}),/Não conseguimos carregar a loja/);await assert.rejects(html({v:null}),/404/);
});
test('loja: estado vazio e página fora da faixa têm saídas úteis',async()=>{
 const vazia=await html({anuncios:[],v:{total_anuncios:0}});assert.match(vazia,/Esta loja ainda não tem anúncio no ar/);assert.doesNotMatch(vazia,/Adicionar produto/);
 const doDono=await html({anuncios:[],v:{total_anuncios:0,e_dono:true}});assert.match(doDono,/Sua loja ainda não tem anúncio no ar/);assert.match(doDono,/href="\/anunciar"[^>]*>.*Adicionar produto/s);assert.doesNotMatch(doDono,/Perguntar no WhatsApp/);
 assert.doesNotMatch(await html({anuncios:[],v:{total_anuncios:0,e_dono:true,status:'suspensa'}}),/Adicionar produto/);
 const h=await html({anuncios:[],sp:{pagina:'99',ordem:'menor_preco'}});assert.match(h,/Não tem mais produtos/);assert.match(h,/href="\/loja\/loja-teste\?ordem=menor_preco"/);
});
test('loja: menor preço preserva sequência global sem duplicar produtos das seções',async()=>{
 const a=[produto(1,{categoria_pai_nome:'Z'}),produto(2,{categoria_pai_nome:'A'}),produto(3,{na_pagina:false})];
 const h=await html({anuncios:a,sp:{ordem:'menor_preco'},v:{secoes:[{id:'secao',nome:'Seção de teste',anuncios:[a[2].id]}]}});
 assert.ok(h.indexOf('Produto de teste 1')<h.indexOf('Produto de teste 2'));assert.doesNotMatch(h,/Produto de teste 3|Seção de teste/);assert.match(h,/Do menor para o maior preço/);assert.match(h,/ordem=menor_preco&amp;pagina=2/);
});
test('loja: a posição das aparições segue a ordem na tela e não recomeça em cada grade',async()=>{
 const medir={'@/components/anuncio/medir-aparicoes':{MedirAparicoes:({pagina,ids,desde})=>React.createElement('i',{'data-medir-lista':`${pagina}:${desde}:${ids.length}`})}};
 const listas=(h)=>[...h.matchAll(/data-medir-lista="([^"]+)"/g)].map((m)=>m[1]);
 const a=[produto(1,{fixado:1}),produto(2,{fixado:2}),produto(3,{categoria_pai_nome:'Casa',grupo_ordem:1000}),produto(4,{categoria_pai_nome:'Casa',grupo_ordem:1000}),produto(5,{categoria_pai_nome:'Rural',grupo_ordem:2000})];
 const secoes=[{id:'s1',nome:'Escolhas',anuncios:[a[2].id]},{id:'vazia',nome:'Sem itens',anuncios:[]},{id:'s2',nome:'Ofertas',anuncios:[a[3].id,a[4].id]}];
 // 2 fixados, seções com 1 e 2 (a vazia some), grupos com 2 e 1.
 assert.deepEqual(listas(await html({mocks:medir,anuncios:a,tamanho:120,v:{secoes}})),['loja:0:2','loja:2:1','loja:3:2','loja:5:2','loja:7:1']);
 // Sem fixados nem seções, o primeiro grupo começa do zero; por preço há uma lista só.
 const simples=a.slice(2);
 assert.deepEqual(listas(await html({mocks:medir,anuncios:simples,tamanho:120,v:{secoes:[]}})),['loja:0:2','loja:2:1']);
 assert.deepEqual(listas(await html({mocks:medir,anuncios:a,tamanho:120,sp:{ordem:'menor_preco'},v:{secoes}})),['loja:0:5']);
});
test('loja: vitrine padrão preserva fixados, seções fora da página e categorias',async()=>{
 const a=[produto(1,{fixado:1}),produto(2),produto(3,{na_pagina:false})];const h=await html({anuncios:a,v:{secoes:[{id:'secao',nome:'Escolhas da loja',anuncios:[a[2].id]}]}});
 for(const t of ['Destaques da loja','Escolhas da loja','Produto de teste 1','Produto de teste 2','Produto de teste 3','Casa'])assert.ok(h.includes(t),t);
 const segunda=await html({anuncios:[produto(2)],sp:{pagina:'2'}});assert.doesNotMatch(segunda,/Destaques da loja|Escolhas da loja/);assert.match(segunda,/Página anterior/);
});
test('loja: metadados privados omitem nome, imagem e contato',async()=>{
 const p=await tela({v:{status:'suspensa',nome:'Nome privado'}}).generateMetadata({params:Promise.resolve({slug:'loja-teste'})});assert.equal(p.robots.index,false);assert.ok(!JSON.stringify(p).includes('Nome privado'));assert.equal(p.openGraph,undefined);
 const ok=await tela().generateMetadata({params:Promise.resolve({slug:'loja-teste'})});assert.equal(ok.alternates.canonical,'/loja/loja-teste');
});
test('loja: imagem nunca usa cache público; inativa/ausente é 404 e falha é 503',async()=>{
 for(const [v,status] of [[loja,200],[{...loja,status:'suspensa',e_dono:true},404],[null,404],['erro',503]]) {
 const {GET}=carregar(caminho+'imagem/route.tsx',{'@/lib/dados/vitrine-completa':{vitrinePublica:async()=>{if(v==='erro')throw Error('interno');return v;}},'next/og':{ImageResponse:class extends Response {constructor(_,op){super('imagem',op);}}}});
 const r=await GET(new Request('http://localhost'),{params:Promise.resolve({slug:'loja-teste'})});assert.equal(r.status,status);assert.equal(r.headers.get('cache-control'),'private, no-store');
 }
});
test('loja: horários, mapas e Instagram usam destinos seguros e limites válidos',()=>{
 const r=carregar('src/components/vitrine/regras.ts');assert.equal(r.situacaoAgora(loja.horarios,new Date('2026-11-09T14:00:00Z')).aberto,true);assert.equal(r.situacaoAgora(loja.horarios,new Date('2026-11-09T16:00:00Z')).aberto,false);
 assert.equal(r.linkComoChegar({lat:91,lng:0,endereco:null}),null);assert.match(r.linkComoChegar({lat:0,lng:0,endereco:null}),/destination=0,0$/);assert.equal(r.linkInstagram('javascript:alert(1)'),null);
});
test('loja nova: desligada mantém a página antiga, sem abas, coração, barra ou mapa',async()=>{
 const h=await html();assert.match(h,/Ver anúncios/);assert.doesNotMatch(h,/Categorias desta loja|Salvar .* nos favoritos|openstreetmap|href="#mapa-loja"/);
});
test('loja nova: abas fixas, coração por produto, barra com WhatsApp e mapa com o pino',async()=>{
 const a=[produto(1,{fixado:1}),produto(2,{categoria_pai_nome:'Casa'})];
 const h=await html({nova:true,anuncios:a,v:{lat:-10.4,lng:-45.16}});
 assert.match(h,/aria-label="Categorias desta loja"/);for(const t of ['href="#destaques-loja"','href="#grupo-0"','href="#informacoes-loja"'])assert.ok(h.includes(t),t);
 assert.doesNotMatch(h,/Ver anúncios \(/);
 assert.equal((h.match(/Entre para salvar/g)??[]).length,2);assert.match(h,/redirect_url=%2Floja%2Floja-teste/);
 assert.equal((h.match(/https:\/\/tile.openstreetmap.org\/16\//g)??[]).length,9);assert.match(h,/mlat=-10.400000&amp;mlon=-45.160000/);assert.match(h,/href="#mapa-loja"/);assert.match(h,/colaboradores do OpenStreetMap/);
 assert.equal((h.match(/https:\/\/wa.me\//g)??[]).length,2,'WhatsApp no topo e na barra');
 assert.equal((h.match(/data-medir="whatsapp"/g)??[]).length,2,'cliques no WhatsApp contados');assert.match(h,/data-medir="mapa"/);
});
test('loja nova: favoritos marcados, falha desliga o coração e loja sem pino usa Como chegar',async()=>{
 const a=[produto(1),produto(2)];
 const marcado=await html({nova:true,usuario:'user_1',anuncios:a,favoritos:new Set([a[0].id]),v:{lat:null,lng:null}});
 assert.match(marcado,/aria-pressed="true"/);assert.match(marcado,/aria-pressed="false"/);assert.doesNotMatch(marcado,/openstreetmap|href="#mapa-loja"/);
 const falha=await html({nova:true,usuario:'user_1',anuncios:a,favoritos:null});assert.equal((falha.match(/Favorito indisponível/g)??[]).length,2);
});
test('loja nova: produto de seção fora desta página também vem com o coração certo',async()=>{
 const a=[produto(1),produto(2),produto(3,{na_pagina:false})];const op={nova:true,usuario:'user_1',anuncios:a,favoritos:new Set([a[2].id]),v:{secoes:[{id:'secao',nome:'Escolhas da loja',anuncios:[a[2].id]}]}};
 const h=await html(op);assert.deepEqual([...op.idsFavoritos].sort(),a.map(x=>x.id).sort());assert.match(h,/aria-pressed="true"/);
});
test('loja nova: prévia só para o dono com ?nova=1, preservada nos links; inativa não favorita',async()=>{
 assert.doesNotMatch(await html({sp:{nova:'1'}}),/Categorias desta loja/);
 const dono=await html({sp:{nova:'1',ordem:'menor_preco'},v:{e_dono:true}});assert.match(dono,/Categorias desta loja/);assert.match(dono,/nova=1&amp;ordem=menor_preco/);
 const inativa=await html({sp:{nova:'1'},v:{e_dono:true,status:'suspensa'}});assert.doesNotMatch(inativa,/favoritos|wa.me|openstreetmap/);
});

test('vitrine comercial: detalhes progressivos, descoberta e isolamento condicional da barra',async()=>{
 const h=await html({nova:true});
 assert.match(h,/data-vitrine-loja/);
 assert.match(h,/href="\/busca"[^>]*><span[^>]*>Ver região/);
 assert.match(h,/<details[^>]*id="informacoes-loja"/);
 assert.match(h,/<summary[^>]*>Informações da loja/);
 const semContato=await html({nova:true,v:{whatsapp:null,endereco:null,lat:null,lng:null}});
 assert.doesNotMatch(semContato,/data-barra-loja/);
 assert.match(semContato,/Contato por WhatsApp indisponível/);
});

test('vitrine: vendedor já identificado no topo não se repete nos cards',async()=>{
 const h=await html({nova:true});
 const artigos=h.match(/<article[\s\S]*?<\/article>/g)??[];
 assert.ok(artigos.length>0);
 for(const a of artigos) assert.ok(!a.includes(loja.nome));
});

test('loja: busca só ocupa espaço a partir de oito produtos e preserva ordem',async()=>{
 assert.doesNotMatch(await html({v:{total_anuncios:6}}),/Buscar nesta loja/);
 assert.match(await html({v:{total_anuncios:8},sp:{ordem:'menor_preco'}}),/Buscar nesta loja/);
});

test('loja: busca sem resultado tem saída, termo e filtros sem repetir seções',async()=>{
 const op={v:{total_anuncios:8,e_dono:true},nova:true,sp:{q:' sofá ',ordem:'menor_preco',nova:'1'}};
 const h=await html(op);assert.match(h,/Nenhum produto encontrado/);assert.match(h,/Ver todos os produtos/);
 assert.match(h,/name="nova" value="1"/);assert.match(h,/name="ordem" value="menor_preco"/);
 assert.deepEqual(op.buscaArgs,[loja.id,'sofá','menor_preco',1]);
});

test('loja vazia mantém uma saída para a região sem repetir a ação nem oferecer zero anúncios', async () => {
  const vazia = await html({ anuncios: [], v: { total_anuncios: 0 } });
  assert.equal((vazia.match(/href="\/busca"/g) || []).length, 1);
  assert.match(vazia, /Ver anúncios da região/);
  assert.doesNotMatch(vazia, /Ver anúncios \(0\)/);
});

test('loja sem ativos dispensa produtos, paginação e favoritos e abre informações em um único lugar', async () => {
  const op = {
    nova: true, usuario: 'user_1', v: { total_anuncios: 0, secoes: [{ id: 'a', nome: 'Sem itens', anuncios: [] }] },
    erroProdutos: true, erroConfig: true,
  };
  const h = await html(op);
  assert.deepEqual(op.leituras, ['vitrine']);
  assert.equal(op.idsFavoritos, undefined);
  assert.match(h, /Esta loja ainda não tem anúncio no ar/);
  assert.match(h, /<summary[^>]*>Informações da loja/);
  assert.doesNotMatch(h, /href="#informacoes-loja"|Sem itens|Não conseguimos carregar os anúncios/);
  assert.match(h, /data-barra-loja/);
  assert.match(h, /data-medir="whatsapp"/);
});

test('loja: busca, ordem e página sobrevivem à ida ao anúncio e à tentativa após erro', async () => {
  const op = { v: { total_anuncios: 9 }, sp: { q: ' sofá azul ', ordem: 'menor_preco', pagina: '2' }, resultados: [produto(1)] };
  const h = await html(op);
  const produtoHref = h.match(/<article[^>]*><a[^>]*href="([^"]+)"/)[1];
  const volta = new URL(produtoHref, 'https://exemplo.test').searchParams.get('voltar');
  assert.equal(volta, '/loja/loja-teste?q=sof%C3%A1+azul&ordem=menor_preco&pagina=2');
  const limpar = h.match(/<a[^>]*aria-label="Limpar busca[^>]*>/)[0];
  assert.match(limpar, /href="\/loja\/loja-teste\?ordem=menor_preco"/);
  assert.match(h, /<label[^>]*>Buscar nesta loja<\/label>/);
  assert.match(h, /aria-current="true"[^>]*>.*Menor preço/s);
  for (const erro of [{ erroLoja: true }, { erroConfig: true }]) {
    const falhou = await html({ ...op, ...erro });
    assert.ok(falhou.includes('href="' + volta.replaceAll('&', '&amp;') + '"'));
    assert.match(falhou, /Tentar novamente/);
  }
});

test('loja: a situação atual fica visível ao abrir informações e a grade semanal abre à parte', async () => {
  const h = await html({ nova: true, v: { horarios: { seg: [{ abre: '08:00', fecha: '12:00' }] } } });
  assert.equal((h.match(/Informações da loja/g) || []).length, 1);
  assert.match(h, /Horário de funcionamento[\s\S]*?(?:Aberto|Fechado) agora[\s\S]*?<details><summary[^>]*>Horários da semana<\/summary>[\s\S]*?<table/);
  assert.match(h, /08:00 às 12:00/);
});
