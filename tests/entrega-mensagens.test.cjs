const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');
const turno = () => new Promise(resolve => setImmediate(resolve));

// Ações e relógio isolados. Os listeners, consultas e limpezas são os do componente real.
function aba(t) {
  const efeito = [], saida = [], intervalos = new Map(), prazos = new Map();
  const registrar = mapa => (fn, ms) => { mapa.set(fn, ms); return fn; };
  global.window = Object.assign(new EventTarget(), {
    setInterval: registrar(intervalos), clearInterval: f => intervalos.delete(f),
    setTimeout: registrar(prazos), clearTimeout: f => prazos.delete(f),
  });
  global.document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const fechar = () => { for (const fn of saida.splice(0)) fn?.(); };
  t.after(() => { fechar(); delete global.window; delete global.document; });
  const react = { ...require('react'),
    useEffect: fn => efeito.push(fn),
    useRef: current => ({ current }),
    useState: v => [v, () => {}],
    useTransition: () => [false, fn => fn()],
    useCallback: fn => fn,
  };
  const montar = async () => { for (const fn of efeito.splice(0)) saida.push(fn()); await turno(); };
  const passar = async ms => {
    for (const [fn, tempo] of Array.from(prazos)) if (tempo === ms) { prazos.delete(fn); fn(); }
    for (const [fn, tempo] of intervalos) if (tempo === ms) fn();
    await turno();
  };
  const visivel = async valor => {
    document.visibilityState = valor ? 'visible' : 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    await turno();
  };
  return { react, montar, fechar, passar, visivel };
}

const id = '79000000-0000-4000-a000-000000000001';
const recebida = { id:'79000000-0000-4000-a000-000000000002', lado:'loja', tipo:'texto', texto:'Chegou', criado_em:'2026-12-21T10:00:00Z' };
function abrir(tela, acoes, refresh = () => {}) {
  const { ConversaAberta } = carregar('src/components/conversas/conversa-aberta.tsx', {
    react: tela.react, 'next/navigation': { useRouter: () => ({ refresh }) },
    '@/components/ui/confirmar': { useConfirmar: () => () => false },
    '@/components/conversas/icone-conversas': { EVENTO_CONVERSAS: 'olaki:conversas' },
    '@/app/(conta)/conversas/actions': acoes,
  });
  ConversaAberta({ conversaId:id, papel:'cliente', mensagensIniciais:[recebida] });
  return tela.montar();
}

test('aba em segundo plano só confirma ao aparecer, repete leitura perdida e retoma a busca ao reconectar', async t => {
  const tela = aba(t), lidas = [];
  let buscas = 0, avisos = 0;
  window.addEventListener('olaki:conversas', () => avisos++);
  await tela.visivel(false);
  await abrir(tela, {
    marcarLida: async (...args) => { lidas.push(args); return {ok:lidas.length > 1}; },
    mensagensDepois: async () => { buscas++; return {ok:true,dados:[]}; },
  });
  assert.deepEqual(lidas, []);
  await tela.visivel(true);
  assert.deepEqual(lidas, [[id, recebida.id]]);
  assert.equal(avisos, 0);
  window.dispatchEvent(new Event('online'));
  await turno();
  assert.equal(buscas, 2);
  assert.deepEqual(lidas, [[id, recebida.id], [id, recebida.id]]);
  assert.equal(avisos, 1);
  await tela.passar(10000);
  assert.equal(lidas.length, 2);
  tela.fechar();
  window.dispatchEvent(new Event('online'));
  await turno();
  assert.equal(buscas, 3);
});

test('saída da conversa antes da resposta não marca a mensagem como recebida nem atualiza a próxima tela', async t => {
  const tela = aba(t), consulta = Promise.withResolvers();
  let leituras = 0, recargas = 0;
  await abrir(tela, {
    marcarLida: async () => { leituras++; return {ok:true}; },
    mensagensDepois: () => consulta.promise,
  }, () => recargas++);
  await tela.passar(10000);
  tela.fechar();
  consulta.resolve({ok:true,dados:[{...recebida,id:'nova'}]});
  await turno();
  assert.equal(leituras, 1);
  assert.equal(recargas, 0);
});

function contagem(tela, pagina, atualizar, lista) {
  const mocks = {
    react: tela.react, '@clerk/nextjs': { useClerk: () => ({}) },
    'next/navigation': { usePathname: () => pagina, useRouter: () => ({refresh:atualizar}) },
  };
  const { useContagem } = carregar('src/hooks/use-contagem.ts', mocks);
  if (lista) carregar('src/components/conversas/atualizar-lista.tsx', mocks).AtualizarListaConversas(lista);
  useContagem('/api/conversas/resumo','olaki:conversas','/conversas');
  return tela.montar();
}
test('a leitura durante uma consulta substitui o resultado antigo e a rede recuperada atualiza a contagem', async t => {
  const tela = aba(t), consulta = Promise.withResolvers(), pedidos = [];
  t.mock.method(global,'fetch',async (_,op) => {
    pedidos.push(op.signal);
    if (pedidos.length === 1) return consulta.promise;
    return Response.json({naoLidas:0});
  });
  await contagem(tela,'/busca',()=>assert.fail('não recarregar outra tela'));
  window.dispatchEvent(new Event('olaki:conversas'));
  await turno();
  assert.equal(pedidos.length, 2);
  assert.equal(pedidos[0].aborted, true);
  consulta.resolve(Response.json({naoLidas:1}));
  await turno();
  window.dispatchEvent(new Event('online'));
  await turno();
  assert.equal(pedidos.length, 3);
  tela.fechar();
  window.dispatchEvent(new Event('online'));
  assert.equal(pedidos.length, 3);
});
test('primeira mensagem recebida antes da primeira contagem atualiza a lista vazia pelo resumo do cabeçalho', async t => {
  const tela = aba(t);
  let atualizacoes = 0;
  const pedidos = t.mock.method(global,'fetch',async () => Response.json({naoLidas:1}));
  await contagem(tela,'/conversas',()=>atualizacoes++,{novas:0,vazia:true});
  assert.equal(atualizacoes,1);
  assert.equal(pedidos.mock.callCount(),1);
});
test('primeiro resumo após falha de rede já substitui a lista vazia sem outra rodada de consultas', async t => {
  const tela = aba(t);
  let atualizacoes = 0, semRede = true;
  const pedidos = t.mock.method(global,'fetch',async () => {
    if (semRede) throw Error('offline');
    return Response.json({naoLidas:1});
  });
  await contagem(tela,'/conversas',()=>atualizacoes++,{novas:0,vazia:true});
  assert.equal(atualizacoes,0);
  semRede = false;
  await tela.passar(15000);
  assert.equal(atualizacoes,1);
  assert.equal(pedidos.mock.callCount(),2);
});
test('a lista vazia acompanha a primeira mensagem sem recarregar a página enquanto não há novidade', async t => {
  const tela = aba(t);
  let atualizacoes = 0, naoLidas = 0;
  const pedidos = t.mock.method(global,'fetch',async () => Response.json({naoLidas}));
  await contagem(tela,'/conversas',()=>atualizacoes++,{novas:0,vazia:true});
  await tela.passar(15000);
  assert.equal(atualizacoes,0);
  naoLidas = 1;
  await tela.passar(15000);
  assert.equal(atualizacoes,1);
  assert.equal(pedidos.mock.callCount(),3);
  tela.fechar();
  await tela.passar(15000);
  assert.equal(pedidos.mock.callCount(),3);
});
test('na lista, outra mensagem da mesma conversa muda a prévia mesmo sem alterar o total', async t => {
  const tela = aba(t);
  let atualizacoes = 0, agora = 0;
  t.mock.method(Date,'now',()=>agora);
  t.mock.method(global,'fetch',async () => Response.json({naoLidas:1}));
  await contagem(tela,'/conversas',()=>atualizacoes++,{novas:1,vazia:false});
  assert.equal(atualizacoes, 0);
  for (let i=0; i<4; i++) { agora += 15000; await tela.passar(15000); }
  assert.equal(atualizacoes, 1);
  await tela.visivel(false);
  agora += 60000;
  await tela.passar(15000);
  assert.equal(atualizacoes, 1);
});

test('troca de sessão descarta o sino anterior e oculta os dados da outra conta até o retorno do servidor', async t => {
  const tela = aba(t);
  const sessao = { isLoaded:true, userId:'comprador', sessionId:'a' };
  let recargas = 0;
  const { SessaoMensagens, AvisosConta } = carregar('src/components/conta/avisos-conta.tsx', {
    react: tela.react, '@clerk/nextjs': { useAuth: () => sessao },
    'next/navigation': { useRouter: () => ({refresh:()=>recargas++}) },
    'next/dynamic': {default:()=>()=>null},
  });
  const conteudo = usuario => SessaoMensagens({ usuario, children:'mensagem' });
  const sino = () => AvisosConta({comConversas:true});
  assert.equal(conteudo('comprador').props.children, 'mensagem');
  const chave = sino().key;
  sessao.userId = 'lojista';
  sessao.sessionId = 'b';
  assert.notEqual(sino().key, chave);
  assert.equal(conteudo('comprador'), null);
  await tela.montar();
  assert.equal(recargas, 1);
  assert.equal(conteudo('lojista').props.children, 'mensagem');
  sessao.sessionId = null;
  sessao.userId = null;
  assert.equal(sino(), null);
  assert.equal(conteudo('lojista'), null);
});

test('prévia aberta tenta de novo ao reconectar e consulta novidades apenas na aba visível', async t => {
  const tela = aba(t);
  const pedidos = [];
  const { SinoAvisos } = carregar('src/components/conta/sino-avisos.tsx', { '@supabase/supabase-js': {}, 'next/cache': {}, '@clerk/nextjs/server': {},
    react: tela.react,
    'next/navigation': { usePathname:()=>'/busca' },
    '@clerk/nextjs': { useClerk:()=>({}) },
    '@/components/conta/botoes-aviso': {},
    '@/components/premiado/aviso-numeros': {},
    '@/hooks/use-contagem': {
      useContagem:()=>({total:1,falhou:false}),
      lerResumo:async (rota,signal)=>{
        pedidos.push({rota,signal});
        if (pedidos.length === 1) throw Error('offline');
        return Response.json({avisos:[]});
      },
    },
  }, { opcionais: ['@/components/conta/botoes-aviso'] });
  function achar(elemento) {
    if (elemento?.type?.name === 'ListaPrevia') return elemento;
    if (!elemento?.props) return;
    for (const filho of require('react').Children.toArray(elemento.props.children)) {
      const previa = achar(filho);
      if (previa) return previa;
    }
  }
  const [sino] = SinoAvisos().props.children;
  const previa = achar(sino.type(sino.props));
  previa.type(previa.props);
  await tela.montar();
  assert.equal(pedidos[0].rota, '/api/notificacoes/resumo?previa=1');
  window.dispatchEvent(new Event('online'));
  await turno();
  assert.equal(pedidos.length, 2);
  await tela.passar(60000);
  assert.equal(pedidos.length, 3);
  await tela.visivel(false);
  await tela.passar(60000);
  assert.equal(pedidos.length, 3);
  await tela.visivel(true);
  assert.equal(pedidos.length, 4);
  tela.fechar();
  assert.equal(pedidos.at(-1).signal.aborted, true);
  window.dispatchEvent(new Event('online'));
  await tela.passar(60000);
  assert.equal(pedidos.length, 4);
});
