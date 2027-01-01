const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const id = '81000000-0000-4000-a000-000000000001';
const destino = '/radar/pedido/20000000-0000-4000-a000-000000000001';
function ambiente({ login = true, aviso = { id, link: destino }, leituraErro = null, resultado = 1, rpcErro = null, rede = false } = {}) {
  const chamadas = [];
  const consulta = {
    select: (...args) => { chamadas.push(['select', ...args]); return consulta; },
    eq: (...args) => { chamadas.push(['eq', ...args]); return consulta; },
    maybeSingle: async () => ({ data: aviso, error: leituraErro }),
  };
  const a = carregar('src/app/(conta)/minha-conta/notificacoes/actions.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId: login ? 'user_comprador' : null }) },
    'next/cache': { revalidatePath: p => chamadas.push(['cache', p]) },
    '@/lib/supabase/server': { createClient: async () => ({
      from: t => { chamadas.push(['from', t]); return consulta; },
      rpc: async (...args) => { chamadas.push(['rpc', ...args]); if (rede) throw new Error('Offline'); return { data: resultado, error: rpcErro }; },
    }) },
  });
  return { a, chamadas };
}
test('notificações exigem sessão e ID válido antes de acessar o banco', async () => {
  const { a, chamadas } = ambiente({ login: false });
  for (const r of [await a.abrirAviso(id), await a.marcarTodasLidas(), await a.salvarPreferenciaAviso('proposta_nova', true)]) assert.equal(r.ok, false);
  assert.equal(chamadas.length, 0);
  const b = ambiente(); assert.equal((await b.a.abrirAviso('x')).ok, false); assert.equal(b.chamadas.length, 0);
});
test('abrir aviso usa destino do banco e exige dono e canal app', async () => {
  const { a, chamadas } = ambiente();
  const r = await a.abrirAviso(id, 'https://externo.example');
  assert.equal(r.destino, destino);
  for (const par of [['usuario_id', 'user_comprador'], ['canal', 'app'], ['id', id]]) assert.ok(chamadas.some(([acao, ...args]) => acao === 'eq' && JSON.stringify(args) === JSON.stringify(par)));
  for (const p of ['/minha-conta/notificacoes', '/minha-conta']) assert.ok(chamadas.some(([acao, valor]) => acao === 'cache' && valor === p));
});
test('aviso ausente, alheio ou com destino inseguro não é marcado nem aberto', async () => {
  for (const aviso of [null, { id: 'outro', link: destino }, ...['//externo.example','https://externo.example','/\\externo.example','/\n/externo.example','/%2f%2fexterno.example', 42].map(link => ({ id, link }))]) {
    const { a, chamadas } = ambiente({ aviso }); assert.equal((await a.abrirAviso(id)).ok, false);
    assert.equal(chamadas.filter(c => c[0] === 'rpc').length, 0);
  }
});
test('abrir sem link confirma leitura e repetição idempotente é aceita', async () => {
  const r = await ambiente({ aviso: { id, link: null }, resultado: 0 }).a.abrirAviso(id);
  assert.equal(r.ok, true); assert.equal(r.destino, undefined);
});
test('falha ou retorno incerto nunca confirma leitura e não invalida a tela', async () => {
  for (const entrada of [{ resultado: null }, { resultado: -1 }, { resultado: '1' }, { rpcErro: { message: 'Falhou' } }]) {
    const { a, chamadas } = ambiente(entrada);
    assert.equal((await a.abrirAviso(id)).ok, false); assert.equal((await a.marcarTodasLidas()).ok, false);
    assert.equal(chamadas.filter(c => c[0] === 'cache').length, 0);
  }
  await assert.rejects(ambiente({ rede: true }).a.marcarTodasLidas(), /Offline/);
});
test('preferência desligada retorna sucesso e entradas malformadas são recusadas', async () => {
  assert.equal((await ambiente({ resultado: false }).a.salvarPreferenciaAviso('proposta_nova', false)).ok, true);
  assert.equal((await ambiente({ resultado: true }).a.salvarPreferenciaAviso('proposta_nova', false)).ok, false);
  for (const [tipo, ligar] of [['proposta_nova', 'sim'], ['?', true], [null, false]]) {
    const { a, chamadas } = ambiente(); assert.equal((await a.salvarPreferenciaAviso(tipo, ligar)).ok, false); assert.equal(chamadas.length, 0);
  }
});
function dados(resposta, config = { data: ['proposta_nova', 'proposta_escolhida'], error: null }) {
  const chamadas = [];
  const consulta = { then: resolve => Promise.resolve(resposta).then(resolve) };
  for (const k of ['select', 'eq', 'is', 'order', 'range']) consulta[k] = (...args) => { chamadas.push([k, ...args]); return consulta; };
  const d = carregar('src/lib/dados/radar.ts', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_comprador' }) },
    '@/lib/dados/config': {},
    '@/lib/supabase/server': { createClient: async () => ({ from: () => consulta, rpc: async () => config }) },
  }); return { d, chamadas };
}
test('lista pagina sem perder avisos antigos e filtra não lidos no servidor', async () => {
  const { d, chamadas } = dados({ data: [], error: null, count: 65 });
  assert.deepEqual(await d.minhasNotificacoes(3, true), { avisos: [], total: 65 });
  for (const esperado of [['range',60,89],['eq','usuario_id','user_comprador'],['eq','canal','app'],['is','lida_em',null],['order','id',{ascending:false}]]) assert.ok(chamadas.some(c => JSON.stringify(c) === JSON.stringify(esperado)));
});
test('prévia busca só os cinco avisos mais recentes do usuário, inclusive os lidos', async () => {
  const { d, chamadas } = dados({ data: [{ id }], error: null, count: 10 });
  assert.deepEqual(await d.minhasNotificacoes(1, false, 5), { avisos: [{ id }], total: 10 });
  for (const esperado of [['range',0,4],['eq','usuario_id','user_comprador'],['eq','canal','app'],['order','criado_em',{ascending:false}]]) {
    assert.ok(chamadas.some(c => JSON.stringify(c) === JSON.stringify(esperado)));
  }
  assert.ok(!chamadas.some(([acao]) => acao === 'is'));
});
test('falhas na lista, contagem e preferências não viram caixa vazia ou opções ligadas', async () => {
  for (const resposta of [{ data:null, count:null }, { data:[], count:null }, { data:[], count:0, error:{message:'Falha'} }]) {
    await assert.rejects(dados(resposta).d.minhasNotificacoes());
    await assert.rejects(dados(resposta).d.avisosNaoLidos());
  }
  await assert.rejects(dados({data:null}).d.minhasPreferenciasAvisos());
  await assert.rejects(dados({data:[]},{data:null,error:{message:'Falha'}}).d.minhasPreferenciasAvisos());
  const preferencias = await dados({data:[{tipo:'proposta_nova',ligado:false}]}).d.minhasPreferenciasAvisos();
  assert.equal(preferencias[0].ligado,false); assert.equal(preferencias[1].ligado,true);
});
test('resumo exige login, não usa cache público e distingue falha de zero', async () => {
  function rota(login, count, minhasNotificacoes) { return carregar('src/app/api/notificacoes/resumo/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({userId:login?'user_teste':null}) },
    '@/lib/dados/radar': { minhasNotificacoes, avisosNaoLidos: async () => { if(count === null) throw new Error('Falha'); return count; } },
    '@/lib/dados/premiado': { numerosNovos: async () => null },
  }); }
  const resumo = new Request('http://localhost/api/notificacoes/resumo');
  const previa = new Request(resumo.url + '?previa=1');
  assert.equal((await rota(false,5).GET(resumo)).status,401);
  assert.equal((await rota(false,5).GET(previa)).status,401);
  assert.equal((await rota(true,null).GET(resumo)).status,503);
  const r = await rota(true,0).GET(resumo); assert.equal(r.status,200); assert.equal(r.headers.get('cache-control'),'private, no-store'); assert.deepEqual(await r.json(),{naoLidas:0});
  const p = await rota(true,null, async (...args) => {
    assert.deepEqual(args, [1, false, 5]);
    return { avisos: [{ id }], total: 7 };
  }).GET(previa);
  assert.equal(p.status, 200);
  assert.equal(p.headers.get('cache-control'), 'private, no-store');
  assert.deepEqual(await p.json(), { avisos: [{ id }] });
});

async function tela(busca, { total = 0, avisos = [], falhas = [] } = {}) {
  const consultas = [];
  function ler(nome, valor) {
    return async (...parametros) => {
      consultas.push([nome, ...parametros]);
      if (falhas.includes(nome)) throw new Error('Sem rede');
      return valor;
    };
  }
  const pagina = carregar('src/app/(conta)/minha-conta/notificacoes/page.tsx', {
    'next/navigation': { useRouter: () => ({}) },
    '@/app/(conta)/minha-conta/notificacoes/actions': {},
    '@/lib/dados/radar': {
      AVISOS_POR_PAGINA: 30,
      minhasNotificacoes: ler('lista', { total, avisos }),
      avisosNaoLidos: ler('contagem', total),
      minhasPreferenciasAvisos: ler('site', []),
      minhaPreferenciaWhatsappRadar: ler('whatsapp', {
        modo: 'pausado', tipos: { pedido_novo: {}, proposta_nova: {}, proposta_escolhida: {} },
      }),
    },
  }).default;
  const html = require('react-dom/server').renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(busca) }));
  return { consultas, html };
}

test('na lista e no sino, o resumo só fica em uma linha se houver largura para isso', () => {
  const { LinhaAviso } = carregar('src/components/conta/botoes-aviso.tsx', {
    'next/navigation': { useRouter: () => ({}) },
    '@/app/(conta)/minha-conta/notificacoes/actions': {},
  });
  const aviso = { id, titulo: 'Proposta recebida', texto: 'A loja enviou uma proposta para você.', criado_em: '2026-12-15T10:30:00Z', link: destino };
  for (const compacto of [true, false]) {
    const html = require('react-dom/server').renderToStaticMarkup(require('react').createElement(LinhaAviso, { aviso, compacto }));
    assert.match(html, /<button [^>]*@container/);
    assert.match(html, /<span [^>]*@3xs:line-clamp-1[^>]*>A loja enviou uma proposta para você\.<\/span>/);
    assert.doesNotMatch(html, /(?:\s|")line-clamp-/);
  }
});

test('caixa vazia dispensa preferências e controles sem uso, com saída para o Radar', async () => {
  const { consultas, html } = await tela({});
  assert.deepEqual(consultas, [['lista', 1, false], ['contagem']]);
  assert.match(html, /Ir para o Radar/);
  assert.match(html, /href="\/minha-conta\/notificacoes\?preferencias=1"/);
  assert.doesNotMatch(html, /Filtrar notificações|Marcar todas como lidas/);
});

test('não lidas usa o total filtrado e preserva a página ao abrir e fechar preferências', async () => {
  const busca = { pagina: '2', filtro: 'nao-lidas' };
  const lista = await tela(busca, { total: 61, avisos: [{ id, titulo: 'Proposta', texto: 'Confira.', criado_em: '2026-12-15T10:30:00Z', link: destino }] });
  assert.deepEqual(lista.consultas, [['lista', 2, true]]);
  assert.match(lista.html, /Não lidas \(61\)/);
  assert.match(lista.html, /<a [^>]*href="\/minha-conta\/notificacoes\?filtro=nao-lidas"[^>]*aria-current="page"/);
  assert.equal(lista.html.match(/aria-current="page"/g)?.length, 1);
  assert.match(lista.html, /pagina=2&amp;filtro=nao-lidas&amp;preferencias=1/);
  assert.match(lista.html, /pagina=3&amp;filtro=nao-lidas/);
  const opcoes = await tela({ ...busca, preferencias: '1' });
  assert.deepEqual(opcoes.consultas, [['site'], ['whatsapp']]);
  assert.match(opcoes.html, /href="\/minha-conta\/notificacoes\?pagina=2&amp;filtro=nao-lidas"/);
  assert.match(opcoes.html, /Radar no WhatsApp/);
});

test('falha na lista ou em um canal de avisos preserva as demais opções', async () => {
  const caixa = await tela({ filtro: 'nao-lidas' }, { falhas: ['lista'] });
  assert.match(caixa.html, /Não conseguimos carregar seus avisos/);
  assert.doesNotMatch(caixa.html, /Tudo lido|Marcar todas como lidas/);
  const opcoes = await tela({ preferencias: '1' }, { falhas: ['site'] });
  assert.match(opcoes.html, /Não conseguimos carregar suas preferências/);
  assert.match(opcoes.html, /Propostas nos meus pedidos/);
});

test('preferências do Radar identificam lembretes de prazo e indicações', async () => {
  const { d } = dados({ data: [] }, { data: ['vai_vencer', 'indicacao'] });
  const opcoes = await d.minhasPreferenciasAvisos();
  assert.deepEqual(opcoes.map(p => p.nome), ['Pedido perto de vencer', 'Indicação para meu pedido']);
  assert.ok(opcoes.every(p => p.explicacao));
});

test('preferências: o lembrete do número do dia só aparece com o programa ligado na região da pessoa', async () => {
  const preferencias = async ({ ligado, perfil = { data: [{ id: 'user_comprador', microrregiao_id: 'regiao-1' }], error: null }, tipos = ['premiado_lembrete', 'vai_vencer'] }) => {
    const pedidos = [];
    const consulta = { then: (r) => Promise.resolve({ data: [], error: null }).then(r) };
    for (const k of ['select', 'eq']) consulta[k] = () => consulta;
    const d = carregar('src/lib/dados/radar.ts', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },
      '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_comprador' }) }, '@/lib/dados/config': {},
      '@/lib/supabase/server': { createClient: async () => ({ from: () => consulta, rpc: async (nome, args) => {
        pedidos.push([nome, args?.p_chave, args?.p_microrregiao]);
        return nome === 'meu_perfil' ? perfil : args.p_chave === 'premiado.ligado' ? ligado : { data: tipos, error: null };
      } }) } });
    return { lista: (await d.minhasPreferenciasAvisos()).map((p) => [p.nome, p.explicacao]), pedidos };
  };
  const LEMBRETE = ['Número da sorte do dia', 'Nos dias de pegar número. Desligar vale para o sino e para o celular.'];
  const ligado = await preferencias({ ligado: { data: true, error: null } });
  assert.deepEqual(ligado.lista[0], LEMBRETE);
  assert.deepEqual(ligado.pedidos.at(-1), ['config_publica', 'premiado.ligado', 'regiao-1']);
  for (const caso of [{ ligado: { data: false, error: null } }, { ligado: { data: null, error: { message: 'Falha' } } }, { ligado: { data: true, error: null }, perfil: { data: null, error: { message: 'Falha' } } }, { ligado: { data: true, error: null }, perfil: { data: [], error: null } }]) {
    assert.deepEqual((await preferencias(caso)).lista.map(([nome]) => nome), ['Pedido perto de vencer'], JSON.stringify(caso)); // as outras continuam
  }
  assert.equal((await preferencias({ tipos: ['vai_vencer'] })).pedidos.length, 1); // sem o tipo na lista, nenhuma leitura a mais
});

test('preferências preservam o retorno a Configurações e separam os canais por abas', async () => {
  const { html } = await tela({ preferencias: '1', origem: 'configuracoes' });
  assert.match(html, /href="\/minha-conta\/privacidade"/);
  assert.equal(html.match(/role="tab"/g)?.length, 2);
  assert.match(html, /Avisos no site/);
  assert.match(html, /Radar no WhatsApp/);
  const externa = await tela({ preferencias: '1', origem: 'https://example.org' });
  assert.match(externa.html, /href="\/minha-conta\/notificacoes"/);
  assert.doesNotMatch(externa.html, /example.org/);
});
