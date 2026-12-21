const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const pendentes = [
  { id: 'a', tipo: 'termos', versao: 3, titulo: 'Termos de uso' },
  { id: 'b', tipo: 'privacidade', versao: 7, titulo: 'Privacidade e dados pessoais' },
];
const destino = '/radar/pedir?q=Mesa';

test('se a sessão termina no aceite, o cadastro oferece novo login sem repetir a gravação', async () => {
  const { aceitarTermos } = carregar('src/app/(publico)/termos/actions.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId: null }) },
    '@/lib/supabase/server': { createClient: () => assert.fail('Sem sessão não há aceite') },
    'next/cache': { revalidatePath: () => assert.fail('Nenhuma mudança para publicar') },
  });
  const { aceitar, tela, navegacao } = formulario(aceitarTermos);
  const ids = ['90000000-0000-4000-a000-000000000001'];
  aceitar(ids);
  await new Promise(setImmediate);
  assert.deepEqual(navegacao, []);
  const html = render(tela(ids));
  assert.match(html, /Entrar novamente/);
  assert.ok(html.includes('href="/entrar?redirect_url=' + encodeURIComponent(destino) + '"'));
  assert.doesNotMatch(html, /Aceitar e continuar|Atualizar página/);
});

test('conclusão do cadastro abre exatamente as versões pendentes sem registrar aceite', async () => {
  for (const documentos of [pendentes, pendentes.slice(1)]) {
    const { default: pagina } = carregar('src/app/completar-perfil/page.tsx', {
      '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_teste' }) },
      '@/lib/perfil': { garantirPerfil: async () => {} },
      '@/lib/dados/conta': { meuPerfilEVitrine: async () => ({ perfil: { whatsapp: 'teste', whatsapp_verificado_em: 'hoje' } }) },
      '@/lib/dados/paginas': { termosPendentes: async () => documentos },
      '@/app/(publico)/termos/actions': { aceitarTermos: () => assert.fail('É preciso confirmar primeiro') },
      'next/navigation': { useRouter: () => ({}) },
    });
    const tela = await pagina({ searchParams: Promise.resolve({ redirect_url: destino }) });
    const html = render(tela);
    assert.equal(html.match(/target="_blank"/g).length, documentos.length);
    assert.equal(html.match(/Abre em nova aba/g).length, documentos.length);
    for (const doc of documentos) {
      assert.ok(html.includes(`href="/${doc.tipo}?versao=${doc.versao}"`));
      assert.ok(html.includes(doc.titulo));
      assert.ok(html.includes(`Versão ${doc.versao}`));
    }
    const acoes = React.Children.toArray(tela.props.children).find((e) => e.props.ids);
    assert.deepEqual(acoes.props.ids, documentos.map((p) => p.id));
    assert.match(html, /Aceitar e continuar/);
    assert.ok(html.includes(`href="${destino}"`));
  }
});

function formulario(aceitarTermos) {
  const estados = [], navegacao = [], trava = {current: false};
  let indice;
  const { BotaoAceitarTermos } = carregar('src/app/completar-perfil/botao-aceitar.tsx', {
    react: { ...React, useRef: () => trava, useState(inicial) {
      const i = indice++;
      if (!(i in estados)) estados[i] = inicial;
      return [estados[i], (valor) => { estados[i] = valor; }];
    } },
    'next/navigation': { useRouter: () => ({ refresh: () => navegacao.push('atualizar'), replace: url => navegacao.push(url) }) },
    '@/app/(publico)/termos/actions': { aceitarTermos },
  });
  function tela(ids) {
    indice = 0;
    return BotaoAceitarTermos({ ids, destino, adiarHref: destino });
  }
  function aceitar(ids) {
    React.Children.toArray(tela(ids).props.children).find((e) => e.props.children === 'Aceitar e continuar').props.onClick();
  }
  return { aceitar, tela, navegacao };
}

test('aceite bloqueia a saída no envio, orienta sobre mudança e só avança após confirmação', async () => {
  const envios = [];
  let resposta = { ok: false, erro: 'Falha de conexão.' };
  const { aceitar, tela, navegacao } = formulario(async ids => { envios.push(ids); return resposta; });
  const confirmar = React.Children.toArray(tela(['a']).props.children).find((e) => e.props.children === 'Aceitar e continuar');
  confirmar.props.onClick();
  confirmar.props.onClick();
  assert.equal(envios.length, 1);
  const enviando = render(tela(['a']));
  assert.match(enviando, /aria-busy="true"/);
  assert.equal(enviando.match(/disabled=""/g).length, 2);
  assert.doesNotMatch(enviando, /href=/);
  await new Promise(setImmediate);
  assert.match(render(tela(['a'])), /role="alert".*Falha de conexão.*Atualizar página.*Aceitar e continuar/s);
  assert.deepEqual(navegacao, []);
  resposta = { ok: false, mudou: true };
  aceitar(['a']);
  await new Promise(setImmediate);
  assert.match(render(tela(['c'])), /nova versão/);
  assert.deepEqual(navegacao, ['atualizar']);
  resposta = { ok: true };
  aceitar(['c']);
  await new Promise(setImmediate);
  assert.deepEqual(envios, [['a'], ['a'], ['c']]);
  assert.deepEqual(navegacao, ['atualizar', destino]);
});
