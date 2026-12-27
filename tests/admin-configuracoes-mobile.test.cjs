const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const base = { id:'preco', chave:'avulso.preco_centavos', grupo:'planos', microrregiao_id:null,
  valor:990, descricao:'Preço avulso', publico:true, atualizado_em:'2026-12-19T12:00:00Z' };
const regional = { ...base, id:'regional', microrregiao_id:'norte', valor:790 };
async function tela(grupo, ajustes, falhas = []) {
  const lidas = [];
  const tabelas = {
    configuracoes: ajustes, microrregioes:[{id:'norte', nome:'Vale Norte'}, {id:'sul', nome:'Vale Sul'}],
    planos:[{codigo:'teste',nome:'Inicial'}],
  };
  const supabase = { from(t) {
    lidas.push(t);
    assert.ok(Object.hasOwn(tabelas,t));
    return {
      select(campos) { assert.notEqual(campos, '*'); return this; },
      eq(campo, valor) { assert.equal(campo, 'grupo'); this.grupo = valor; return this; },
      neq(campo,valor) { assert.equal(campo,'codigo'); assert.equal(valor,'promocional'); return this; },
      order() {
        if (falhas.includes(t)) return { data:null, error:{message:'Detalhe interno'} };
        const data = t === 'configuracoes' ? tabelas[t].filter(c => c.grupo === this.grupo) : tabelas[t];
        return { data };
      },
    };
  } };
  const {default:pagina} = carregar('src/app/admin/configuracoes/page.tsx', {
    'next/link': {default: ({href, children}) => {
      assert.ok(!href.startsWith('/admin/configuracoes'), 'O menu e os grupos devem abrir por navegação direta');
      return require('react').createElement('a', {href}, children);
    }},
    '@/lib/admin/auth':{exigirAdmin: async()=>({supabase}), eSuperAdmin: async()=>true},
    './actions': new Proxy({}, { get: () => async () => assert.fail('Consulta sem gravação') }),
  });
  return {html:renderToStaticMarkup(await pagina({ searchParams:Promise.resolve({grupo}) })), lidas};
}

test('os resumos preservam o atalho do teste, o preço em reais e somente regiões disponíveis para criar', async()=>{
  const {html} = await tela('planos',[base, regional, {...base,id:'dias',chave:'teste.dias',valor:30},
    {...base,grupo:'geral',id:'fora',chave:'contato.email_suporte',valor:'fora@exemplo.test'}]);
  assert.match(html,/<details id="teste\.dias"[^>]*><summary[^>]*>.*30 dias/);
  assert.match(html,/1 exceção regional.*R\$\s9,90/);
  assert.match(html,/Vale Norte.*R\$\s7,90.*Remover exceção/);
  const bloco = html.split('id="avulso.preco_centavos"')[1].split('id="teste.dias"')[0];
  assert.match(bloco,/name="microrregiao_id".*required="".*value="sul"/);
  assert.doesNotMatch(bloco,/<option value="norte"/);
  assert.doesNotMatch(html,/fora@exemplo\.test|<details[^>]+open=""/);
});

test('falha da lista de planos ou regiões não vira edição livre nem remoção sem identificar a região', async()=>{
  const {html} = await tela('planos',[base,regional,{...base,id:'plano',chave:'loja.plano_teste',valor:'teste'}],['microrregioes','planos']);
  assert.match(html,/role="alert"/);
  assert.match(html,/Tentar novamente/);
  assert.match(html,/Planos indisponíveis/);
  assert.match(html,/Região não identificada/);
  assert.doesNotMatch(html,/Remover exceção|name="id" value="plano"|Detalhe interno/);
  assert.doesNotMatch((await tela('planos',[],['configuracoes'])).html,/Nenhum ajuste disponível/);
  assert.match((await tela('planos',[])).html,/Nenhum ajuste disponível/);
});

test('Radar mantém o editor regional separado e a consulta não carrega planos ou catálogo de modelos',async()=>{
  const aviso = {...base,grupo:'radar',chave:'radar.aviso.novo',id:'global',valor:'Mensagem geral'};
  const {html,lidas} = await tela('radar',[aviso,{...aviso,microrregiao_id:'sul',id:'alternativa',valor:'Mensagem local'}]);
  assert.deepEqual(lidas,['configuracoes','microrregioes']);
  assert.match(html,/href="\/admin\/mensagens"/);
  assert.match(html,/name="id" value="alternativa"/);
  assert.doesNotMatch(html,/name="id" value="global"/);
  assert.deepEqual((await tela('constructor',[])).lidas,[]);
});

test('remover exige administrador e id de exceção regional, com erro se a linha não for removida', async()=>{
  for (const resposta of [{error:true},{data:null},{data:{id:'regional'}}]) {
    let revalidou = false, autorizou = false;
    const q = {
      delete() { assert.ok(autorizou); return this; },
      eq(k,v) { assert.deepEqual([k,v],['id','regional']); return this; },
      not(k,op,v) { assert.deepEqual([k,op,v],['microrregiao_id','is',null]); return this; },
      select() { return this; }, async maybeSingle() { return resposta; },
    };
    const { removerExcecao }=carregar('src/app/admin/configuracoes/actions.ts',{
      '@/lib/admin/auth':{exigirAdmin:async()=>{autorizou=true;return {supabase:{from:()=>q}};}},
      'next/cache':{revalidatePath:()=>{revalidou=true;}},
    });
    const dados = new FormData();
    dados.set('id','regional');
    const resultado = await removerExcecao(null,dados);
    assert.equal(!!resultado.erro,!resposta.data);
    assert.equal(revalidou,!!resposta.data);
  }
});

test('trocar de grupo usa o endereço completo, inclusive no atalho de duração do teste', () => {
  const { LinkArea } = carregar('src/components/admin/link-area.tsx');
  const { NOMES_GRUPO } = carregar('src/lib/admin/config.ts');
  const destinos = Object.keys(NOMES_GRUPO).map(g => '/admin/configuracoes?grupo=' + g);
  destinos.push('/admin/configuracoes', '/admin/configuracoes?grupo=planos#teste.dias');
  for (const href of destinos) {
    const link = LinkArea({ href, 'aria-current':'page' });
    assert.equal(link.type, 'a');
    assert.equal(link.props.href, href);
    assert.equal(link.props['aria-current'], 'page');
  }
});
