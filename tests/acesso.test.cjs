const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

async function abrir(redirect_url, estado = 'pronto', etapas) {
  let parametros;
  const { default: entrar } = carregar('src/app/entrar/[[...entrar]]/page.tsx', {
    '@clerk/nextjs': {
      SignIn(props) { parametros = props; return null; },
      ClerkLoading: ({ children }) => estado === 'abrindo' ? children : null,
      ClerkFailed: ({ children }) => estado === 'falhou' ? children : null,
    },
  });
  const html = renderToStaticMarkup(await entrar({ params: Promise.resolve({ entrar: etapas }), searchParams: Promise.resolve({ redirect_url }) }));
  return { html, parametros };
}

test('atalho de cadastro conserva o destino com filtros e não repete o login', async () => {
  for (const [entrada, destino] of [
    ['https://mercadodaregiao.com.br/radar?q=mesa&cidade=1#pedidos', '/radar?q=mesa&cidade=1#pedidos'],
    ['/entrar/create?redirect_url=/entrar', '/'],
    ['/completar-perfil', '/'],
  ]) {
    const { html, parametros } = await abrir(entrada);
    const cadastro = new URL(html.match(/href="(\/entrar\/create[^"]*)"/)[1], 'https://exemplo.test');
    assert.equal(cadastro.searchParams.get('redirect_url') || '/', destino);
    assert.equal(parametros.withSignUp, true);
    assert.equal(parametros.signUpForceRedirectUrl, parametros.forceRedirectUrl);
    assert.match(html, /Criar conta/);
  }
});

test('recuperação orienta antes do envio e mantém as instruções do código', async () => {
  const { html, parametros } = await abrir();
  assert.match(html, /<details[^>]*>.*Esqueci a senha.*Redefinir senha.*<\/details>/);
  assert.doesNotMatch(html, /href="[^"]*forgot-password|<form/);
  assert.notEqual(parametros.appearance.elements.headerSubtitle.display, 'none');
  assert.equal(parametros.appearance.elements.formResendCodeLink.minHeight, 'var(--spacing-toque)');
  for (const pagina of ['ajuda', 'termos', 'privacidade']) {
    const tag = html.match(new RegExp('<a [^>]*href="/' + pagina + '"[^>]*>'))?.[0];
    assert.match(tag, /target="_blank"/);
    assert.match(tag, /rel="noopener"/);
  }
});

test('se o acesso não carregar, a nova tentativa conserva o caminho interno', async () => {
  const destino = '/minha-conta/dados';
  const abrindo = await abrir(destino, 'abrindo');
  assert.match(abrindo.html, /role="status" aria-label="Abrindo acesso"/);
  assert.doesNotMatch(abrindo.html, /Tentar novamente/);
  const falha = await abrir(destino, 'falhou');
  assert.ok(falha.html.includes('href="/entrar?redirect_url=' + encodeURIComponent(destino) + '"'));
  assert.match(falha.html, /Tentar novamente/);
  assert.doesNotMatch(falha.html, /Abrindo acesso/);
});

test('uma falha no cadastro permite reabri-lo sem perder o destino nem repetir uma etapa temporária', async () => {
  const destino = '/radar/pedir?q=Mesa&cidade=1#pedido';
  for (const [etapas, caminho] of [
    [['create'], '/entrar/create'],
    [['create', 'verify-email-address'], '/entrar/create'],
    [['sso-callback'], '/entrar'],
  ]) {
    const { html } = await abrir(destino, 'falhou', etapas);
    const link = html.match(/<a [^>]*href="([^"]+)"[^>]*>Tentar novamente<\/a>/)[1];
    const tentativa = new URL(link, 'https://teste.invalid');
    assert.equal(tentativa.pathname, caminho);
    assert.equal(tentativa.searchParams.get('redirect_url'), destino);
  }
});

test('a entrada traduz o código temporário mesmo quando o Clerk monta o campo com foco', async t => {
  const { default: entrar } = carregar('src/app/entrar/[[...entrar]]/page.tsx', {
    '@clerk/nextjs': { SignIn: 'SignIn', ClerkLoading: 'ClerkLoading', ClerkFailed: 'ClerkFailed' },
  });
  const tela = await entrar({ searchParams: Promise.resolve({}) });
  const main = tela.type(tela.props);
  assert.equal(main.type, 'main');
  let mudou, foco, desligado = false;
  const original = globalThis.MutationObserver;
  t.after(() => {
    if (original) globalThis.MutationObserver = original;
    else delete globalThis.MutationObserver;
  });
  globalThis.MutationObserver = class {
    constructor(fn) { mudou = fn; }
    observe(alvo, config) {
      assert.equal(alvo, area);
      assert.ok(config.subtree && config.childList);
      assert.deepEqual(config.attributeFilter, ['aria-label']);
    }
    disconnect() { desligado = true; }
  };
  const campo = {
    'aria-label': 'Enter verification code',
    get value() { assert.fail('A tradução não precisa ler o código'); },
    setAttribute(nome, valor) { assert.equal(nome, 'aria-label'); this[nome] = valor; },
  };
  const area = {
    querySelectorAll(seletor) {
      assert.equal(seletor, 'input[autocomplete="one-time-code"][aria-label="Enter verification code"]');
      return campo['aria-label'] === 'Enter verification code' ? [campo] : [];
    },
    addEventListener(evento, fn, captura) { assert.equal(evento, 'focus'); assert.ok(captura); foco = fn; },
    removeEventListener(evento, fn, captura) { assert.equal(evento, 'focus'); assert.ok(captura); assert.equal(fn, foco); foco = null; },
  };
  const desmontar = main.props.ref(area);
  assert.equal(campo['aria-label'], 'Código de verificação');
  campo['aria-label'] = 'Enter verification code';
  foco();
  assert.equal(campo['aria-label'], 'Código de verificação');
  campo['aria-label'] = 'Enter verification code';
  mudou();
  assert.equal(campo['aria-label'], 'Código de verificação');
  campo['aria-label'] = 'Rótulo já traduzido';
  mudou();
  assert.equal(campo['aria-label'], 'Rótulo já traduzido');
  desmontar();
  assert.ok(desligado);
  assert.equal(foco, null);
});
