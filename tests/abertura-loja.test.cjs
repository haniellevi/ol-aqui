const test = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const rota = 'src/app/(conta)/quero-vender';
const assistente = '450f4bcc-c012-4184-ae13-18a25ff2cb27';
const perfil = { microrregiao_id: 'regiao', cidade: 'Corrente', whatsapp: '5589990000000' };

async function abrirManual(conta, testeGratis) {
  const { default: pagina } = carregar(`${rota}/loja/page.tsx`, { 'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => conta },
    '@/lib/dados/regiao': { listarCidades: async () => [{ nome: 'Corrente', uf: 'PI' }] },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: async () => ({ data: true }) }) },
    '@/lib/aki/lojista': {},
    '@/app/(conta)/quero-vender/actions': {},
    './criar-com-ia/actions': {},
    '../_dados': { testeGratis },
  });
  return renderToStaticMarkup(await pagina({ searchParams: Promise.resolve({ manual: '1', assistente }) }));
}

test('cadastro manual usa a conta e o teste da região, mantendo anúncios e o retorno ao assistente', async () => {
  const html = await abrirManual({ perfil, vitrine: { tipo: 'pf' } }, async () => ({ dias: 9, limite: 17 }));
  assert.match(html, /Seus anúncios continuam/);
  assert.match(html, /9 dias/);
  assert.match(html, /17 anúncios/);
  assert.match(html, /value="Corrente" selected/);
  assert.match(html, /\(89\) 99000-0000/);
  assert.match(html, new RegExp(`href="/quero-vender/loja\\?assistente=${assistente}"`));
  assert.equal((html.match(/<h1\b/g) || []).length, 1);
  assert.match(html, /<details(?![^>]* open)[^>]*>[\s\S]+Categoria e descrição/);
});

test('cadastro com plano pago dispensa a consulta do teste grátis', async () => {
  const html = await abrirManual({ perfil, plano: { preco_centavos: 1 } }, () => assert.fail('consulta desnecessária'));
  assert.doesNotMatch(html, /teste grátis/);
});

test('a data da campanha e o prazo individual aparecem sem confundir o limite do teste com o efetivo', async () => {
  const consultas = [];
  const { testeGratis } = carregar(`${rota}/_dados.ts`, { '@supabase/supabase-js': {}, 'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/dados/config': { lerConfigNumero: async () => 7, lerConfig: async () => 'teste' },
    '@/lib/dados/gratuidade': { gratuidadeRegional: async regiao => {
      consultas.push(regiao);
      return { fim: '2027-01-01' };
    } },
    '@/lib/supabase/server': { createClient: async () => { consultas.push('plano'); return {}; } },
  });
  const html = await abrirManual({ perfil }, testeGratis);
  assert.match(html, /Plano com Radar grátis até 1 de janeiro de 2027/);
  assert.match(html, /Verifique a loja para enviar propostas/);
  assert.match(html, /teste grátis de 7 dias/);
  assert.match(html, /Os prazos não se somam/);
  assert.deepEqual(consultas, ['regiao']);
  assert.equal((await testeGratis(null)).fimCampanha, null);
  assert.deepEqual(consultas, ['regiao', 'plano']);
});

test('falha de carregamento mantém a escolha manual e a tentativa do assistente', async () => {
  const html = await abrirManual(null);
  assert.match(html, new RegExp(`href="/quero-vender/loja\\?manual=1&amp;assistente=${assistente}"`));
});

test('falha na consulta do link não confunde rede indisponível com endereço ocupado', async () => {
  const { verificarSlug } = carregar(`${rota}/actions.ts`, { '@supabase/supabase-js': {}, 'next/navigation': { unstable_rethrow: () => {} },
    '@/lib/dados/loja-ativa': {},
    '@/lib/supabase/server': { createClient: async () => ({
      rpc: async (_, { slug }) => {
        if (slug === 'offline') throw new Error('sem conexão');
        if (slug === 'erro') return { error: { message: 'sem resposta' } };
        return { data: slug === 'livre' };
      },
    }) },
    '@/lib/cadastro-loja': { SLUG_LOJA: /^[a-z0-9-]{3,60}$/ },
  });
  assert.equal(await verificarSlug('abc!'), null);
  assert.equal(await verificarSlug('livre'), true);
  assert.equal(await verificarSlug('ocupado'), false);
  assert.equal(await verificarSlug('erro'), 'indisponivel');
  assert.equal(await verificarSlug('offline'), 'indisponivel');
});

test('erro no cadastro abre a seção fechada antes de focar o campo', () => {
  const secao = { open: false };
  let focou = false;
  const campo = { closest: () => secao, focus: () => { focou = secao.open; } };
  const { useFocoErroLoja } = carregar('src/components/anunciar/use-foco-erro-loja.ts', {
    react: {
      useEffect: fazer => fazer(),
      useRef: () => ({ current: { querySelector: seletor => seletor.includes('aria-invalid') ? campo : null } }),
    },
  });
  useFocoErroLoja({ campos: { sobre: 'Confira' }, erro: { mensagem: 'Confira o campo marcado.' } });
  assert.ok(focou);
});
