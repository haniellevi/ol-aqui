const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const loja = '40000000-0000-4000-a000-000000000001';
const regiao = '40000000-0000-4000-a000-000000000002';
function form(dados) { const f = new FormData(); for (const [k,v] of Object.entries(dados)) f.set(k,v); return f; }
const base = { id: 'user_teste', versao: '2026-11-10T10:00:00Z', motivo: 'Correção solicitada', nome: 'Maria Silva', tipo_pessoa: 'pf', microrregiao_id: regiao, cidade: 'Corrente' };
const dadosLoja = { ...base, id: loja, dono_id: 'user_teste', nome: 'Loja Teste', slug: 'loja-teste', tipo: 'loja', banner_tipo: 'modelo', banner_modelo: 'liso', banner_cor: '#4B1248' };
function ambiente(arquivo, op = {}) {
  const chamadas=[];
  const db={async rpc(nome,args) { if(nome==='conta_da_equipe') return op.erroEquipe ? { data: null, error: { message: 'falha' } } : { data: op.equipe===true, error: null }; chamadas.push({nome,args}); return { data: loja, error: op.erro ?? null }; }};
  const provider={users:{async getUser() { chamadas.push({nome:'getUser'}); return { emailAddresses: op.emails ?? [] }; },async updateUser(id,args) { chamadas.push({nome:'updateUser',id,args}); if(op.clerkFalha) throw Error('segredo do provider'); }},emailAddresses:{async createEmailAddress(args){chamadas.push({nome:'createEmailAddress',args});},async updateEmailAddress(id,args){chamadas.push({nome:'updateEmailAddress',id,args});}}};
  const modulo=carregar(arquivo,{ '@supabase/supabase-js': {},
    '@/lib/admin/auth':{async exigirAdmin(){if(op.semPermissao) throw Error('NEXT_NOT_FOUND');return {supabase:db,userId:'user_admin'};},async eSuperAdmin(){return op.superAdmin===true;}},
    'next/cache':{revalidatePath(path){chamadas.push({nome:'revalidate',path});}},
    'next/navigation':{unstable_rethrow(e){if(e.message?.startsWith('NEXT_')) throw e;},redirect(path){throw Error('NEXT_REDIRECT:'+path);}},
    '@clerk/nextjs/server':{async clerkClient(){chamadas.push({nome:'clerkClient'});return provider;}},
  }, { opcionais: ['@supabase/supabase-js', '@clerk/nextjs/server', 'next/cache'] });return {modulo,chamadas};
}
const usuarios='src/app/admin/usuarios/actions.ts', lojas='src/app/admin/lojas/gestao-actions.ts';
test('gestão: todas as ações recusam falta de autorização antes de acessar dados ou credenciais', async()=>{
  for(const [arquivo,acoes] of [[usuarios,['salvarUsuario','alterarAcesso','bloquearUsuario']],[lojas,['salvarLojaAdmin']]]){
    const a=ambiente(arquivo,{semPermissao:true});
    for(const nome of acoes) await assert.rejects(a.modulo[nome](null,form(base)),/NEXT_NOT_FOUND/);
    assert.deepEqual(a.chamadas,[]);
  }
});
test('usuários: normaliza o telefone e envia só os campos permitidos com versão e motivo',async()=>{
  const a=ambiente(usuarios);const r=await a.modulo.salvarUsuario(null,form({...base,whatsapp:'(89) 99999-1111',e_admin:'true',whatsapp_verificado_em:'hoje'}));
  assert.ok(r.ok);const p=a.chamadas[0].args;assert.equal(p.p_dados.whatsapp,'5589999991111');assert.equal(p.p_versao,base.versao);
  assert.equal(p.p_dados.e_admin,undefined);assert.equal(p.p_dados.whatsapp_verificado_em,undefined);
});
test('usuários: entrada inválida não grava; conflito não é anunciado como sucesso',async()=>{
  for(const v of [{id:'outro'},{microrregiao_id:'invalida'},{nome:'X'},{whatsapp:'texto 89999991111'},{motivo:'x'}]){
    const a=ambiente(usuarios);assert.ok((await a.modulo.salvarUsuario(null,form({...base,...v}))).erro);assert.deepEqual(a.chamadas,[]);
  }
  const a=ambiente(usuarios,{erro:{code:'P0001',message:'O cadastro mudou. Recarregue.'}});
  assert.match((await a.modulo.salvarUsuario(null,form(base))).erro,/Recarregue/);assert.equal(a.chamadas.length,1);
});
test('acesso: senha exige a conferência de identidade do titular antes de qualquer registro ou troca',async()=>{
  const senha='Senha123456';
  const a=ambiente(usuarios);assert.ok((await a.modulo.alterarAcesso(null,form({...base,operacao:'senha',senha,repetir_senha:senha}))).erro);assert.deepEqual(a.chamadas,[]);
});
test('acesso: alvo da equipe só pelo administrador principal; a própria conta segue como antes',async()=>{
  const entrada={...base,operacao:'senha',senha:'Senha123456',repetir_senha:'Senha123456',confirmar:'on'};
  const comum=ambiente(usuarios,{equipe:true});
  assert.match((await comum.modulo.alterarAcesso(null,form(entrada))).erro,/administrador principal/);
  assert.equal(comum.chamadas.some(c=>c.nome==='admin_registrar_acesso'||c.nome==='updateUser'||c.nome==='clerkClient'),false);
  assert.ok((await ambiente(usuarios,{equipe:true,superAdmin:true}).modulo.alterarAcesso(null,form(entrada))).ok);
  assert.ok((await ambiente(usuarios,{equipe:true}).modulo.alterarAcesso(null,form({...entrada,id:'user_admin'}))).ok);
});
test('acesso: sem resposta da conferência da equipe, nada é trocado (falha fechada)',async()=>{
  const entrada={...base,operacao:'senha',senha:'Senha123456',repetir_senha:'Senha123456',confirmar:'on'};
  const a=ambiente(usuarios,{erroEquipe:true});
  assert.match((await a.modulo.alterarAcesso(null,form(entrada))).erro,/Tente de novo/);
  assert.equal(a.chamadas.some(c=>c.nome==='admin_registrar_acesso'||c.nome==='updateUser'||c.nome==='clerkClient'),false);
  const b=ambiente(usuarios,{erroEquipe:true});
  assert.match((await b.modulo.bloquearUsuario(null,form({...base,operacao:'bloquear'}))).erro,/Tente de novo/);
  assert.equal(b.chamadas.some(c=>c.nome==='admin_bloquear_usuario'),false);
});
test('bloqueio: conta da equipe só pelo administrador principal',async()=>{
  const entrada={...base,operacao:'bloquear'};
  const comum=ambiente(usuarios,{equipe:true});
  assert.match((await comum.modulo.bloquearUsuario(null,form(entrada))).erro,/administrador principal/);
  assert.equal(comum.chamadas.some(c=>c.nome==='admin_bloquear_usuario'),false);
  assert.ok((await ambiente(usuarios,{equipe:true,superAdmin:true}).modulo.bloquearUsuario(null,form(entrada))).ok);
});
test('acesso: audita antes do provedor e preserva espaços da senha sem registrar o segredo',async()=>{
  const a=ambiente(usuarios);const senha='  UmaSenhaNova123  ';
  assert.ok((await a.modulo.alterarAcesso(null,form({...base,operacao:'senha',senha,repetir_senha:senha,confirmar:'on'}))).ok);
  assert.equal(a.chamadas[0].args.p_acao,'senha_solicitada');
  assert.deepEqual(a.chamadas.find(c=>c.nome==='updateUser').args,{password:senha,signOutOfOtherSessions:true});
  assert.equal(JSON.stringify(a.chamadas.filter(c=>c.nome==='admin_registrar_acesso')).includes(senha),false);
});
test('acesso: e-mail exige conferência e reutiliza endereço existente',async()=>{
  const a=ambiente(usuarios,{emails:[{id:'email1',emailAddress:'maria@example.com'}]});
  const entrada={...base,operacao:'email',email:'MARIA@example.com'};
  assert.ok((await a.modulo.alterarAcesso(null,form(entrada))).erro);assert.deepEqual(a.chamadas,[]);
  assert.ok((await a.modulo.alterarAcesso(null,form({...entrada,confirmar:'on'}))).ok);
  assert.ok(a.chamadas.some(c=>c.nome==='updateEmailAddress'&&c.id==='email1'));
  assert.equal(a.chamadas.some(c=>c.nome==='createEmailAddress'),false);
});
test('acesso: falha na auditoria impede trocar credenciais; falha externa não revela detalhes',async()=>{
  const entrada={...base,operacao:'senha',senha:'Senha123456',repetir_senha:'Senha123456',confirmar:'on'};
  const a=ambiente(usuarios,{erro:{message:'falhou'}});assert.ok((await a.modulo.alterarAcesso(null,form(entrada))).erro);assert.equal(a.chamadas.length,1);
  const b=ambiente(usuarios,{clerkFalha:true});const r=await b.modulo.alterarAcesso(null,form(entrada));assert.ok(r.erro);assert.equal(r.erro.includes('segredo'),false);
  assert.ok(b.chamadas.some(c=>c.args?.p_acao==='acesso_falhou'));
});
test('lojas: edição preserva faixas de horário, meia-noite e entrega; bloqueia campos de sistema',async()=>{
  const a=ambiente(lojas);assert.ok((await a.modulo.salvarLojaAdmin(null,form({...dadosLoja,horario_seg:'08:00-12:00, 14:00-24:00',faz_entrega:'nao',formas_pagamento:'Pix, Dinheiro',status:'ativa'}))).ok);
  const d=a.chamadas[0].args.p_dados;assert.deepEqual(d.horarios.seg,[{abre:'08:00',fecha:'12:00'},{abre:'14:00',fecha:'24:00'}]);
  assert.equal(d.faz_entrega,false);assert.deepEqual(d.formas_pagamento,['Pix','Dinheiro']);assert.equal(d.status,undefined);
});
test('lojas: inválidos são recusados antes de gravar',async()=>{
  for(const v of [{slug:'../outra'},{cnpj:'11111111111111'},{horario_seg:'oito ao meio-dia'},{lat:'NaN'},{dono_id:'outra-pessoa'},{motivo:'x'}]){
    const a=ambiente(lojas);assert.ok((await a.modulo.salvarLojaAdmin(null,form({...dadosLoja,...v}))).erro);assert.deepEqual(a.chamadas,[]);
  }
});
test('lojas: a ação de excluir loja de vez não existe mais no servidor (a exclusão fica na lixeira, só para o administrador principal)',()=>{
  const fonte=require('node:fs').readFileSync(lojas,'utf8');
  assert.doesNotMatch(fonte,/excluirLojaAdmin/);
});
test('marca: URL legada configurada não volta para os compartilhamentos',()=>{
  const anterior=process.env.NEXT_PUBLIC_SITE_URL;
  try { process.env.NEXT_PUBLIC_SITE_URL='https://ol-aqui.vercel.app/';const f=carregar('src/lib/formato.ts');assert.equal(f.urlAbsoluta('/loja/teste'),'https://mercadodaregiao.com.br/loja/teste');assert.match(decodeURIComponent(f.linkWhatsApp('5589999990000','Produto',f.SITE)),/Mercado da Região/); }
  finally { if(anterior===undefined)delete process.env.NEXT_PUBLIC_SITE_URL;else process.env.NEXT_PUBLIC_SITE_URL=anterior; }
});
test('imagens administrativas: autorização e destino são conferidos antes de gerar URL de upload',async()=>{
  const arquivo='src/app/admin/imagens-actions.ts';
  const negado=ambiente(arquivo,{semPermissao:true});
  await assert.rejects(negado.modulo.prepararFotoGestao('usuario','user_teste','avatar_url','webp'),/NEXT_NOT_FOUND/);
  assert.deepEqual(negado.chamadas,[]);
  for(const args of [['loja','../fora','logo_url','webp'],['usuario','user_teste','banner_url','webp'],['usuario','user_teste','avatar_url','svg']]){
    const a=ambiente(arquivo);assert.ok((await a.modulo.prepararFotoGestao(...args)).erro);assert.deepEqual(a.chamadas,[]);
  }
});

test('imagens administrativas: o formulário aceita e mostra uma capa interna existente', () => {
  const { ImagemGestao } = carregar('src/components/admin/imagem-gestao.tsx', {
    '@/app/admin/imagens-actions': { prepararFotoGestao() {} },
  });
  const capa = `/api/loja/imagem/${loja}`;
  const render = valor => renderToStaticMarkup(React.createElement(ImagemGestao, {
    tipo:'loja', campo:'capa_url', rotulo:'Capa', valor,
  }));
  const html = render(capa);
  assert.match(html, /<input[^>]*type="text"/);
  assert.ok(html.includes(`<img src="${capa}"`));
  assert.match(render('https://store.test/capa.webp'), /<input[^>]*type="url"/);
});

test('marca: mensagens legadas do banco exibem a marca atual',()=>{
 const {traduzirErro}=carregar('src/lib/erros.ts');assert.equal(traduzirErro({code:'42501',message:'Só a equipe OLAKI vê esta lista.'}).mensagem,'Só a equipe Mercado da Região vê esta lista.');
});
