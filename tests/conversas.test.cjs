const test=require('node:test');
const assert=require('node:assert/strict');
const {carregar}=require('./carregar.cjs');
const {validarMensagem,MOTIVOS_DENUNCIA}=carregar('src/components/conversas/validacao.ts');
const id='79000000-0000-4000-a000-000000000001';

test('mensagem precisa de 1 a 1000 letras depois de tirar os espaços das pontas',()=>{
 assert.equal(validarMensagem('oi'),null);
 assert.equal(validarMensagem('  '+'a'.repeat(1000)+'  '),null);
 for(const t of ['','   ','a'.repeat(1001),null,undefined,10,{}]) assert.equal(validarMensagem(t).campo,'texto');
});
test('motivos de denúncia são os da fila da equipe',()=>{
 assert.deepEqual([...MOTIVOS_DENUNCIA.map(m=>m.valor)],['golpe','proibido','falso','ofensivo','duplicado','outro']);
});

function ambiente(resposta,{login=true}={}){
 const chamadas=[];
 const a=carregar('src/app/(conta)/conversas/actions.ts',{ '@supabase/supabase-js': {}, 'next/navigation': {},
  '@clerk/nextjs/server':{auth:async()=>({userId:login?'user_cli':null})},
  'next/cache':{revalidatePath:p=>chamadas.push(['cache',p])},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(...args)=>{chamadas.push(args);return resposta;}})},
 });
 return {a,chamadas};
}

test('sem login nenhuma ação chama o banco',async()=>{
 const {a,chamadas}=ambiente({data:null,error:null},{login:false});
 for(const r of [await a.abrirConversaAnuncio(id),await a.enviarMensagem(id,'oi'),await a.mensagensDepois(id,null),await a.marcarLida(id,id),
  await a.mostrarMeuWhatsapp(id),await a.bloquear(id,true),await a.denunciar(id,'golpe',null)]) assert.equal(r.ok,false);
 assert.equal(chamadas.length,0);
});
test('id inválido, texto vazio, motivo fora da lista e data ruim recusam sem chamar o banco',async()=>{
 const {a,chamadas}=ambiente({data:null,error:null});
 for(const r of [await a.abrirConversaAnuncio('x'),await a.enviarMensagem('x','oi'),await a.marcarLida('x',id),await a.marcarLida(id,null),await a.bloquear('x',true),
  await a.mostrarMeuWhatsapp('x'),await a.denunciar('x','golpe',null),await a.mensagensDepois('x',null),await a.mensagensDepois(id,'ontem')]) assert.equal(r.ok,false);
 const vazio=await a.enviarMensagem(id,'   ');assert.equal(vazio.ok,false);assert.equal(vazio.erro.campo,'texto');
 assert.equal((await a.enviarMensagem(id,'a'.repeat(1001))).erro.campo,'texto');
 assert.equal((await a.denunciar(id,'spam',null)).ok,false);
 assert.equal((await a.denunciar(id,'golpe','a'.repeat(1001))).erro.campo,'detalhes');
 assert.equal(chamadas.length,0);
});
test('leitura confirma apenas a mensagem exibida e não revalida a página toda',async()=>{
 const {a,chamadas}=ambiente({data:null,error:null});
 const mensagemId='79000000-0000-4000-a000-000000000002';
 assert.equal((await a.marcarLida(id,mensagemId)).ok,true);
 assert.deepEqual(chamadas,[['marcar_conversa_lida_ate',{p_conversa:id,p_mensagem:mensagemId}]]);
});
test('enviar manda o texto sem espaços nas pontas e devolve o id',async()=>{
 const novo='79000000-0000-4000-a000-000000000009';
 const {a,chamadas}=ambiente({data:novo,error:null});
 const r=await a.enviarMensagem(id,'  tem azul?  ');
 assert.deepEqual(r,{ok:true,dados:{id:novo}});
 assert.deepEqual(chamadas[0],['enviar_mensagem',{p_conversa:id,p_texto:'tem azul?'}]);
});
test('abrir conversa só confirma um id válido vindo do banco',async()=>{
 assert.deepEqual(await ambiente({data:id,error:null}).a.abrirConversaAnuncio(id),{ok:true,dados:{id}});
 assert.equal((await ambiente({data:'lixo',error:null}).a.abrirConversaAnuncio(id)).ok,false);
 const {a,chamadas}=ambiente({data:id,error:null});await a.abrirConversaAnuncio(id);
 assert.deepEqual(chamadas[0],['abrir_conversa_anuncio',{p_anuncio:id}]);
});
test('erro do banco vira mensagem para a pessoa, inclusive P0002',async()=>{
 const r=await ambiente({data:null,error:{code:'P0002',message:'Este anúncio não está mais no ar.'}}).a.abrirConversaAnuncio(id);
 assert.deepEqual(r,{ok:false,erro:{mensagem:'Este anúncio não está mais no ar.',codigo:'P0002'}});
 const p=await ambiente({data:null,error:{code:'P0001',message:'Muitas mensagens seguidas. Espere um pouco.'}}).a.enviarMensagem(id,'oi');
 assert.equal(p.erro.mensagem,'Muitas mensagens seguidas. Espere um pouco.');
});
test('bloquear, denunciar e mostrar WhatsApp chamam a função certa e atualizam a conversa',async()=>{
 const {a,chamadas}=ambiente({data:id,error:null});
 assert.equal((await a.bloquear(id,false)).ok,true);
 assert.equal((await a.denunciar(id,'golpe','  pediu pix  ')).ok,true);
 assert.equal((await a.mostrarMeuWhatsapp(id)).ok,true);
 const rpcs=chamadas.filter(c=>c[0]!=='cache');
 assert.deepEqual(rpcs,[['bloquear_conversa',{p_conversa:id,p_bloquear:false}],
  ['denunciar_conversa',{p_conversa:id,p_motivo:'golpe',p_detalhes:'pediu pix'}],['mostrar_meu_whatsapp',{p_conversa:id}]]);
 assert.ok(chamadas.some(c=>c[0]==='cache'&&c[1]===`/conversas/${id}`));
});
test('só um valor booleano explícito pode alterar o bloqueio',async()=>{
 const {a,chamadas}=ambiente({data:null,error:null});
 for(const valor of [undefined,null,'true','false',1,0,{}]) assert.equal((await a.bloquear(id,valor)).ok,false);
 assert.deepEqual(chamadas,[]);
 assert.equal((await a.bloquear(id,true)).ok,true);
 assert.deepEqual(chamadas[0],['bloquear_conversa',{p_conversa:id,p_bloquear:true}]);
});
const mensagem={id,lado:'loja',tipo:'texto',texto:'oi',alerta_golpe:false,criado_em:'2026-11-13T10:00:00Z'};
test('mensagens novas: lista do banco ou vazio',async()=>{
 const linhas=[mensagem];
 const {a,chamadas}=ambiente({data:linhas,error:null});
 assert.deepEqual(await a.mensagensDepois(id,'2026-11-13T09:00:00.000Z'),{ok:true,dados:linhas});
 assert.deepEqual(chamadas[0],['conversa_mensagens_de',{p_conversa:id,p_depois:'2026-11-13T09:00:00.000Z'}]);
 assert.deepEqual(await ambiente({data:[],error:null}).a.mensagensDepois(id,null),{ok:true,dados:[]});
});
test('abertura e atualização da conversa não confundem retorno inválido com lista vazia',async()=>{
 const resposta={data:null,error:null};
 const {a}=ambiente(resposta);
 const leituras=carregar('src/lib/dados/conversas.ts',{ '@supabase/supabase-js': {}, 'next/navigation': {},
  '@clerk/nextjs/server':{auth:async()=>({userId:'user_cli'})},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async()=>resposta})},
 });
 for(const data of [null,{},[null],[{}],[mensagem,{...mensagem,id:'x'}],[{...mensagem,criado_em:'ontem'}],
   [{...mensagem,texto:{}}],[{...mensagem,lado:'x'}],[{...mensagem,tipo:'x'}]]){
  resposta.data=data;
  assert.equal((await a.mensagensDepois(id,null)).ok,false);
  await assert.rejects(leituras.mensagensDaConversa(id));
 }
 resposta.data=[mensagem];
 assert.deepEqual(await leituras.mensagensDaConversa(id),[mensagem]);
});

test('conversa aberta: lista do servidor substitui os cartões e mantém só as mensagens mais novas que ela',()=>{
 const {juntar,reconciliar}=carregar('src/components/conversas/juntar.ts');
 const m=(id,t,extra={})=>({id,criado_em:`2026-11-13T10:00:0${t}Z`,texto:'x',...extra});
 const tela=[m('a',1,{texto:'proposta velha'}),m('b',2),m('c',3)];
 const servidor=[m('a',1,{texto:null,proposta_retirada:true}),m('b',2)];
 const r=reconciliar(servidor,tela);
 assert.deepEqual(r.map(x=>x.id),['a','b','c']);
 assert.equal(r[0].texto,null);
 assert.equal(r[0].proposta_retirada,true);
 assert.deepEqual(reconciliar([],tela).map(x=>x.id),['a','b','c']);
 assert.deepEqual(juntar(tela,[m('c',3),m('d',4)]).map(x=>x.id),['a','b','c','d']);
});

const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
const link = {default: ({prefetch, ...props}) => React.createElement('a', props)};

test('Conversar preserva o anúncio e os filtros ao confirmar o celular ou renovar a sessão, sem desviar bloqueios',async()=>{
 const caminho='/anuncio/bicicleta?voltar=%2Fbusca%3Fq%3Dbike%26pagina%3D2';
 const entrarHref='/entrar?redirect_url='+encodeURIComponent(caminho);
 const resposta={data:null,error:null};
 const {a}=ambiente(resposta);
 const destinos=[],avisos=[];
 const {BotaoConversar}=carregar('src/components/conversas/botao-conversar.tsx',{
  react:{...React,useTransition:()=>[false,f=>f()],useState:v=>[v,()=>{}],useRef:v=>({current:v}),useEffect:()=>{}},
  'next/navigation':{useRouter:()=>({push:url=>destinos.push(url)})},
  '@/app/(conta)/conversas/actions':a,
 });
 const clicar=()=>BotaoConversar({anuncioId:id,logado:true,entrarHref,caminhoComVolta:caminho,onErro:m=>avisos.push(m)}).props.onClick();
 resposta.error={code:'42501',message:'Confirme seu celular para conversar.'};
 await clicar();
 // Depois de confirmar o celular, a conversa continua sozinha (ação "conversar" na volta).
 assert.deepEqual(destinos,['/confirmar-celular?destino='+encodeURIComponent(caminho+'&acao=conversar')]);
 resposta.error={code:'42501',message:'Não é possível conversar com esta loja.'};
 await clicar();
 assert.deepEqual(avisos,[resposta.error.message]);
 assert.equal(destinos.length,1);
 resposta.error={code:'28000'};
 await clicar();
 assert.equal(destinos[1],entrarHref);
 resposta.error=null;
 resposta.data=id;
 await clicar();
 assert.equal(destinos[2],'/conversas/'+id);
});

test('Ver anúncio permite voltar à conversa original e o cartão da moderação mantém o link público',()=>{
 const {CartaoMensagem}=carregar('src/components/conversas/cartao-mensagem.tsx',{'next/link':link});
 const m={...mensagem,tipo:'anuncio',anuncio_link:'/anuncio/bicicleta',anuncio_titulo:'Bicicleta'};
 const tela=(meuLado,conversaId)=>renderToStaticMarkup(React.createElement(CartaoMensagem,{m,meuLado,conversaId}));
 for(const papel of ['cliente','loja']) assert.ok(tela(papel,id).includes('href="/anuncio/bicicleta?voltar=%2Fconversas%2F'+id+'"'));
 assert.ok(tela(null,id).includes('href="/anuncio/bicicleta"'));
 m.anuncio_link='/anuncio/'+id;
 assert.match(tela('cliente',id),/Ver anúncio/);
 for(m.anuncio_link of [null,'https://fora.example','/anuncio/../admin']) assert.doesNotMatch(tela('cliente',id),/Ver anúncio/);
});

test('lista de conversas oferece saída e distingue conversas não lidas de mensagens novas', async () => {
 const conversas=[];
 const pagina=carregar('src/app/(conta)/conversas/page.tsx',{
  '@clerk/nextjs/server': {auth:async()=>({userId:'cliente'})}, 'next/link':link,
  'next/navigation': {useRouter:()=>({refresh(){}})},
  '@/lib/dados/conversas': {conversasLigadas:async()=>true,minhasConversas:async()=>conversas},
 }).default;
 const vazio=renderToStaticMarkup(await pagina());
 assert.match(vazio,/Nenhuma conversa ainda/);
 assert.match(vazio,/href="\/busca"/);
 conversas.push({id,papel:'cliente',outro_nome:'Loja',nao_lidas:3,ultima_em:'2026-12-16T12:00:00Z',ultima_texto:'Temos o produto.'});
 const lista=renderToStaticMarkup(await pagina());
 assert.match(lista,/1 não lida/);
 assert.match(lista,/3 novas/);
 assert.match(lista,/Temos o produto/);
 assert.ok(lista.includes('href="/conversas/'+id+'"'));
});

test('conversa bloqueada preserva a proteção e omite envio e WhatsApp', async () => {
 const detalhe={id,papel:'loja',outro_nome:'Ana',whatsapp_liberado:false,whatsapp_cliente:'5511999990000',fui_bloqueado:false,eu_bloqueei:false};
 const pagina=carregar('src/app/(conta)/conversas/[id]/page.tsx',{
  '@clerk/nextjs/server':{auth:async()=>({userId:'lojista'})},'next/link':link,
  'next/navigation':{useRouter:()=>({})},
  '@/lib/dados/conversas': {conversasLigadas:async()=>true,detalheConversa:async()=>detalhe,mensagensDaConversa:async()=>[]},
  '@/lib/dados/radar':{}, '@/app/(conta)/conversas/actions':{}, '@/components/conversas/icone-conversas':{},
  '@/components/ui/confirmar':{useConfirmar:()=>()=>false,JanelaConfirmar:()=>null},
  '@/components/conversas/menu-seguranca':{MenuSeguranca:()=>null}, '@/components/conversas/faixa-ja-comprei':{},
 }).default;
 const tela=async()=>renderToStaticMarkup(await pagina({params:Promise.resolve({id})}));
 const privada=await tela();
 assert.doesNotMatch(privada,/wa\.me|5511999990000/);
 assert.match(privada,/Sua mensagem/);
 detalhe.whatsapp_liberado=true;
 assert.match(await tela(),/Chamar no WhatsApp/);
 detalhe.fui_bloqueado=true;
 const bloqueada=await tela();
 assert.match(bloqueada,/Conversa bloqueada/);
 assert.doesNotMatch(bloqueada,/cliente bloqueou/);
 assert.match(bloqueada,/Nunca pague adiantado/);
 assert.doesNotMatch(bloqueada,/wa\.me|5511999990000|<textarea|Enviar/);
});

test('proposta retirada oculta preço e texto antigos e só o cliente tem link do pedido',()=>{
 const {CartaoMensagem}=carregar('src/components/conversas/cartao-mensagem.tsx',{'next/link':link});
 const m={id,tipo:'proposta',lado:'loja',pedido_id:id,criado_em:'2026-12-16T12:00:00Z',proposta_preco_centavos:36000,texto:'Oferta antiga',proposta_retirada:true};
 const tela=meuLado=>renderToStaticMarkup(React.createElement(CartaoMensagem,{m,meuLado}));
 const cliente=tela('cliente');
 assert.match(cliente,/não está mais disponível/);
 assert.match(cliente,/Ver meu pedido/);
 assert.doesNotMatch(cliente,/Oferta antiga|360/);
 assert.doesNotMatch(tela('loja'),/Ver meu pedido/);
});

function paginaDaConversa(detalhe){
 return carregar('src/app/(conta)/conversas/[id]/page.tsx',{
  '@clerk/nextjs/server':{auth:async()=>({userId:'user_x'})},'next/link':link,
  'next/navigation':{useRouter:()=>({}),notFound:()=>{throw new Error('nao encontrada')},redirect:()=>{throw new Error('redirect')}},
  '@/lib/dados/conversas': {conversasLigadas:async()=>true,detalheConversa:async()=>detalhe,mensagensDaConversa:async()=>[],jaCompreiPendente:async()=>null},
  '@/lib/dados/radar':{}, '@/app/(conta)/conversas/actions':{}, '@/components/conversas/icone-conversas':{},
  '@/components/ui/confirmar':{useConfirmar:()=>()=>false,JanelaConfirmar:()=>null},
  '@/components/conversas/menu-seguranca':{MenuSeguranca:()=>null}, '@/components/conversas/faixa-ja-comprei':{},
 }).default;
}

test('lado que saiu: a conversa diz que acabou e não mostra envio nem WhatsApp', async () => {
 const detalhe={id,papel:'cliente',outro_nome:'Loja excluída',loja_slug:null,whatsapp_liberado:false,whatsapp_cliente:null,fui_bloqueado:false,eu_bloqueei:false,aviso:'saiu'};
 const html=renderToStaticMarkup(await paginaDaConversa(detalhe)({params:Promise.resolve({id})}));
 assert.match(html,/Loja excluída/);
 assert.match(html,/Esta conversa acabou: a outra parte saiu\./);
 assert.doesNotMatch(html,/<textarea|Enviar|wa\.me/);
 detalhe.papel='loja';detalhe.outro_nome='Usuário excluído';
 const pelaLoja=renderToStaticMarkup(await paginaDaConversa(detalhe)({params:Promise.resolve({id})}));
 assert.match(pelaLoja,/Usuário excluído/);
 assert.match(pelaLoja,/Esta conversa acabou: a outra parte saiu\./);
 assert.doesNotMatch(pelaLoja,/<textarea|Enviar|wa\.me/);
});

test('loja sem plano do Radar em dia lê a conversa, vê o aviso de plano e não vê o número', async () => {
 const detalhe={id,papel:'loja',outro_nome:'Ana',loja_slug:'loja-ana',whatsapp_liberado:true,whatsapp_cliente:null,fui_bloqueado:false,eu_bloqueei:false,aviso:'plano'};
 const html=renderToStaticMarkup(await paginaDaConversa(detalhe)({params:Promise.resolve({id})}));
 assert.match(html,/Seu plano do Radar não está em dia/);
 assert.match(html,/Sua mensagem|Ana/);
 assert.doesNotMatch(html,/<textarea|Enviar|wa\.me|Chamar no WhatsApp|O WhatsApp aparece/);
});

test('detalhe da conversa junta o aviso do banco aos dados da conversa', async () => {
 const chamadas=[];
 const dados=carregar('src/lib/dados/conversas.ts',{ '@supabase/supabase-js': {}, 'next/navigation': {},
  '@clerk/nextjs/server':{auth:async()=>({userId:'user_x'})},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async(nome)=>{
   chamadas.push(nome);
   if(nome==='conversa_detalhe') return {data:[{id,papel:'loja',outro_nome:'Usuário excluído',loja_slug:null,whatsapp_cliente:null,whatsapp_liberado:true,eu_bloqueei:false,fui_bloqueado:false}],error:null};
   if(nome==='conversa_aviso') return {data:'plano',error:null};
   return {data:null,error:null};
  }})},
 });
 const d=await dados.detalheConversa(id);
 assert.equal(d.outro_nome,'Usuário excluído');
 assert.equal(d.aviso,'plano');
 assert.deepEqual(chamadas,['conversa_detalhe','conversa_aviso']);
});

test('admin vê Usuário excluído no lugar de quem saiu e a recusa de leitura diz o prazo certo', async () => {
 const mensagem={id,tipo:'texto',lado:'cliente',texto:'Oi',criado_em:'2026-12-16T18:00:00Z',autor_nome:null};
 const pagina=carregar('src/app/admin/conversas/[id]/page.tsx',{
  '@/lib/admin/equipe':{exigirTela:async()=>{}},
  '@/lib/dados/conversas':{lerConversaAdmin:async()=>({ok:true,mensagens:[mensagem]})},
 }).default;
 const html=renderToStaticMarkup(await pagina({params:Promise.resolve({id})}));
 assert.match(html,/Usuário excluído \(cliente\)/);
 assert.doesNotMatch(html,/Conta apagada/);
 const recusa=carregar('src/lib/dados/conversas.ts',{ '@supabase/supabase-js': {}, 'next/navigation': {},
  '@clerk/nextjs/server':{auth:async()=>({userId:'moderador'})},
  '@/lib/supabase/server':{createClient:async()=>({rpc:async()=>({data:null,error:{code:'42501'}})})},
 });
 const r=await recusa.lerConversaAdmin(id);
 assert.equal(r.ok,false);
 assert.equal(r.erro,'Só dá para ler conversa com denúncia aberta ou decidida dentro do prazo.');
});
