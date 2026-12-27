const { test } = require('node:test');
const assert = require('node:assert/strict');
const { prerenderToNodeStream } = require('react-dom/static');
const { createElement } = require('react');
const { carregar } = require('./carregar.cjs');

const documento = {
  id:'atual', versao:2, titulo:'Termos de uso', conteudo:'Exemplo de conteúdo para testar a edição de uma versão dos termos de uso.',
  publicado_em:'2026-12-18T10:20:00Z', revisado_advogado:false, ativo:true,
};
const bloco = { chave:'destaques', nome:'Destaques (pago)', ativo:true, pago:true, pode_desligar:false, campos:['titulo'] };
async function renderizar(searchParams, tabelas, falha) {
  const supabase = { from(nome) {
    assert.ok(Object.hasOwn(tabelas, nome), nome);
    return {
      select() { return this; }, order() { return this; },
      eq(campo, valor) {
        if (nome === 'aceites') assert.equal(valor, documento.id);
        else assert.equal(valor, searchParams.doc ?? 'termos');
        return this;
      },
      data:tabelas[nome], count:5, error:nome === falha ? {message:'Detalhe interno'} : null,
    };
  } };
  const pagina = carregar('src/app/admin/textos/page.tsx', {
    '@/lib/admin/auth':{exigirAdmin:async()=>({supabase})},
    './actions':new Proxy({}, {get:()=>async()=>assert.fail('A leitura não grava dados')}),
    'next/link':{default:({href, children})=>{
      assert.ok(!href.startsWith('/admin/textos'), 'Trocar de aba deve abrir o endereço completo');
      return createElement('a',{href},children);
    }},
  }).default;
  const { prelude } = await prerenderToNodeStream(await pagina({searchParams:Promise.resolve(searchParams)}));
  let html = '';
  for await (const trecho of prelude.setEncoding('utf8')) html += trecho;
  return html.replaceAll('<!-- -->', '');
}

test('Ajuda mostra os assuntos, os estados ocultos e os atalhos sem abrir todos os editores', async () => {
  const html = await renderizar({}, {
    ajuda_categorias:[{slug:'novo', nome:'Assunto teste', ativa:false, ordem:9}],
    ajuda_perguntas:[{id:'x', categoria:'novo', pergunta:'Como acesso?', resposta:'Entre na conta.', ativo:false, ordem:1}],
  });
  for (const aba of ['inicio','ajuda','termos']) assert.ok(html.includes('href="/admin/textos?aba='+aba+'"'));
  assert.match(html, /Novo assunto.*Assunto teste.*Oculto.*1 pergunta.*Como acesso\?.*Oculta/);
  assert.doesNotMatch(html, /<details[^>]* open=|overflow-x-auto/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size, ids.length);
  assert.match(html, /disabled=""[^>]*>[^<]*<span[^>]*>Apagar assunto/);
});

test('Termos mantém o alerta e o histórico, não confunde erro de aceites com zero e não oferece publicação se faltar a consulta', async () => {
  const parametros = {aba:'termos',doc:'privacidade'};
  const dados = {documentos_legais:[documento,{...documento,id:'velho',versao:1,ativo:false}],aceites:[]};
  const html = await renderizar(parametros, dados, 'aceites');
  assert.match(html,/Rascunho.*falta revisão de advogado/);
  assert.match(html,/Total de aceites indisponível/);
  assert.match(html,/Histórico de versões \(2\).*\?versao=1/);
  assert.match(html,/Publicar nova versão.*Conferir versão 3/);
  assert.match(html,/aria-describedby="exemplo-resumo-privacidade".*id="exemplo-resumo-privacidade".*Por exemplo/);
  assert.doesNotMatch(html,/Sim, publicar versão|Detalhe interno|0 pessoas aceitaram/);
  const erro = await renderizar(parametros, dados, 'documentos_legais');
  assert.match(erro,/role="alert".*aba=termos&amp;doc=privacidade.*Tentar novamente/);
  assert.doesNotMatch(erro,/Publicar nova versão|Um advogado revisou|Detalhe interno/);
});

test('Início bloqueia cruzar os blocos pagos com os recentes e permite trocas válidas', async () => {
  const html = await renderizar({aba:'inicio'}, {
    home_blocos:[bloco,{...bloco,chave:'recentes',nome:'Mais recentes',pago:false},
      {...bloco,chave:'radar',nome:'Radar',pago:false,ativo:false,pode_desligar:true}],
  });
  const botoes = [...html.matchAll(/<button[^>]*name="direcao"[^>]*>/g)].map(m=>m[0].includes(' disabled='));
  assert.deepEqual(botoes, [true,true,true,false,false,true]);
  assert.match(html, /1\. Destaques.*Pago.*2\. Mais recentes.*3\. Radar.*Desligado/);
  assert.equal((html.match(/name="ativo" value="on"/g) ?? []).length, 2);
});

test('a ausência do botão acionado não muda a posição da página inicial', async () => {
  const { moverBloco } = carregar('src/app/admin/textos/actions.ts', { 'next/cache': {},
    '@/lib/admin/auth':{exigirAdmin:async()=>({supabase:{rpc:async()=>assert.fail('Movimento inválido')}})},
  });
  const dados = new FormData();
  dados.set('chave','recentes');
  assert.match((await moverBloco(null,dados)).erro, /subir ou descer/);
});
