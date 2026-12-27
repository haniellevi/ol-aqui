const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

async function configuracoes({ loja = true, falha = false, semConta = false } = {}) {
  const consultas = [];
  const db = {
    from(tabela) {
      const entrada = { tabela };
      consultas.push(entrada);
      const consulta = {
        select() { return consulta; },
        eq(campo, valor) { entrada.filtro = [campo, valor]; return consulta; },
        order() { return consulta; },
        limit(n) { entrada.limite = n; return consulta; },
        then(ok, erro) {
          if (falha && tabela === 'aceites') return erro(new Error('falha de rede'));
          if (falha) return ok({ error: { message: 'erro interno' } });
          if (tabela === 'aceites') return ok({ data: [
            { tipo: 'termos', versao: 5, aceito_em: '2026-12-11T08:00:00Z' },
            { tipo: 'termos', versao: 4, aceito_em: '2026-11-10T08:00:00Z' },
          ] });
          if (tabela === 'robo_conversas') return ok({ count: 2 });
          return ok({ data: [{ id: 'pagamento' }] });
        },
      };
      return consulta;
    },
  };
  const pagina = carregar('src/app/(conta)/minha-conta/privacidade/page.tsx', { '@supabase/supabase-js': {},
    '@/lib/dados/conta': { meuPerfilEVitrine: async estrita => {
      assert.equal(estrita, true);
      return semConta ? null : { perfil: { id: 'usuario' }, vitrine: loja ? { id: 'loja' } : null };
    } },
    '@/lib/supabase/server': { createClient: async () => db },
    '@/lib/aki/acoes': {},
    '@/app/(conta)/minha-conta/privacidade/actions': { excluirConta: async () => { throw Error('não excluir'); } },
    '@clerk/nextjs': { useClerk: () => ({}) },
    'next/navigation': { useRouter: () => ({}), unstable_rethrow() {} },
  }).default;
  return { html: renderToStaticMarkup(await pagina()), consultas };
}

test('configurações mantém dados e documentos da própria conta e separa apagar histórico de excluir conta', async () => {
  const { html, consultas } = await configuracoes();
  assert.deepEqual(consultas, [
    { tabela: 'robo_conversas', filtro: ['usuario_id', 'usuario'] },
    { tabela: 'aceites', filtro: ['usuario_id', 'usuario'], limite: 50 },
    { tabela: 'pagamentos', filtro: ['vitrine_id', 'loja'], limite: 1 },
  ]);
  assert.match(html, /dados\/foto\?origem=configuracoes/);
  assert.match(html, /notificacoes\?preferencias=1&amp;origem=configuracoes/);
  assert.match(html, /Estatísticas e marketing/);
  assert.match(html, /href="\/minha-conta\/privacidade\/baixar" download/);
  assert.match(html, /versao=5/);
  assert.doesNotMatch(html, /versao=4/);
  assert.match(html, /2 conversas guardadas.*<\/summary>.*Apagar minhas conversas com a Lia.*<\/details>.*Excluir minha conta/s);
  assert.doesNotMatch(html, /name="confirmacao"/);
});

test('erro ao consultar histórico não simula ausência de conversas ou de aceites', async () => {
  const { html, consultas } = await configuracoes({ falha: true, loja: false });
  assert.equal(consultas.length, 2);
  assert.match(html, /Tentar de novo/);
  assert.match(html, /Histórico indisponível/);
  assert.match(html, /Baixar meus dados/);
  assert.doesNotMatch(html, /Nenhuma conversa|Ainda não aceitou|erro interno|falha de rede/);
  const sem = await configuracoes({ semConta: true });
  assert.deepEqual(sem.consultas, []);
  assert.doesNotMatch(sem.html, /Excluir minha conta/);
});

test('o retorno dos dados de acesso usa somente os caminhos internos previstos', async () => {
  const pagina = carregar('src/app/(conta)/minha-conta/dados/foto/[[...rest]]/page.tsx', {
    '@clerk/nextjs': { UserProfile: () => null },
    '@/components/conta/concluir-dados-clerk': { ConcluirDadosClerk: () => null },
  }).default;
  for (const origem of ['configuracoes', undefined, 'https://example.org/', ['configuracoes']]) {
    const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({ origem }) }));
    assert.ok(html.includes('href="/minha-conta/' + (origem === 'configuracoes' ? 'privacidade' : 'dados') + '"'));
    assert.doesNotMatch(html, /example.org/);
  }
  const verificacao = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({ origem: 'verificacao' }) }));
  assert.ok(verificacao.includes('href="/minha-conta/loja/verificar?caminho=sem-cnpj"'));
  assert.match(verificacao, /confirme o seu e-mail principal/);
});

test('controles do perfil externo têm área de toque e não oferecem a exclusão imediata do provedor', async () => {
  let elementos;
  const pagina = carregar('src/app/(conta)/minha-conta/dados/foto/[[...rest]]/page.tsx', {
    '@clerk/nextjs': { UserProfile: ({ appearance }) => {
      elementos = appearance.elements;
      return null;
    } },
    '@/components/conta/concluir-dados-clerk': { ConcluirDadosClerk: () => null },
  }).default;
  renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({}) }));
  for (const alvo of ['button', 'a']) {
    for (const eixo of ['w', 'h']) assert.ok(elementos.cardBox.includes(`[&_${alvo}]:min-${eixo}-toque!`));
  }
  assert.match(elementos.cardBox, /max-md:h-auto!/);
  assert.match(elementos.navbarMobileMenuButton, /max-md:text-base!/);
  assert.match(elementos.headerTitle, /max-md:text-titulo!/);
  assert.match(elementos.profileSection__danger, /hidden/);
});
