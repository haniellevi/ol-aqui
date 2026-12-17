const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

async function abrir(redirect_url, estado = 'pronto') {
  let parametros;
  const { default: entrar } = carregar('src/app/entrar/[[...entrar]]/page.tsx', {
    '@clerk/nextjs': {
      SignIn(props) { parametros = props; return null; },
      ClerkLoading: ({ children }) => estado === 'abrindo' ? children : null,
      ClerkFailed: ({ children }) => estado === 'falhou' ? children : null,
    },
  });
  const html = renderToStaticMarkup(await entrar({ searchParams: Promise.resolve({ redirect_url }) }));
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
