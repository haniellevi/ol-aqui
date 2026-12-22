const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const modelo = {
  id:'c61c5912-772a-4489-959d-4616e89a9a2a', canal:'notificacao', ativo:true, nome:'Plano vencido',
  variaveis:['nome'], quando:'Depois do vencimento.', titulo:'Fim do plano', texto:'Olá, {nome}.',
  titulo_padrao:'Plano anterior', texto_padrao:'Texto de fábrica', atualizado_em:'2026-12-19T12:00:00Z',
};
async function tela(dados, error = null) {
  const supabase = {from(t){
    assert.equal(t, 'modelos_mensagem');
    return {
      data:dados, error,
      select(colunas){assert.doesNotMatch(colunas,/\*|atualizado_por/);return this},
      in(chave, canais){assert.equal(chave,'canal'); this.data = dados.filter(m=>canais.includes(m.canal));return this},
      order(){return this},
    };
  }};
  const pagina = carregar('src/app/admin/mensagens/page.tsx', {
    '@/lib/admin/auth':{exigirAdmin:async()=>({supabase})}, './actions':{},
  });
  return renderToStaticMarkup(await pagina.default());
}

test('a prévia mantém cada valor junto do símbolo da moeda ao ampliar o texto', () => {
  const { previa } = carregar('src/lib/admin/mensagens.ts');
  assert.equal(previa('A menor é {menor}.', ['menor']), 'A menor é R$\u00a01.850.');
  assert.equal(previa('  De R$  10 a R$ 15  ', []), 'De R$\u00a010 a R$\u00a015');
});

test('cada mensagem identifica o evento e a situação, sem montar editores ou listar canais indisponíveis', async()=>{
  const html = await tela([modelo, {...modelo,id:'outra',ativo:false,nome:'Destaque acabou'}, {...modelo,canal:'email',nome:'Canal futuro'}]);
  assert.match(html,/2 mensagens · 1 ligada/);
  assert.equal(html.match(/<summary /g)?.length,2);
  assert.match(html,/Plano vencido.*Ligada.*Depois do vencimento.*Destaque acabou.*Desligada/);
  assert.doesNotMatch(html,/Canal futuro|<form|<textarea|Texto de fábrica/);
});
test('uma falha de leitura permite tentar de novo e não se confunde com lista vazia',async()=>{
  assert.match(await tela([]), /Nenhuma mensagem cadastrada.*Voltar ao resumo/);
  const html = await tela([], {message:'Detalhe interno'});
  assert.match(html,/Não foi possível carregar.*Tentar de novo/);
  assert.doesNotMatch(html,/Detalhe interno|Nenhuma mensagem/);
});

function simular(retorno) {
  const gravacoes = [], atualizacoes = [];
  const supabase = {from(t){
    assert.equal(t,'modelos_mensagem');
    let gravando=false;
    return {
      select(){return this},eq(c,v){assert.equal(c,'id');assert.equal(v,modelo.id);return this},
      update(valores){gravando=true;gravacoes.push(valores);return this},
      async maybeSingle(){return {data:gravando?retorno:modelo}},
    }
  }};
  const acoes = carregar('src/app/admin/mensagens/actions.ts',{
    '@/lib/admin/auth':{exigirAdmin:async()=>({supabase})},'next/cache':{revalidatePath:url=>atualizacoes.push(url)},
  });
  const dados = new FormData();
  for(const k of ['id','titulo','texto']) dados.set(k,modelo[k]);
  return { ...acoes, dados, gravacoes, atualizacoes };
}

test('variáveis inválidas não gravam, desligar salva o modelo e restaurar preserva o estado de envio', async()=>{
  const s=simular({id:modelo.id});
  s.dados.set('texto','Olá, {preco}');
  assert.match((await s.salvarModelo(null,s.dados)).erro,/variável/);
  assert.equal(s.gravacoes.length,0);
  s.dados.set('texto',modelo.texto);
  assert.ok((await s.salvarModelo(null,s.dados)).ok);
  assert.ok((await s.voltarTextoOriginal(null,s.dados)).ok);
  assert.deepEqual(s.gravacoes,[{titulo:modelo.titulo,texto:modelo.texto,ativo:false},{titulo:modelo.titulo_padrao,texto:modelo.texto_padrao}]);
  assert.deepEqual(s.atualizacoes,['/admin/mensagens','/admin/mensagens']);
});
test('salvar e restaurar sem linha atualizada não exibem falso sucesso',async()=>{
  const s=simular(null);
  assert.ok((await s.salvarModelo(null,s.dados)).erro);
  assert.ok((await s.voltarTextoOriginal(null,s.dados)).erro);
  assert.equal(s.atualizacoes.length,0);
});
