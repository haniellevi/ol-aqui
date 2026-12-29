const {test}=require('node:test');
const assert=require('node:assert/strict');
const {carregar}=require('./carregar.cjs');

// Códigos de WhatsApp: resposta de cada motivo de recusa, DDD e cadastro de região e cidade com DDD.
// Banco e WhatsApp simulados; dados fictícios.
const env={EVOLUTION_URL:'https://whatsapp.exemplo.test',EVOLUTION_API_KEY:'chave-de-teste',EVOLUTION_INSTANCE:'olaki',WHATSAPP_OTP_SECRET:'segredo-de-teste-com-mais-de-32-caracteres',TURNSTILE_SECRET_KEY:'captcha-secret',NEXT_PUBLIC_TURNSTILE_SITE_KEY:'site-key',TURNSTILE_HOSTNAMES:'app.exemplo.test'};

function acoesCodigo(reserva){
 Object.assign(process.env,env);
 const chamadas=[];
 const q={update(){return q;},eq(){return q;},then(resolve){return Promise.resolve({error:null}).then(resolve);}};
 const a=carregar('src/app/confirmar-celular/actions.ts',{
  '@clerk/nextjs/server':{auth:async()=>({userId:'user_a'})},
  '@/lib/perfil':{garantirPerfil:async()=>'user_a'},
  '@/lib/conta-exclusao':{contaEmExclusao:async()=>!!reserva.naLixeira},
  '@/lib/telefone-regiao':{dddDoPerfil:async()=>'89',numeroComRegiao:async(n)=>n==='lixo'?null:'5589999931001'},
  '@/lib/whatsapp/servico':{...carregar('src/lib/whatsapp/servico.ts'),validarTurnstile:async()=>true,enviarCodigo:async(...v)=>{chamadas.push(['envio',...v]);return reserva.envio??'enviado';}},
  '@/lib/supabase/admin':{supabaseAdmin:()=>({from:()=>q,rpc:async(nome,args)=>{chamadas.push(['rpc',nome,args]);return {data:reserva.motivo??'reservado',error:null};}})},
  'next/cache':{revalidatePath(){}},
 });
 return {a,chamadas};
}

test('número de outra conta: resposta neutra, sem envio, sem dizer de quem é',async()=>{
 const {a,chamadas}=acoesCodigo({motivo:'em_uso'});
 const r=await a.solicitarCodigo('(89) 99999-0001','tok','user_a');
 assert.match(r.erro,/Este número não pode ser usado aqui\. Use outro número ou fale com a equipe\./);
 assert.doesNotMatch(r.erro,/user_|outra conta|já está/);
 assert.equal(chamadas.some(c=>c[0]==='envio'),false);
});

test('teto por número: diz o motivo e quando tentar de novo, sem envio',async()=>{
 const {a,chamadas}=acoesCodigo({motivo:'teto_numero'});
 const r=await a.solicitarCodigo('(89) 99999-0001','tok','user_a');
 assert.match(r.erro,/máximo de códigos de hoje/);
 assert.match(r.erro,/amanhã/);
 assert.equal(r.aguardar,undefined);
 assert.equal(chamadas.some(c=>c[0]==='envio'),false);
});

test('teto por conta: diz o motivo e quando tentar de novo, sem envio',async()=>{
 const {a,chamadas}=acoesCodigo({motivo:'teto_conta'});
 const r=await a.solicitarCodigo('(89) 99999-0001','tok','user_a');
 assert.match(r.erro,/Você já pediu o máximo de códigos de hoje/);
 assert.match(r.erro,/amanhã/);
 assert.equal(chamadas.some(c=>c[0]==='envio'),false);
});

test('WhatsApp de verificação fora do ar não culpa o número',async()=>{
 const {a}=acoesCodigo({motivo:'reservado',envio:'falha'});
 const r=await a.solicitarCodigo('(89) 99999-0001','tok','user_a');
 assert.match(r.erro,/indisponível agora/);
 assert.doesNotMatch(r.erro,/Confira o número/);
});

test('pedido normal continua enviando o código',async()=>{
 const {a,chamadas}=acoesCodigo({motivo:'reservado'});
 const r=await a.solicitarCodigo('(89) 99999-0001','tok','user_a');
 assert.ok(r.desafio);
 assert.equal(chamadas.filter(c=>c[0]==='envio').length,1);
});

// ---------------------------------------------------------------------------
// Painel: região e cidade com DDD
// ---------------------------------------------------------------------------

// Banco de mentira do painel: cada tabela devolve as linhas pedidas e grava o que for inserido.
function painel({regiaoDdd=null,cidadesDdd=[],rpcErro=null}={}){
 const gravado={insert:[],rpc:[]};
 const linhas={microrregioes:{ddd:regiaoDdd},cidades:cidadesDdd.map(ddd=>({ddd}))};
 const supabase={
  from(tabela){
   const q={
    select(){return q;},
    eq(){return q;},
    maybeSingle:async()=>({data:tabela==='microrregioes'?linhas.microrregioes:null,error:null}),
    insert(p){gravado.insert.push([tabela,p]);return Promise.resolve({error:null});},
    then(resolve){return Promise.resolve({data:tabela==='cidades'?linhas.cidades:[],error:null}).then(resolve);},
   };
   return q;
  },
  rpc:async(nome,args)=>{gravado.rpc.push([nome,args]);return {data:'11111111-1111-4111-8111-111111111111',error:rpcErro};},
 };
 const acoes=carregar('src/app/admin/regioes/actions.ts',{
  '@/lib/admin/auth':{exigirAdmin:async()=>({supabase})},
  'next/cache':{revalidatePath(){}},
  'next/navigation':{redirect(){}},
 });
 return {acoes,gravado};
}
function form(campos){
 const f=new FormData();
 for(const [k,v] of Object.entries(campos))f.set(k,v);
 return f;
}

test('região nova exige DDD de dois números e o leva ao banco',async()=>{
 const {acoes,gravado}=painel();
 const sem=await acoes.criarRegiao(null,form({nome:'Região Teste',sede:'Cidade Teste',uf:'PI'}));
 assert.match(sem.erro,/DDD da região/);
 assert.equal(gravado.rpc.length,0);
 const certo=await acoes.criarRegiao(null,form({nome:'Região Teste',sede:'Cidade Teste',uf:'PI',ddd:'89'}));
 assert.equal(certo.erro,undefined);
 assert.equal(gravado.rpc[0][0],'admin_criar_regiao');
 assert.equal(gravado.rpc[0][1].p_ddd,'89');
});

test('cidade com DDD próprio grava o DDD; DDD inválido não grava',async()=>{
 const {acoes,gravado}=painel({regiaoDdd:'89',cidadesDdd:['89']});
 const r=await acoes.adicionarCidade(null,form({regiao_id:'11111111-1111-4111-8111-111111111111',nome:'Barreiras',uf:'BA',ddd:'77'}));
 assert.equal(r.aviso,undefined);
 assert.deepEqual(gravado.insert[0],['cidades',{microrregiao_id:'11111111-1111-4111-8111-111111111111',nome:'Barreiras',uf:'BA',ddd:'77'}]);
 const ruim=await acoes.adicionarCidade(null,form({regiao_id:'11111111-1111-4111-8111-111111111111',nome:'Outra',uf:'BA',ddd:'10'}));
 assert.match(ruim.erro,/DDD inválido/);
 assert.equal(gravado.insert.length,1);
});

test('cidade sem DDD numa região que já tem dois DDDs avisa no painel e ainda cadastra',async()=>{
 const {acoes,gravado}=painel({regiaoDdd:'89',cidadesDdd:['89','77']});
 const r=await acoes.adicionarCidade(null,form({regiao_id:'11111111-1111-4111-8111-111111111111',nome:'Nova Cidade',uf:'PI'}));
 assert.match(r.aviso,/mais de um DDD/);
 assert.equal(r.erro,undefined);
 assert.equal(gravado.insert[0][1].ddd,null);
});

test('cidade sem DDD em região de um DDD só não avisa',async()=>{
 const {acoes}=painel({regiaoDdd:'89',cidadesDdd:['89','89']});
 const r=await acoes.adicionarCidade(null,form({regiao_id:'11111111-1111-4111-8111-111111111111',nome:'Nova Cidade',uf:'PI'}));
 assert.equal(r.aviso,undefined);
 assert.match(r.ok,/adicionada/);
});

// ---------------------------------------------------------------------------
// Conta: falha de leitura da loja não vira "sem loja"
// ---------------------------------------------------------------------------

test('erro ao ler a loja sobe como erro, não como "sem loja"',async()=>{
 const lojaId='11111111-1111-4111-8111-111111111111';
 const banco=(erro)=>({
  from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:null,error:erro})}),
  rpc:()=>({maybeSingle:async()=>({data:null,error:null})}),
 });
 const com=(erro)=>carregar('src/lib/dados/vitrine-completa.ts',{
  '@clerk/nextjs/server':{auth:async()=>({userId:'user_a'})},
  '@/lib/supabase/server':{createClient:async()=>banco(erro)},
  '@/lib/dados/loja-ativa':{lojaEscolhida:async()=>({id:lojaId,nome:'Loja Teste',dono:true})},
  '@/lib/dados/config':{lerConfig:async()=>null},
  '@/lib/dados/cards-extra':{completarCards:async(x)=>x},
  '@/lib/falhas':{registrarFalha:async()=>{}},
  'next/navigation':{unstable_rethrow(){}},
 });
 await assert.rejects(com({message:'falhou'}).minhaVitrineCompleta(),/Não foi possível carregar sua loja/);
 assert.equal(await com(null).minhaVitrineCompleta(),null);
});

test('conta que está para ser excluída não pede código',async()=>{
 const {a,chamadas}=acoesCodigo({naLixeira:true});
 const r=await a.solicitarCodigo('(89) 99999-0001','tok','user_a');
 assert.match(r.erro,/está para ser excluída/);
 assert.deepEqual(chamadas,[]);
});
