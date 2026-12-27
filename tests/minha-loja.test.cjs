const test = require('node:test');
const assert = require('node:assert/strict');
const {carregar} = require('./carregar.cjs');
const uid='user_loja', id='95000000-0000-4000-a000-000000000001';
const base='https://store.test';
process.env.NEXT_PUBLIC_SUPABASE_URL=base;
const img=(p='loja',user=uid,n='foto.webp')=>`${base}/storage/v1/object/public/anuncios/${user}/${p}/${n}`;
const defaults={vitrine_id:id,nome:'Loja de teste',whatsapp:'(89) 99999-0001',cidade:'Corrente',bairro:'Centro',logo_url:'',banner_tipo:'modelo',banner_url:'',banner_cor:'#4B1248',banner_modelo:'liso',endereco:'Rua de teste',lat:'',lng:'',instagram:'',sobre:'',faz_entrega:'',entrega_obs:'',horarios:''};
function form(values={}){const f=new FormData();for(const [k,v] of Object.entries({...defaults,...values})) {if(Array.isArray(v))v.forEach(x=>f.append(k,x));else f.set(k,v);}return f;}
function ambiente(o={}) {
 const chamadas=[];
 const v={id,dono_id:uid,tipo:'loja',slug:'loja-teste',status:'ativa',cidade:'Corrente',logo_url:img(),banner_url:img('vitrine'),banner_tipo:'modelo',banner_cor:'#4B1248',formas_pagamento:['Crediário antigo'],...o.v};
 const q={insert(x){chamadas.push(['insert',x]);return this;},single(){return this.maybeSingle();},update(x){chamadas.push(['update',x]);return this;},eq(...x){chamadas.push(['eq',...x]);return this;},select(){return this;},async maybeSingle(){if(o.rede)throw Error('segredo');return {data:o.zero?null:{id:o.idRetorno??id},error:o.erro??null};}};
 const db={from(){return q;},storage:{from(){return {async createSignedUploadUrl(p){chamadas.push(['upload',p]);return {data:{signedUrl:'https://signed.test'},error:null};},getPublicUrl(p){return {data:{publicUrl:`${base}/storage/v1/object/public/anuncios/${p}`}};}};}}};
 const mocks={
  '@clerk/nextjs/server':{auth:async()=>({userId:o.semLogin?null:uid})},
  'next/cache':{revalidatePath:p=>chamadas.push(['cache',p])},
  '@/lib/supabase/server':{createClient:async()=>db},
  '@/lib/dados/fotos':{apagarFoto:async u=>{chamadas.push(['delete',u]);return {ok:true};}},
  '@/lib/dados/vitrine-completa':{minhaVitrineCompleta:async()=>{if(o.falhaLeitura)throw Error('segredo');return o.semLoja?null:v;},meusRecursosVitrine:async()=>{if(o.falhaPlano)throw Error('segredo');return {foto_fachada:!o.semFoto};},opcoesVitrine:async()=>({cores:['#4B1248','#E76824'],formasPagamento:['Pix','Dinheiro']})},
  '@/lib/dados/regiao':{listarCidades:async()=>o.semCidades?[]:[{nome:'Corrente'},{nome:'Cristalândia do Piauí'}]},
  'next/headers':{headers:async()=>new Headers(),cookies:async()=>({get:()=>undefined,getAll:()=>[]})},
  '@/lib/supabase/admin':{supabaseAdmin:()=>{throw new Error('banco não usado neste teste');}},
 };
 const {'@/lib/dados/regiao':_regiao,...mocksVitrine}=mocks;
 return {a:carregar('src/app/(conta)/minha-conta/loja/actions.ts',mocks),b:carregar('src/app/(conta)/minha-conta/loja/vitrine-actions.ts',mocksVitrine),chamadas};
}
test('Minha loja: salvar dados, capa e informações exige a identidade proprietária',async()=>{
 for(const o of [{semLogin:true},{semLoja:true},{v:{tipo:'pf'}},{falhaLeitura:true}]) {
  const {a,b,chamadas}=ambiente(o);
  for(const r of [await a.salvarLoja(null,form()),await b.salvarBanner(null,form()),await b.salvarInformacoes(null,form())])assert.ok(r.erro);
  assert.equal(chamadas.some(x=>x[0]==='update'),false);
 }
});
test('Minha loja: zero linhas, outra linha, banco e rede não confirmam sucesso nem removem imagem',async()=>{
 for(const o of [{zero:true},{idRetorno:'outro'},{erro:{message:'segredo'}},{rede:true}]) {
  const {a,b,chamadas}=ambiente(o);
  for(const r of [await a.salvarLoja(null,form()),await b.salvarBanner(null,form()),await b.salvarInformacoes(null,form())]){assert.ok(r.erro);assert.ok(!r.ok);assert.ok(!r.erro.includes('segredo'));}
  assert.equal(chamadas.some(x=>['cache','delete'].includes(x[0])),false);
 }
});
test('Minha loja: duplicidades indicam o campo sem repetir dados da restrição', async () => {
  for (const [erro, campo, mensagem] of [
    [{ code: '23505', message: 'duplicate key value violates unique constraint "vitrines_nome_loja_unico"', details: 'nome privado' }, 'nome', /loja com esse nome/],
    [{ code: '23505', details: 'campo:whatsapp' }, 'whatsapp', /vinculado a outra conta/],
  ]) {
    const { a, chamadas } = ambiente({ erro });
    const resposta = await a.salvarLoja(null, form());
    assert.match(resposta.campos[campo], mensagem);
    assert.equal(JSON.stringify(resposta).includes('nome privado'), false);
    assert.equal(chamadas.some(c => c[0] === 'cache' || c[0] === 'delete'), false);
  }
});
test('Minha loja: salva somente campos permitidos, confirma linha e atualiza contato público',async()=>{
 const {a,chamadas}=ambiente();assert.ok((await a.salvarLoja(null,form({nome:'  Loja   Local ',dono_id:'outro',status:'suspensa',plano_id:'gratis'}))).ok);
 assert.deepEqual(chamadas.find(x=>x[0]==='update')[1],{nome:'Loja Local',whatsapp:'5589999990001',cidade:'Corrente',bairro:'Centro',logo_url:null});
 assert.ok(chamadas.some(x=>x[0]==='eq'&&x[1]==='dono_id'&&x[2]===uid));
 assert.ok(chamadas.some(x=>x[0]==='cache'&&x[1]==='/anuncio/[idslug]'));
 assert.equal(chamadas.filter(x=>x[0]==='delete').length,1);
});
test('Minha loja: valida nome, telefone, região, uploads alheios e entradas não textuais',async()=>{
 for(const valores of [{nome:'x'},{whatsapp:'123'},{cidade:'Cidade de fora'},{bairro:'x'.repeat(81)},{logo_url:img('loja','outro')},{logo_url:img('loja',uid,'a..webp')},{logo_url:'https://evil.test/a.webp'},{nome:new Blob(['nome'])}]){
  const {a,chamadas}=ambiente();assert.ok((await a.salvarLoja(null,form(valores))).erro);assert.equal(chamadas.some(x=>x[0]==='update'),false);
 }
 const {a}=ambiente({semCidades:true});assert.ok((await a.salvarLoja(null,form({cidade:'Nova cidade'}))).erro);assert.ok((await a.salvarLoja(null,form())).ok);
});
test('Minha loja: envio de logo/capa limita formato, dono, suspensão e plano',async()=>{
 for(const o of [{semLogin:true},{semLoja:true},{v:{status:'suspensa'}},{falhaLeitura:true}]){
  const {a,b,chamadas}=ambiente(o);assert.equal((await a.prepararEnvioImagemLoja('logo','webp',id)).ok,false);assert.equal((await b.prepararEnvioBanner('jpg',id)).ok,false);assert.equal(chamadas.some(x=>x[0]==='upload'),false);
 }
 for(const o of [{semFoto:true},{falhaPlano:true}])assert.equal((await ambiente(o).b.prepararEnvioBanner('jpg',id)).ok,false);
 const {a,b,chamadas}=ambiente();assert.equal((await a.prepararEnvioImagemLoja('capa','webp',id)).ok,false);assert.equal((await a.prepararEnvioImagemLoja('logo','html',id)).ok,false);assert.equal((await b.prepararEnvioBanner('html',id)).ok,false);
 assert.ok((await a.prepararEnvioImagemLoja('logo','webp',id)).ok);assert.ok((await b.prepararEnvioBanner('jpg',id)).ok);
 assert.match(chamadas.find(x=>x[0]==='upload')[1],/^user_loja\/loja\/logo-[\w-]+\.webp$/);
});
test('Capa: bloqueia enum, cor, URL e foto ausente; conserva foto no plano menor',async()=>{
 for(const values of [{banner_tipo:'outro'},{banner_modelo:'html'},{banner_cor:'#FFFFFF'},{banner_url:img('vitrine','outro')},{banner_url:img('vitrine',uid,'a..webp')},{banner_tipo:'foto',banner_url:''}])assert.ok((await ambiente().b.salvarBanner(null,form(values))).erro);
 const {b,chamadas}=ambiente({semFoto:true,v:{banner_tipo:'foto'}});assert.ok((await b.salvarBanner(null,form({banner_cor:'#E76824'}))).ok);
 assert.equal(chamadas.find(x=>x[0]==='update')[1].banner_url,img('vitrine'));assert.equal(chamadas.some(x=>x[0]==='delete'),false);
 assert.ok((await ambiente({falhaPlano:true,v:{banner_tipo:'foto'}}).b.salvarBanner(null,form())).erro);
});
test('Capa: salvar apenas o modelo remove a capa publicada pelo piloto', async () => {
 const capa = '/api/loja/imagem/95000000-0000-4000-a000-000000000003';
 const { b, chamadas } = ambiente({ semFoto:true, v:{ capa_url:capa, banner_url:null } });
 assert.ok((await b.salvarBanner(null,form())).ok);
 assert.deepEqual(chamadas.find(x=>x[0]==='update')[1], {
  banner_tipo:'modelo', banner_url:null, banner_cor:'#4B1248', banner_modelo:'liso', capa_url:null,
 });
 assert.equal(chamadas.some(x=>x[0]==='delete'),false);
});
test('Capa: trocar foto de um banner legado mantém uma capa independente', async () => {
 const { b, chamadas } = ambiente({ v:{ capa_url:img() } });
 assert.ok((await b.salvarBanner(null,form({ banner_tipo:'foto', banner_url:img('vitrine',uid,'nova.webp') }))).ok);
 assert.equal(Object.hasOwn(chamadas.find(x=>x[0]==='update')[1],'capa_url'),false);
});
test('Informações: horários válidos incluem meia-noite sem modificar o fechamento',async()=>{
 const h={seg:[{abre:'08:00',fecha:'12:00'},{abre:'14:00',fecha:'24:00'}],dom:[]};const {b,chamadas}=ambiente();
 assert.ok((await b.salvarInformacoes(null,form({horarios:JSON.stringify(h),instagram:'https://www.instagram.com/loja.local/',formas_pagamento:['Pix','Crediário antigo','Pix'],faz_entrega:'sim',entrega_obs:'Entrega local'}))).ok);
 const saved=chamadas.find(x=>x[0]==='update')[1];assert.deepEqual(saved.horarios,h);assert.equal(saved.instagram,'loja.local');assert.deepEqual(saved.formas_pagamento,['Pix','Crediário antigo']);assert.equal(saved.faz_entrega,true);
});
test('Informações: recusa sobreposição, horário invertido, dia desconhecido e contato inválido',async()=>{
 for(const values of [{horarios:'{'},{horarios:JSON.stringify({seg:[{abre:'18:00',fecha:'08:00'}]})},{horarios:JSON.stringify({seg:[{abre:'08:00',fecha:'12:00'},{abre:'11:00',fecha:'15:00'}]})},{horarios:JSON.stringify({x:[]})},{horarios:JSON.stringify({seg:[{abre:'24:00',fecha:'24:00'}]})},{instagram:'nome..invalido'},{lat:'90.1',lng:'-42'},{lat:'-10',lng:''},{faz_entrega:'talvez'},{formas_pagamento:['Outra']},{sobre:new Blob(['txt'])}]){
  const {b,chamadas}=ambiente();assert.ok((await b.salvarInformacoes(null,form(values))).erro);assert.equal(chamadas.some(x=>x[0]==='update'),false);
 }
});
test('Minha loja: leitura estrita distingue ausência, erro de serviço e loja alheia',async()=>{
 for(const o of [{data:null,error:null},{data:null,error:{message:'falhou'}},{data:{id,dono_id:'outro'},error:null},{data:{id,dono_id:uid,formas_pagamento:[]},error:null}]){
  const q={select(){return this;},eq(){return this;},maybeSingle:async()=>o};const {minhaVitrineCompleta}=carregar('src/lib/dados/vitrine-completa.ts',{ '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },'@clerk/nextjs/server':{auth:async()=>({userId:uid})},'@/lib/dados/loja-ativa':{lojaEscolhida:async()=>({id,nome:'Loja',dono:true})},'@/lib/supabase/server':{createClient:async()=>({from:()=>q,rpc:()=>({maybeSingle:async()=>({data:null,error:null})})})}});
  if(o.error||o.data?.dono_id==='outro')await assert.rejects(minhaVitrineCompleta(true));else assert.equal((await minhaVitrineCompleta(true))?.id??null,o.data?.id??null);
 }
});
test('Capa: recusa arquivo vazio ou maior que 20 MB antes de decodificar',async()=>{
 const {abrirFoto}=carregar('src/components/vitrine/cortar-banner.ts');await assert.rejects(abrirFoto(new Blob([])),/20 MB/);await assert.rejects(abrirFoto(new Blob([new Uint8Array(20*1024*1024+1)])),/20 MB/);
});

// Etapa P5b-2b: o ajudante cuida da Minha loja da loja escolhida, sem mudar nome nem WhatsApp.
test('Minha loja do ajudante: salva sem nome e WhatsApp, fotos na pasta do dono e sem capa do Merc',async()=>{
 const dono='user_dono';
 const {a,b,chamadas}=ambiente({v:{dono_id:dono,ajudante:true,nome:'Loja do Zé',whatsapp:'5589999990001',logo_url:img('loja',dono),banner_url:img('vitrine',dono)}});
 const f=form({nome:'Nome trocado',whatsapp:'(89) 98888-0000'});
 assert.ok((await a.salvarLoja(null,f)).ok);
 assert.deepEqual(chamadas.find(x=>x[0]==='update')[1],{cidade:'Corrente',bairro:'Centro',logo_url:null});
 assert.ok(chamadas.some(x=>x[0]==='eq'&&x[1]==='dono_id'&&x[2]===dono));
 assert.equal(chamadas.filter(x=>x[0]==='delete').length,1,'Logo antiga do dono apagada');
 assert.ok((await a.prepararEnvioImagemLoja('logo','webp',id)).ok);
 assert.ok((await b.prepararEnvioBanner('jpg',id)).ok);
 const envios=chamadas.filter(x=>x[0]==='upload').map(x=>x[1]);
 assert.match(envios[0],/^user_dono\/loja\/logo-[\w-]+\.webp$/);
 assert.match(envios[1],/^user_dono\/vitrine\/banner-[\w-]+\.jpg$/);
 const aki=await b.aplicarBannerAki('95000000-0000-4000-a000-000000000009',50,null);
 assert.equal(aki.ok,false);
 assert.match(aki.erro.mensagem,/Só o dono/);
});

test('Minha loja: troca de loja em outra aba ou perda do vínculo não redireciona edições e fotos', async () => {
  const outra = '95000000-0000-4000-a000-000000000002';
  for (const v of [{ id: outra }, { id: outra, ajudante: true, dono_id: 'user_outro' }, { id }]) {
    const { a, b, chamadas } = ambiente({ v, idRetorno: v.id });
    const original = v.id === id ? undefined : id;
    const f = form();
    if (!original) f.delete('vitrine_id');
    for (const salvar of [a.salvarLoja, b.salvarBanner, b.salvarInformacoes]) {
      assert.match((await salvar(null, f)).erro, /loja selecionada mudou/);
    }
    for (const resposta of [
      await a.prepararEnvioImagemLoja('logo', 'webp', original),
      await b.prepararEnvioBanner('jpg', original),
      await b.criarSecao('Novidades', original),
      await b.definirProdutosSecao(id, [], original),
      await b.fixarNaLoja(id, true, original),
    ]) {
      assert.equal(resposta.ok, false);
      assert.match(resposta.erro.mensagem, /loja selecionada mudou/);
    }
    assert.deepEqual(chamadas, []);
  }
});

test('Minha loja: gerente cria seção na loja aberta', async () => {
  const { b, chamadas } = ambiente({ v: { ajudante: true, dono_id: 'user_dono' } });
  assert.ok((await b.criarSecao('Novidades', id)).ok);
  assert.deepEqual(chamadas.find(x => x[0] === 'insert')[1], { vitrine_id: id, nome: 'Novidades' });
});

test('Minha loja: seleção incompleta não limpa a seção nem muda a ordem ou visibilidade', async () => {
  const { b, chamadas } = ambiente();
  for (const lista of [null, undefined, '', [id, 'incompleto'], [null]]) {
    assert.equal((await b.definirProdutosSecao(id, lista, id)).ok, false);
  }
  assert.equal((await b.mostrarSecao(id, 'false')).ok, false);
  assert.equal((await b.fixarNaLoja(id, null, id)).ok, false);
  assert.equal((await b.moverSecao(id, 'outra')).ok, false);
  assert.equal((await b.moverFixado(id, null)).ok, false);
  assert.deepEqual(chamadas, []);
});
