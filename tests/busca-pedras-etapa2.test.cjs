const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

// Etapa 2 · Busca: a busca comum aparece na hora; a IA chega depois; Limpar e "não achei" não perdem a frase.
const ARVORE = [{ id: 'r2', slug: 'moto', nome: 'Motos', icone: '', filhas: [{ id: 'f9', slug: 'motos', nome: 'Motos', icone: '', filhas: [] }] }];
const cat = { categoria: { slug: 'motos', nome: 'Motos', campos: [] }, filhas: [] };
const lib = () => carregar('src/lib/busca-entendida.ts');
const ENT = { categoriaId: 'f9', categoriaSlug: 'motos', estado: null, precoMaxReais: 10000, numero: { reais: 10000, inicio: 9, fim: 15 } };

function entender({ entendida = ENT, total = 5, regiao = { id: 'r1', cidade: null } } = {}) {
  process.env.TYPESAFE_API_KEY = 'chave-de-teste';
  const chamadas = { ia: 0, banco: [] };
  const mod = carregar('src/components/busca/entender.ts', {
    'next/headers': { headers: async () => new Headers({ 'x-forwarded-for': '7.7.7.7' }) },
    '@/lib/dados/anuncios': { buscarAnuncios: async (p) => { chamadas.banco.push(p.q); return { anuncios: [], total: p.q ? total : 3 }; } },
    '@/lib/dados/regiao': { regiaoAtual: async () => regiao },
    '@/lib/dados/categorias': { categoriaPorSlug: async () => cat, listarCategorias: async () => ARVORE },
    '@/lib/busca-entendida': { ...lib(), entenderBusca: async () => { chamadas.ia++; return entendida; }, dentroDoLimiteBusca: () => true },
  });
  return { mod, chamadas };
}

test('a mesma frase não chama a IA de novo enquanto está guardada', async () => {
  const { mod, chamadas } = entender();
  const a = await mod.enderecoEntendido({ q: 'moto até 10 mil' }, 'moto até 10 mil');
  const b = await mod.enderecoEntendido({ q: 'Moto  até 10 mil' }, 'Moto  até 10 mil');
  assert.ok(a);
  assert.equal(b, a);
  assert.equal(chamadas.ia, 1);
});

test('a resposta guardada de uma região não serve para outra', async () => {
  const regiao = { id: 'r1', cidade: null };
  const { mod, chamadas } = entender({ regiao });
  await mod.enderecoEntendido({ q: 'moto até 10 mil' }, 'moto até 10 mil');
  regiao.id = 'r2';
  await mod.enderecoEntendido({ q: 'moto até 10 mil' }, 'moto até 10 mil');
  assert.equal(chamadas.ia, 2);
});

test('Limpar: o endereço leva "limpo" com as palavras que sobraram, sem preço', async () => {
  const { mod } = entender();
  const u = new URL(await mod.enderecoEntendido({ q: 'moto até 10 mil' }, 'moto até 10 mil'), 'http://x');
  assert.equal(u.searchParams.get('limpo'), 'moto');
  assert.equal(u.searchParams.get('preco_max'), '10000');
  assert.equal(u.searchParams.get('ia'), 'moto até 10 mil');
});

test('palavra que a IA não acha sai da busca e vira aviso (nao_achei), sem apagar em silêncio', async () => {
  const { mod } = entender({ entendida: { ...ENT, precoMaxReais: null, numero: null }, total: 0 });
  const u = new URL(await mod.enderecoEntendido({ q: 'moto honda 150' }, 'moto honda 150'), 'http://x');
  assert.equal(u.searchParams.get('nao_achei'), 'honda 150');
  assert.equal(u.searchParams.get('q'), null);
  assert.equal(u.searchParams.get('categoria'), 'motos');
});

test('falha da IA devolve null e não fica guardada (a próxima tentativa pode funcionar)', async () => {
  let vez = 0;
  process.env.TYPESAFE_API_KEY = 'chave-de-teste';
  const mod = carregar('src/components/busca/entender.ts', {
    'next/headers': { headers: async () => new Headers() },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => ({ anuncios: [], total: 1 }) },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'r1' }) },
    '@/lib/dados/categorias': { categoriaPorSlug: async () => cat, listarCategorias: async () => ARVORE },
    '@/lib/busca-entendida': { ...lib(), entenderBusca: async () => { vez++; if (vez === 1) throw new Error('fora'); return ENT; }, dentroDoLimiteBusca: () => true },
  });
  assert.equal(await mod.enderecoEntendido({ q: 'moto até 10 mil' }, 'moto até 10 mil'), null);
  assert.ok(await mod.enderecoEntendido({ q: 'moto até 10 mil' }, 'moto até 10 mil'));
  assert.equal(vez, 2);
});

function achar(no, tipo) {
  if (!no || typeof no !== 'object') return null;
  if (no.type === tipo) return no;
  for (const v of Object.values(no.props ?? {})) {
    for (const filho of Array.isArray(v) ? v : [v]) {
      const achado = achar(filho, tipo);
      if (achado) return achado;
    }
  }
  return null;
}

test('a página da busca não espera a IA: sem redirecionar, põe a oferta da IA e a lista já na tela', async () => {
  function IaDaBuscaFalsa() { return null; }
  function ListagemFalsa() { return null; }
  const pagina = carregar('src/app/(publico)/busca/page.tsx', {
    '@/lib/dados/categorias': { categoriaPorSlug: async () => null },
    '@/components/ui/voltar': { Voltar: () => null },
    '@/components/busca/campo-busca': { CampoBusca: () => null },
    '@/components/busca/listagem': { Listagem: ListagemFalsa },
    '@/components/busca/marcar-busca': { MarcarBusca: () => null },
    '@/components/busca/ia-da-busca': { IaDaBusca: IaDaBuscaFalsa },
  });
  const tela = await pagina.default({ searchParams: Promise.resolve({ q: 'moto até 10 mil' }) });
  const lista = achar(tela, ListagemFalsa);
  assert.ok(lista, 'a lista da busca aparece sem esperar a IA');
  assert.ok(achar(lista.props.topo, IaDaBuscaFalsa), 'a oferta da IA entra depois, pelo componente');
});

// Radar: o jeito antigo (contato direto por WhatsApp) é aposentado pela chave do painel. Nasce desligada.
function acoesDoRadar({ chave, modo }) {
  const chamadas = [];
  const admin = {
    rpc: async (nome, args) => { chamadas.push(['admin', nome, args]); return { data: chave }; },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: modo ? { modo_contato: modo } : null }) }) }) }),
  };
  const actions = carregar('src/app/radar/actions.ts', {
    '@/lib/supabase/admin': { supabaseAdmin: () => admin },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_loja' }), currentUser: async () => ({ id: 'user_loja' }) },
    'next/cache': { revalidatePath: () => {} },
    '@/lib/perfil': { sincronizarPerfil: async () => {} },
    '@/lib/dados/conta': {},
    '@/lib/dados/anuncios': {},
    '@/lib/supabase/server': {
      createClient: async () => ({
        rpc: (nome, args) => {
          chamadas.push(['usuario', nome, args]);
          const resposta = { data: { modo: 'propostas_prazo', editada: false, whatsapp: null, mensagem: '' }, error: null };
          return { single: async () => resposta };
        },
      }),
    },
  });
  return { actions, chamadas };
}
const PEDIDO = '11111111-1111-4111-8111-111111111111';

test('Radar: com o jeito antigo aposentado, pedido antigo não recebe proposta nova (e nada é gravado)', async () => {
  const { actions, chamadas } = acoesDoRadar({ chave: true, modo: 'whatsapp_direto' });
  const r = await actions.enviarProposta({ pedidoId: PEDIDO, preco: '100', mensagem: 'Tenho' });
  assert.equal(r.ok, false);
  assert.match(r.erro, /jeito antigo/);
  assert.equal(chamadas.some(([, nome]) => nome === 'propor_radar'), false);
});

test('Radar: com a chave desligada (padrão), a proposta segue como hoje', async () => {
  const { actions, chamadas } = acoesDoRadar({ chave: false, modo: 'whatsapp_direto' });
  await actions.enviarProposta({ pedidoId: PEDIDO, preco: '100', mensagem: 'Tenho' });
  assert.equal(chamadas.some(([, nome]) => nome === 'propor_radar'), true);
});

test('Radar: pedido de prazo continua aceitando proposta mesmo com a chave ligada', async () => {
  const { actions, chamadas } = acoesDoRadar({ chave: true, modo: 'propostas_prazo' });
  await actions.enviarProposta({ pedidoId: PEDIDO, preco: '100', mensagem: 'Tenho' });
  assert.equal(chamadas.some(([, nome]) => nome === 'propor_radar'), true);
});

test('sugestões: o mesmo texto na mesma região não vai ao banco de novo dentro de 1 minuto', async () => {
  let consultasCategorias = 0;
  const m = carregar('src/lib/dados/sugestoes-busca.ts', {
    'server-only': {},
    '@/lib/dados/seguro': { seguro: async (f, d) => { try { return await f(); } catch { return d; } } },
    '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: 'regiao-teste', slug: 'corrente-pi', nome: 'Corrente', cidade: 'Corrente' }) },
    '@/lib/dados/categorias': { listarCategorias: async () => { consultasCategorias++; return []; }, totaisCategorias: async () => ({}) },
    '@/lib/dados/anuncios': { buscarAnuncios: async () => ({ anuncios: [], total: 0 }) },
    '@/lib/dados/catalogo': { lojasCatalogo: async () => [] },
    '@/lib/formato': { linkAnuncio: () => '', linkLoja: () => '', preco: () => '' },
  });
  await m.sugestoesBusca('Geladeira');
  await m.sugestoesBusca('  geladeira ');
  assert.equal(consultasCategorias, 1);
  await m.sugestoesBusca('geladeira de inox');
  assert.equal(consultasCategorias, 2);
});
