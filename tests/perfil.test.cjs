const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const id = 'user_perfil';
function form(valores = {}) { const f = new FormData(); for (const [k,v] of Object.entries({ nome: 'Pessoa de teste', cidade: 'Corrente', bairro: 'Centro', ...valores })) f.set(k,v); return f; }
function ambiente(op = {}) {
  const chamadas = [];
  const consulta = {
    update(v) { chamadas.push(['update',v]); return this; },
    eq(...v) { chamadas.push(['eq',...v]); return this; },
    is(...v) { chamadas.push(['is',...v]); return this; },
    select() { return this; },
    async maybeSingle() { if(op.rede) throw Error('offline'); return { data: op.semLinha ? null : {id: op.retornoId ?? id}, error: op.erro ?? null }; },
  };
  const db = { from(t) { chamadas.push(['from',t]); return consulta; } };
  const a = carregar('src/app/(conta)/minha-conta/dados/actions.ts', {
    '@clerk/nextjs/server': {auth:async()=>({userId: op.semLogin ? null : id}),currentUser:async()=>op.semUsuario ? null : ({id:op.clerkId ?? id})},
    'next/cache': {revalidatePath:p=>chamadas.push(['cache',p])},
    '@/lib/supabase/server': {createClient:async()=>db},
    '@/lib/supabase/admin': {supabaseAdmin:()=>db},
    '@/lib/dados/conta': {meuPerfilEVitrine:async()=>op.semConta ? null : ({perfil:{id:op.perfilId ?? id,microrregiao_id:'regiao',whatsapp_verificado_em:op.confirmado ? '2026-11-09' : null}})},
    '@/lib/dados/regiao': {listarCidades:async()=>{if(op.erroCidades) throw Error('offline');return op.semCidades ? [] : [{nome:'Corrente'}];}},
    '@/lib/dados/radar': {exigeCelularConfirmado:async()=>op.exigeCodigo ?? false},
    '@/lib/perfil': {sincronizarPerfil:async(u,foto)=>{if(op.erroSync) throw Error('offline');chamadas.push(['sync',u.id,foto]);}},
  }, { opcionais: ['@/lib/dados/radar'] });
  return {a,chamadas};
}
test('perfil: ações exigem sessão e a sincronização exige o mesmo usuário Clerk', async()=>{
  const {a,chamadas}=ambiente({semLogin:true});
  for(const r of [await a.salvarDados(null,form()),await a.salvarWhatsapp(null,form({whatsapp:'89999990001'})),await a.atualizarPerfilClerk()]) assert.match(r.erro,/Entre/);
  assert.deepEqual(chamadas,[]);
  for(const o of [{semUsuario:true},{clerkId:'outra_pessoa'}]) {
    const b=ambiente(o); assert.ok((await b.a.atualizarPerfilClerk()).erro); assert.ok((await b.a.salvarWhatsapp(null,form({whatsapp:'89999990001'}))).erro);
    assert.deepEqual(b.chamadas,[]);
  }
});
test('perfil: valida nome, bairro, cidade indisponível e tipo de entrada antes de gravar',async()=>{
  for(const valores of [{nome:'x'},{nome:'x'.repeat(121)},{bairro:'x'.repeat(81)},{cidade:'Outra região'},{nome:new Blob(['nome'])}]) {
    const {a,chamadas}=ambiente(); assert.ok((await a.salvarDados(null,form(valores))).erro); assert.equal(chamadas.some(c=>c[0]==='update'),false);
  }
  for(const o of [{semCidades:true},{erroCidades:true},{semConta:true},{perfilId:'outro'}]) {
    const {a,chamadas}=ambiente(o);assert.ok((await a.salvarDados(null,form())).erro);assert.equal(chamadas.some(c=>c[0]==='update'),false);
  }
});
test('perfil: salva apenas campos permitidos na identidade da sessão, normaliza espaços e limpa opcionais',async()=>{
  const {a,chamadas}=ambiente();
  assert.equal((await a.salvarDados(null,form({nome:'  Maria   Silva ',cidade:'',bairro:' ',id:'outro',avatar_url:'https://evil',e_admin:'true',whatsapp:'5511999998888'}))).ok,true);
  assert.deepEqual(chamadas.find(c=>c[0]==='update')[1],{nome:'Maria Silva',cidade:null,bairro:null});
  assert.ok(chamadas.some(c=>c[0]==='eq'&&c[1]==='id'&&c[2]===id));
});
test('perfil: salvar o nome não apaga uma cidade indisponível omitida pelo seletor', async () => {
  const { a, chamadas } = ambiente({ erroCidades: true });
  const dados = form();
  dados.delete('cidade');
  assert.equal((await a.salvarDados(null, dados)).ok, true);
  assert.deepEqual(chamadas.find(c => c[0] === 'update')[1], { nome: 'Pessoa de teste', bairro: 'Centro' });
});
test('Meus dados: usa a leitura do layout, separa o contato comercial e mantém foto e WhatsApp se a lista falhar', async () => {
  const { renderToStaticMarkup } = require('react-dom/server');
  const perfil = { nome: 'Pessoa de teste', cidade: 'Corrente', bairro: 'Centro', microrregiao_id: 'regiao',
    avatar_url: '/avatar.jpg', whatsapp: '5589999990001', whatsapp_verificado_em: '2026-11-09' };
  let loja = true;
  const { default: pagina } = carregar('src/app/(conta)/minha-conta/dados/page.tsx', {
    '@/lib/dados/conta': { meuPerfilEVitrine: async estrita => {
      assert.equal(estrita, true);
      return { perfil, vitrine: loja ? { tipo: 'loja' } : null };
    } },
    '@/lib/dados/regiao': { listarCidades: async regiao => {
      assert.equal(regiao, 'regiao');
      if (!loja) throw Error('offline');
      return [{ nome: 'Corrente', uf: 'PI' }];
    } },
    '@/app/(conta)/minha-conta/dados/actions': {},
    '@clerk/nextjs': { useUser: () => ({ user: { hasImage: false }, isLoaded: true }) },
    'next/navigation': { useRouter: () => ({}) },
  });
  const html = renderToStaticMarkup(await pagina());
  assert.match(html, /href="\/minha-conta\/dados\/foto"/);
  assert.match(html, /href="\/minha-conta\/loja"/);
  assert.match(html, /Salvar perfil/);
  assert.match(html, /value="Pessoa de teste"/);
  assert.match(html, /\(89\) 99999-0001/);
  assert.match(html, /Confirmado/);
  loja = false;
  const parcial = renderToStaticMarkup(await pagina());
  assert.doesNotMatch(parcial, /Salvar perfil|href="\/minha-conta\/loja"/);
  assert.match(parcial, /Tentar novamente/);
  assert.match(parcial, /src="\/avatar.jpg"/);
  assert.match(parcial, /href="\/confirmar-celular"/);
});
test('perfil: zero linhas, retorno de outra pessoa, erro de banco ou rede não confirmam sucesso',async()=>{
  for(const o of [{semLinha:true},{retornoId:'outro'},{erro:{message:'SQL privado'}},{rede:true}]) {
    const {a,chamadas}=ambiente(o);const r=await a.salvarDados(null,form()); assert.ok(r.erro); assert.equal(r.ok,undefined); assert.equal(r.erro.includes('SQL privado'),false);
    assert.equal(chamadas.some(c=>c[0]==='cache'),false);
  }
});
test('WhatsApp: nenhum formato pode salvar um contato sem o código',async()=>{
  for(const entrada of ['(89) 99999-0001','+55 (55) 99999-0001','55999990001']) {
    const {a,chamadas}=ambiente();const r=await a.salvarWhatsapp(null,form({whatsapp:entrada,id:'outro',whatsapp_verificado_em:'2026-11-09'}));
    assert.match(r.erro,/confirme o código/);assert.equal(chamadas.some(c=>c[0]==='update'),false);
  }
});
test('WhatsApp: recusa inválidos, telefone fixo, texto e número estrangeiro',async()=>{
  for(const whatsapp of ['', '123','(89) 3333-4444','+1 212 555 1234','telefone 89999990001','9'.repeat(31),new Blob(['89999990001'])]) {
    const {a,chamadas}=ambiente();const r=await a.salvarWhatsapp(null,form({whatsapp})); assert.ok(r.campos.whatsapp); assert.deepEqual(chamadas,[]);
  }
});
test('WhatsApp: confirmação, política regional, conta alheia e falhas de sincronização bloqueiam a troca direta',async()=>{
  for(const o of [{confirmado:true},{exigeCodigo:true},{perfilId:'outro'},{semConta:true},{erroSync:true}]) {
    const {a,chamadas}=ambiente(o);assert.ok((await a.salvarWhatsapp(null,form({whatsapp:'89999990001'}))).erro);
    assert.equal(chamadas.some(c=>c[0]==='update'),false);
  }
});
test('WhatsApp: confirmação concorrente ou ausência do perfil não gera falso sucesso',async()=>{
  for(const o of [{semLinha:true},{retornoId:'outro'},{rede:true},{erro:{message:'privado'}}]) assert.ok((await ambiente(o).a.salvarWhatsapp(null,form({whatsapp:'89999990001'}))).erro);
});
test('perfil: sincronização falha com mensagem recuperável e usa só dados do Clerk',async()=>{
  for (const opcao of [undefined, false, true, {id:'outro',avatar_url:'https://evil'}]) {
    const {a,chamadas}=ambiente();
    assert.equal((await a.atualizarPerfilClerk(opcao)).ok,true);
    assert.deepEqual(chamadas[0],['sync',id,opcao === true]);
  }
  assert.ok((await ambiente({erroSync:true}).a.atualizarPerfilClerk()).erro);
});
test('dados de acesso: concluir sem trocar a foto não substitui o avatar administrativo', async () => {
  const refs = [], chamadas = [];
  let indice, user, tarefa;
  const { ConcluirDadosClerk } = carregar('src/components/conta/concluir-dados-clerk.tsx', {
    react: {
      useRef: v => refs[indice++] ??= { current: v },
      useEffect: fn => fn(), useState: v => [v, () => {}],
      useTransition: () => [false, fn => { tarefa = fn(); }],
    },
    '@clerk/nextjs': { useUser: () => ({ user }) },
    '@/app/(conta)/minha-conta/dados/actions': { atualizarPerfilClerk: async foto => {
      chamadas.push(foto);
      return { ok: true };
    } },
    '@/components/ui/botao': { Botao: 'button' },
    'next/navigation': { useRouter: () => ({ push() {} }) },
  });
  function render(foto) {
    indice = 0;
    user = { id, hasImage: !!foto, imageUrl: foto ?? 'padrao' };
    return ConcluirDadosClerk({}).props.children.find(x => x?.type === 'button').props;
  }
  for (const [antes, depois] of [['foto1','foto1'], ['foto1','foto2'], ['foto1', null], [null,'foto1'], [null,null]]) {
    refs.length = 0;
    render(antes);
    render(depois).onClick();
    await tarefa;
    assert.equal(chamadas.pop(), antes !== depois);
  }
});
function syncAmbiente(op={}) {
  const updates=[];
  const existente={id,whatsapp:'5589999990001',whatsapp_verificado_em:'2026-01-01',avatar_url:'https://img/antiga',...op.existente};
  const user={id,firstName:'Nome do login',lastName:null,imageUrl:'https://img/nova',hasImage:true,primaryPhoneNumberId:'phone1',phoneNumbers:[{id:'phone1',phoneNumber:'+5589999990001',verification:{status:'verified'}}],...op.user};
  const db={from(){let alterou=false;const q={select(){return q;},eq(){return q;},update(v){alterou=true;updates.push(v);return q;},async maybeSingle(){return {data:alterou ? (op.semLinha?null:{id}):existente,error:op.erro?{message:'falhou'}:null};}};return q;}};
  const a=carregar('src/lib/perfil.ts',{'@clerk/nextjs/server':{},'@/lib/supabase/admin':{supabaseAdmin:()=>db}});
  return {run:(atualizarFoto=false)=>a.sincronizarPerfil(user,atualizarFoto),updates};
}
test('foto: sincroniza mudança sem exigir troca do telefone e preserva nome e confirmação',async()=>{
  const a=syncAmbiente();await a.run();assert.deepEqual(a.updates,[{avatar_url:'https://img/nova'}]);
});
test('foto: remoção apaga avatar salvo mesmo que Clerk forneça imagem padrão',async()=>{
  const a=syncAmbiente({user:{hasImage:false}});await a.run();assert.deepEqual(a.updates,[{avatar_url:null}]);
});
test('sincronização: não regrava quando não há mudanças e propaga falha do banco',async()=>{
  const a=syncAmbiente({user:{imageUrl:'https://img/antiga'}});await a.run();assert.equal(a.updates.length,0);
  await syncAmbiente({semLinha:true}).run();await assert.rejects(syncAmbiente({semLinha:true}).run(true));await assert.rejects(syncAmbiente({erro:true}).run());
});
test('sincronização: número principal não confirmado não usa um secundário antigo',async()=>{
  const a=syncAmbiente({user:{primaryPhoneNumberId:'phone2',phoneNumbers:[{id:'phone1',phoneNumber:'+5589999990001',verification:{status:'verified'}},{id:'phone2',phoneNumber:'+5589999990002',verification:{status:'unverified'}}]}});
  await a.run();assert.deepEqual(a.updates,[{whatsapp:null,whatsapp_verificado_em:null},{avatar_url:'https://img/nova'}]);
});
test('sincronização: mantém WhatsApp digitado sem código e atualiza foto',async()=>{
  const a=syncAmbiente({existente:{whatsapp_verificado_em:null},user:{phoneNumbers:[],primaryPhoneNumberId:null}});await a.run();assert.deepEqual(a.updates,[{avatar_url:'https://img/nova'}]);
});
test('sincronização: novo principal confirmado troca telefone e confirmação',async()=>{
  const a=syncAmbiente({user:{phoneNumbers:[{id:'phone1',phoneNumber:'+5589999990002',verification:{status:'verified'}}]}});await a.run();assert.equal(a.updates[0].whatsapp,'5589999990002');assert.ok(Date.parse(a.updates[0].whatsapp_verificado_em));
});
test('Clerk: perfil criado sem telefone somente em conflito de titularidade identificado', async () => {
  const whatsapp = '5589999990001';
  const usuario = { id, firstName: 'Teste', lastName: null, imageUrl: '', primaryPhoneNumberId: 'p',
    phoneNumbers: [{ id: 'p', phoneNumber: '+' + whatsapp, verification: { status: 'verified' } }] };
  for (const erro of [{ code: '23505', details: 'campo:whatsapp' }, { code: '23505', message: 'Outra restrição' }]) {
    const insercoes = [];
    const q = {
      select() { return q; },
      eq() { return q; },
      async maybeSingle() { return { data: null, error: null }; },
      async single() { return { data: { id: 'regiao' }, error: null }; },
      async insert(perfil) {
        insercoes.push(perfil);
        return { error: insercoes.length === 1 ? erro : null };
      },
    };
    const { sincronizarPerfil } = carregar('src/lib/perfil.ts', {
      '@clerk/nextjs/server': {}, '@/lib/supabase/admin': { supabaseAdmin: () => ({ from: () => q }) },
    });
    if (erro.details) {
      assert.deepEqual(await sincronizarPerfil(usuario), { whatsappVinculado: true });
      assert.equal(insercoes[0].whatsapp, whatsapp);
      assert.equal(insercoes[1].whatsapp, null);
      assert.equal(insercoes[1].whatsapp_verificado_em, null);
    } else {
      await assert.rejects(sincronizarPerfil(usuario), /criar o perfil/);
      assert.equal(insercoes.length, 1);
    }
  }
});

test('foto administrativa prevalece sobre sincronização passiva e titular pode atualizá-la explicitamente',async()=>{
 const a=syncAmbiente({existente:{avatar_personalizado:true}});await a.run();assert.deepEqual(a.updates,[]);
 await a.run(true);assert.deepEqual(a.updates,[{avatar_url:'https://img/nova',avatar_personalizado:false}]);
});

test('primeiro acesso simultâneo relê o perfil criado após 409 mesmo com GETs repetidos na renderização', async () => {
  const { createClient } = require('@supabase/supabase-js');
  const usuario = { id, firstName: 'Teste', lastName: null, imageUrl: 'foto', phoneNumbers: [], primaryPhoneNumberId: null };
  for (const visivel of [true, false]) {
    let linha;
    const respostas = new Map(), eventos = [];
    const db = createClient('https://banco.invalid', 'ficticio', {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { retry: false },
      global: { fetch: async (url, op) => {
        if (new URL(url).pathname.endsWith('/microrregioes')) return Response.json({ id: 'regiao' });
        if (op.method === 'POST') {
          if (!linha) {
            linha = JSON.parse(op.body);
            eventos.push(201);
            return new Response(null, { status: 201 });
          }
          eventos.push(409);
          return Response.json({ code: '23505', message: 'duplicate key value violates unique constraint "perfis_pkey"' }, { status: 409 });
        }
        // Na mesma renderização, GETs iguais sem sinal próprio compartilham a resposta inicial.
        if (op.signal || !respostas.has(url)) {
          respostas.set(url, linha && visivel ? [linha] : []);
          eventos.push('GET');
        }
        return Response.json(respostas.get(url));
      } },
    });
    const { sincronizarPerfil } = carregar('src/lib/perfil.ts', {
      '@clerk/nextjs/server': {}, '@/lib/supabase/admin': { supabaseAdmin: () => db },
    });
    const criacoes = Promise.all([sincronizarPerfil(usuario), sincronizarPerfil(usuario)]);
    if (visivel) await criacoes;
    else await assert.rejects(criacoes, /confirmar a criação do perfil/);
    assert.deepEqual(eventos, ['GET', 201, 409, 'GET']);
  }
});

test('layout e página compartilham a verificação do perfil só na mesma renderização', async () => {
  let escopo = new Map(), consultas = 0, userId = id;
  const { garantirPerfil } = carregar('src/lib/perfil.ts', {
    react: { cache: fn => () => {
      if (!escopo.has(fn)) escopo.set(fn, fn());
      return escopo.get(fn);
    } },
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({
      from() { consultas++; return this; }, select() { return this; }, eq() { return this; },
      async maybeSingle() { return { data: { id: userId }, error: null }; },
    }) },
  });
  assert.deepEqual(await Promise.all([garantirPerfil(), garantirPerfil()]), [id, id]);
  assert.equal(consultas, 1);
  escopo = new Map();
  userId = 'user_outro';
  assert.equal(await garantirPerfil(), userId);
  assert.equal(consultas, 2);
});
