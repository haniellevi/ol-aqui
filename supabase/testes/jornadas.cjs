// Só jornadas.py cria a API local. A aplicação usa o SDK e as permissões de cada conta.
const assert = require('node:assert/strict');
const { createHmac, randomUUID } = require('node:crypto');
const http = require('node:http');
const { carregar } = require('../../tests/carregar.cjs');

const origem = 'https://abc.supabase.co';
const socketPath = process.env.QA_SOCKET;
assert.ok(socketPath && process.env.QA_CHAVE, 'Execute npm run test:jornadas');
process.env.NEXT_PUBLIC_SUPABASE_URL = origem;
process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'local';
const bloqueadas = [];

// O socket só existe durante o teste. Nada sai para Clerk, WhatsApp, Asaas ou Storage.
global.fetch = async (url, init) => {
  const req = new Request(url, init);
  const u = new URL(req.url);
  if (u.origin !== origem || !u.pathname.startsWith('/rest/v1/')) {
    bloqueadas.push(u.pathname);
    throw Error('Destino externo ao ensaio');
  }
  const body = Buffer.from(await req.arrayBuffer());
  const headers = Object.fromEntries(req.headers);
  if (headers.authorization === 'Bearer local') delete headers.authorization;
  return new Promise((resolve, reject) => {
    const envio = http.request({ socketPath, path: u.pathname.slice(8) + u.search, method: req.method, headers }, res => {
      const partes = [];
      res.on('data', parte => partes.push(parte));
      res.on('end', () => {
        const dados = Buffer.concat(partes);
        resolve(new Response(dados.length ? dados : null, { status: res.statusCode, headers: res.headers }));
      });
    });
    envio.on('error', reject);
    envio.setTimeout(10000, () => envio.destroy(Error('Sem resposta da API local')));
    envio.end(body);
  });
};

function sessao(id) {
  const codificar = valor => Buffer.from(JSON.stringify(valor)).toString('base64url');
  const payload = { sub: id, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 300 };
  const base = codificar({ alg: 'HS256', typ: 'JWT' }) + '.' + codificar(payload);
  return base + '.' + createHmac('sha256', process.env.QA_CHAVE).update(base).digest('base64url');
}

class Navegacao extends Error {}
async function destino(promessa) {
  try {
    const retorno = await promessa;
    assert.fail('Não redirecionou: ' + JSON.stringify(retorno));
  } catch (e) {
    if (!(e instanceof Navegacao)) throw e;
    return e.message;
  }
}
function form(campos) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

function usuario(papel) {
  const id = papel ? 'user_qa' + papel : null;
  const jar = new Map();
  const mocks = {
    '@clerk/nextjs/server': {
      auth: async () => ({ userId: id, getToken: async () => id ? sessao(id) : null }),
      currentUser: async () => id ? { id } : null,
    },
    '@/lib/perfil': { garantirPerfil: async () => {}, sincronizarPerfil: async () => {} },
    'next/headers': {
      headers: async () => new Headers(),
      cookies: async () => ({ get: k => jar.get(k), set: (k, value) => jar.set(k, { value }), delete: k => jar.delete(k) }),
    },
    'next/cache': { revalidatePath() {}, revalidateTag() {}, unstable_cache: f => f },
    'next/navigation': {
      redirect: rota => { throw new Navegacao(rota); },
      notFound: () => { throw new Navegacao('404'); },
      unstable_rethrow: e => { if (e instanceof Navegacao) throw e; },
    },
  };
  const modulos = new Map();
  function ler(modulo) {
    if (!modulos.has(modulo)) modulos.set(modulo, carregar('src/' + modulo + '.ts', mocks));
    return modulos.get(modulo);
  }
  return { id, ler, acao: caminho => ler('app/' + caminho + '/actions'), banco: ler('lib/supabase/server').createClient };
}

async function resultado(consulta) {
  const { data, error } = await consulta;
  assert.ifError(error);
  return data;
}
function ok(valor) {
  assert.equal(valor?.ok, true, JSON.stringify(valor));
  return valor.dados;
}

async function publicar(pessoa, id, titulo, lojaId, donoId, categoriaId) {
  const editar = pessoa.acao('(conta)/anunciar');
  const novo = await editar.novoRascunho({ chave: id, iniciarFotos: lojaId });
  assert.equal(novo?.ok, id, JSON.stringify(novo));
  assert.equal((await editar.novoRascunho({ chave: id, iniciarFotos: lojaId })).ok, id);
  const foto = origem + '/storage/v1/object/public/anuncios/' + donoId + '/' + id + '/1.webp';
  ok(await editar.salvarFotos(id, [foto], []));
  await destino(editar.salvarCategoria(null, form({ id, categoria_id: categoriaId })));
  await destino(editar.salvarDetalhes(null, form({
    id, categoria_id: categoriaId, titulo, descricao: 'Sofá azul de dois lugares com almofadas.', attr_estado: 'Usado',
  })));
  await destino(editar.salvarPreco(null, form({ id, preco: '950,50' })));
  await destino(editar.salvarLocal(null, form({ id, cidade: 'Corrente', bairro: 'Centro' })));
  return destino(editar.publicarAnuncio(null, form({ id })));
}

async function testar() {
  const [comprador, vendedor, gerente, admin, visitante] =
    ['comprador', 'vendedor', 'gerente', 'admin', null].map(usuario);
  for (const pessoa of [comprador, vendedor, gerente, admin]) {
    const db = await pessoa.banco();
    const perfil = await resultado(db.rpc('meu_perfil').single());
    assert.equal(perfil.id, pessoa.id);
    const pendentes = await resultado(db.rpc('termos_pendentes'));
    assert.ok(pendentes.length, 'O ensaio precisa de um documento vigente para aceitar');
    const termos = pessoa.acao('(publico)/termos');
    const versoes = pendentes.map(t => t.id);
    const contaAnterior = pessoa === comprador ? vendedor.id : comprador.id;
    assert.equal((await termos.aceitarTermos(versoes, contaAnterior)).ok, false);
    assert.deepEqual(await resultado(db.rpc('termos_pendentes')), pendentes);
    ok(await termos.aceitarTermos(versoes, pessoa.id));
    ok(await termos.aceitarTermos(versoes, pessoa.id));
    assert.deepEqual(await resultado(db.rpc('termos_pendentes')), []);
  }
  assert.equal((await admin.ler('lib/admin/equipe').exigirTela('moderacao')).papel, 'administrador');
  for (const pessoa of [comprador, vendedor, gerente]) {
    assert.equal(await destino(pessoa.ler('lib/admin/equipe').exigirTela('moderacao')), '404');
  }
  console.log('PASS: quatro perfis distintos, termos e acesso exclusivo ao painel');
  const cadastro = await vendedor.acao('(conta)/quero-vender').criarLoja(null, form({
    nome_loja: 'Móveis do ensaio', slug: 'moveis-do-ensaio', cidade: 'Corrente', whatsapp: '89999999002',
  }));
  assert.equal(cadastro?.feito?.slug, 'moveis-do-ensaio', JSON.stringify(cadastro));
  const [loja] = await vendedor.ler('lib/dados/loja-ativa').lojasQueCuido();
  assert.ok(loja?.dono);
  const equipe = vendedor.acao('(conta)/minha-conta/lojas');
  const convite = await equipe.convidarGerente(loja.id, null, form({ whatsapp: '89999999003' }));
  assert.ok(convite?.link, JSON.stringify(convite));
  const codigo = new URL(convite.link, origem).searchParams.get('codigo');
  assert.match(await comprador.acao('convite-loja').aceitarConviteGerente(codigo), /outro WhatsApp/);
  assert.deepEqual(await comprador.ler('lib/dados/loja-ativa').lojasQueCuido(), []);
  const lojas = gerente.ler('lib/dados/loja-ativa');
  const pessoal = await gerente.acao('(conta)/quero-vender').criarLoja(null, form({
    nome_loja: 'Loja pessoal de teste', slug: 'pessoal-do-ensaio', cidade: 'Corrente', whatsapp: '89999999003',
  }));
  assert.equal(pessoal?.feito?.slug, 'pessoal-do-ensaio', JSON.stringify(pessoal));
  const propria = await lojas.lojaEscolhida();
  assert.ok(propria.dono);
  assert.equal(await destino(gerente.acao('convite-loja').aceitarConviteGerente(codigo)), '/minha-conta/lojas/' + loja.id);
  const atribuida = await lojas.lojaEscolhida();
  assert.equal(atribuida?.id, loja.id);
  assert.equal(atribuida.dono, false);
  assert.equal(atribuida.responsavel, 'Teste vendedor');
  console.log('PASS: loja criada, convite recusado a terceiro e gerente vinculado ao titular');
  const db = await vendedor.banco();
  const minhaLoja = gerente.acao('(conta)/minha-conta/loja');
  const formulario = form({
    vitrine_id: loja.id, cidade: 'Corrente', bairro: 'Centro', logo_url: '',
    nome: 'Tentativa de outro nome', whatsapp: '89999999003',
  });
  ok(await minhaLoja.salvarLoja(null, formulario));
  const cadastroAtual = (cliente, id) => resultado(cliente.from('vitrines_lojas').select('nome, bairro').eq('id', id).single());
  assert.deepEqual(await cadastroAtual(db, loja.id), { nome: loja.nome, bairro: 'Centro' });
  const gerencia = await gerente.banco();
  const original = await cadastroAtual(gerencia, propria.id);
  const trocar = loja => destino(gerente.acao('(conta)/_loja').escolherLoja(form({ loja, voltar: '/minha-conta/loja' })));
  assert.equal(await trocar(propria.id), '/minha-conta/loja');
  formulario.set('bairro', 'Outro bairro');
  assert.equal((await minhaLoja.salvarLoja(null, formulario)).erro, lojas.LOJA_MUDOU);
  assert.deepEqual(await cadastroAtual(gerencia, propria.id), original);
  assert.equal(await trocar(loja.id), '/minha-conta/loja');
  assert.equal((await cadastroAtual(db, loja.id)).bairro, 'Centro');
  console.log('PASS: duas lojas, edição permitida de bairro, nome preservado e formulário de outra loja recusado');
  const categoria = await resultado(db.from('categorias').select('id').eq('slug', 'sofas-e-poltronas').single());
  const id = randomUUID();
  assert.match(await publicar(gerente, id, 'Sofá azul avaliacaolocal', loja.id, vendedor.id, categoria.id), /status=analise/);
  console.log('PASS: anúncio do gerente com foto, categoria, preço e cidade entrou em análise');
  const busca = visitante.ler('lib/dados/anuncios');
  const filtros = { q: 'Sofá azul', regiao: 'corrente-pi', cidade: 'Corrente', categoria: 'sofas-e-poltronas' };
  assert.equal((await busca.buscarAnuncios(filtros)).total, 0);
  assert.equal(await busca.anuncioPublico(id), null);
  const moderar = admin.acao('admin/moderacao');
  const painel = await admin.banco();
  const lerAnuncio = () => resultado(painel.from('anuncios').select('status, atualizado_em').eq('id', id).single());
  const analise = await lerAnuncio();
  assert.equal(analise.status, 'em_analise');
  const aprovar = atualizado => destino(moderar.decidirAnuncio('aprovar', form({ id, atualizado })));
  assert.match(decodeURIComponent(await aprovar('2020-01-01T00:00:00.000Z')), /falha=O anúncio mudou/);
  assert.equal((await lerAnuncio()).status, 'em_analise');
  assert.match(await aprovar(analise.atualizado_em), /aviso=/);
  assert.equal((await lerAnuncio()).status, 'ativo');
  const avisosLoja = await vendedor.ler('lib/dados/radar').minhasNotificacoes();
  assert.ok(avisosLoja.avisos.some(a => a.tipo === 'anuncio_equipe'));
  console.log('PASS: anúncio retido fora da busca, versão antiga recusada, aprovação e aviso ao titular');
  const secoes = gerente.ler('app/(conta)/minha-conta/loja/vitrine-actions');
  const secao = ok(await secoes.criarSecao('Sofás da semana', loja.id));
  assert.equal(ok(await secoes.definirProdutosSecao(secao, [id], loja.id)), 1);
  const produtos = () => resultado(db.from('loja_secao_anuncios').select('anuncio_id').eq('secao_id', secao));
  assert.deepEqual(await produtos(), [{ anuncio_id: id }]);
  ok(await secoes.fixarNaLoja(id, true, loja.id));
  const fixado = async () => (await resultado(db.from('anuncios').select('fixado_na_loja').eq('id', id).single())).fixado_na_loja;
  assert.equal(await fixado(), 1);
  const incompleta = await secoes.definirProdutosSecao(secao, null, loja.id);
  const aposFalha = await produtos();
  await trocar(propria.id);
  const antiga = await secoes.definirProdutosSecao(secao, [], loja.id);
  assert.equal((await secoes.fixarNaLoja(id, false, loja.id)).ok, false);
  assert.equal(await fixado(), 1);
  await trocar(loja.id);
  assert.deepEqual({ incompleta: incompleta.ok, aposFalha, antiga: antiga.ok },
    { incompleta: false, aposFalha: [{ anuncio_id: id }], antiga: false });
  assert.deepEqual(await produtos(), [{ anuncio_id: id }]);
  assert.equal(ok(await secoes.definirProdutosSecao(secao, [], loja.id)), 0);
  assert.deepEqual(await produtos(), []);
  ok(await secoes.fixarNaLoja(id, false, loja.id));
  assert.equal(await fixado(), null);
  console.log('PASS: envio incompleto e troca de loja preservam os produtos da seção');
  const vitrine = await busca.buscarAnuncios(filtros);
  assert.equal(vitrine.total, 1);
  assert.equal(vitrine.anuncios[0].id, id);
  assert.equal((await busca.anuncioPublico(id)).preco_centavos, 95050);
  const anuncio = comprador.acao('(anuncio-publico)/anuncio/[idslug]');
  assert.equal(ok(await anuncio.alternarFavorito(id, true)).favorito, true);
  const favoritos = comprador.ler('lib/dados/favoritos');
  assert.equal((await favoritos.meusFavoritos()).itens[0].anuncio.id, id);
  assert.equal((await vendedor.ler('lib/dados/favoritos').meusFavoritos()).total, 0);
  console.log('PASS: busca pública com filtros, detalhe e favorito privado do comprador');
  const cliente = comprador.acao('(conta)/conversas');
  const lojista = vendedor.acao('(conta)/conversas');
  const conversa = ok(await cliente.abrirConversaAnuncio(id)).id;
  assert.equal(ok(await cliente.abrirConversaAnuncio(id)).id, conversa);
  const pergunta = ok(await cliente.enviarMensagem(conversa, 'Ainda tem o sofá azul?'));
  const mensagens = ok(await lojista.mensagensDepois(conversa, null));
  assert.equal(mensagens.filter(m => m.tipo === 'anuncio').length, 1);
  const caminho = mensagens.find(m => m.tipo === 'anuncio').anuncio_link;
  assert.match(caminho, /^\/anuncio\//);
  assert.ok(comprador.ler('lib/formato').ehSlugAnuncio(caminho.slice('/anuncio/'.length)));
  assert.equal(mensagens.at(-1).id, pergunta.id);
  const naoLidas = async pessoa => (await pessoa.ler('lib/dados/conversas').minhasConversas()).find(c => c.id === conversa).nao_lidas;
  const complemento = ok(await cliente.enviarMensagem(conversa, 'Tem outra cor?'));
  assert.equal((await admin.acao('(conta)/conversas').marcarLida(conversa, complemento.id)).ok, false);
  assert.equal((await lojista.marcarLida(conversa, randomUUID())).ok, false);
  assert.equal(await naoLidas(vendedor), 2);
  ok(await lojista.marcarLida(conversa, pergunta.id));
  assert.equal(await naoLidas(vendedor), 1);
  ok(await gerente.acao('(conta)/conversas').marcarLida(conversa, complemento.id));
  ok(await lojista.marcarLida(conversa, pergunta.id));
  assert.equal(await naoLidas(vendedor), 0);
  const resposta = ok(await lojista.enviarMensagem(conversa, 'Sim, está disponível.'));
  const novas = ok(await cliente.mensagensDepois(conversa, mensagens.at(-1).criado_em));
  assert.deepEqual(novas.map(m => m.id), [complemento.id, resposta.id]);
  const segunda = ok(await lojista.enviarMensagem(conversa, 'Também tem em verde.'));
  ok(await cliente.marcarLida(conversa, resposta.id));
  assert.equal(await naoLidas(comprador), 1);
  assert.equal(await comprador.ler('lib/dados/conversas').conversasNaoLidas(), 1);
  ok(await cliente.marcarLida(conversa, segunda.id));
  ok(await cliente.marcarLida(conversa, resposta.id));
  assert.equal(await naoLidas(comprador), 0);
  assert.equal(await comprador.ler('lib/dados/conversas').conversasNaoLidas(), 0);
  ok(await cliente.bloquear(conversa, true));
  assert.equal((await cliente.bloquear(conversa, null)).ok, false);
  assert.match((await lojista.enviarMensagem(conversa, 'Tentativa após bloqueio')).erro.mensagem, /bloquead/i);
  ok(await cliente.bloquear(conversa, false));
  assert.equal(ok(await cliente.mensagensDepois(conversa, null)).length, mensagens.length + 3);
  console.log('PASS: cartão único, leitura limitada à mensagem exibida, gerente, contagem, bloqueio e desbloqueio');
  ok(await anuncio.denunciarAnuncio(null, form({ anuncio_id: id, motivo: 'outro', detalhes: 'Conferência do catálogo local' })));
  const denuncia = await resultado(painel.from('denuncias').select('id').eq('alvo_id', id).eq('status','aberta').single());
  assert.match(await destino(moderar.resolverDenuncia('nao', form({ id: denuncia.id }))), /aviso=/);
  assert.equal((await lerAnuncio()).status, 'ativo');
  assert.deepEqual(await resultado(painel.from('denuncias').select('id').eq('alvo_id', id).eq('status','aberta')), []);
  console.log('PASS: denúncia do comprador resolvida pelo administrador sem retirar o anúncio');
  const radar = comprador.acao('radar');
  const vendas = vendedor.acao('radar');
  const prazo = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
  const acesso = await admin.acao('admin/lojas').darCortesiaRadar(loja.id, prazo, 'Piloto fictício isolado');
  assert.ok(acesso?.ok, JSON.stringify(acesso));
  const pedido = {
    chaveEnvio: randomUUID(), titulo: 'Procuro sofá azul com almofadas', categoriaId: categoria.id, cidade: 'Corrente',
    modo: 'propostas_prazo', prazoHoras: 72, visibilidade: 'lojas', precoMax: '1200,00',
  };
  const enviado = await radar.criarPedido(pedido);
  ok(enviado);
  assert.equal((await radar.criarPedido(pedido)).id, enviado.id);
  const oferta = { pedidoId: enviado.id, anuncioId: id, preco: '890,50', mensagem: 'Entregamos no centro' };
  const proposta = await vendas.enviarProposta(oferta);
  ok(proposta);
  assert.equal(proposta.modo, 'propostas_prazo');
  assert.equal(proposta.linkWhatsapp, undefined);
  const doCliente = comprador.ler('lib/dados/radar');
  const propostas = await doCliente.propostasDoPedido(enviado.id);
  assert.equal(propostas.length, 1);
  assert.equal(propostas[0].anuncio_id, id);
  assert.equal(propostas[0].preco_centavos, 89050);
  const aviso = (await doCliente.minhasNotificacoes()).avisos.find(a => a.tipo === 'proposta_nova');
  assert.ok(aviso);
  const leitura = await comprador.acao('(conta)/minha-conta/notificacoes').abrirAviso(aviso.id);
  ok(leitura);
  assert.equal(leitura.destino, '/radar/pedido/' + enviado.id);
  assert.ok((await doCliente.minhasNotificacoes()).avisos.find(a => a.id === aviso.id)?.lida_em);
  const escolha = await radar.escolherProposta(propostas[0].id);
  ok(escolha);
  assert.equal(new URL(escolha.linkWhatsapp).pathname, '/5589999999002');
  ok(await radar.fecharPedido(enviado.id, 'resolvido'));
  assert.equal((await doCliente.pedidoRadar(enviado.id)).situacao, 'fechado');
  console.log('PASS: Radar com cortesia local, pedido sem duplicação, proposta, notificação, escolha e encerramento');

  const gestao = vendedor.acao('(conta)/minha-conta/anuncios');
  const desvincular = await resultado(db.rpc('equipe_minha_loja', { p_loja: loja.id }));
  assert.ok((await equipe.revogarGerente(loja.id, desvincular[0].id)).ok);
  assert.equal((await lojas.lojasQueCuido()).some(l => l.id === loja.id), false);
  assert.equal((await lojas.lojaEscolhida()).id, propria.id);
  assert.equal((await minhaLoja.salvarLoja(null, formulario)).erro, lojas.LOJA_MUDOU);
  assert.deepEqual(await cadastroAtual(gerencia, propria.id), original);
  assert.equal(await trocar(loja.id), '/minha-conta/lojas?indisponivel=1');
  assert.equal((await gerente.acao('(conta)/minha-conta/anuncios').pausarAnuncio(id)).ok, false);
  assert.equal((await lerAnuncio()).status, 'ativo');
  assert.equal(ok(await gestao.marcarVendido(id, true)), 'vendido');
  assert.equal((await busca.buscarAnuncios(filtros)).total, 0);
  assert.equal((await favoritos.meusFavoritos()).itens[0].situacao, 'vendido');
  ok(await comprador.acao('(conta)/minha-conta/favoritos').removerFavorito(id));
  assert.equal((await favoritos.meusFavoritos()).total, 0);
  console.log('PASS: vínculo revogado, edição negada, venda encerrada e favorito removido');
  const catalogo = vendedor.ler('lib/dados/anuncios');
  assert.deepEqual((await catalogo.anunciosDaLoja(['vendido'], 1, 10)).map(a => a.id), [id]);
  const segundo = randomUUID();
  assert.equal(await publicar(vendedor, segundo, 'Sofá azul de dois lugares', loja.id, vendedor.id, categoria.id),
    '/anunciar/pronto?id=' + segundo);
  assert.equal((await catalogo.contagensDaLoja()).get('ativo'), 1);
  assert.equal((await busca.buscarAnuncios(filtros)).anuncios[0].id, segundo);
  assert.equal(ok(await gestao.pausarAnuncio(segundo)), 'pausado');
  assert.equal((await busca.buscarAnuncios(filtros)).total, 0);
  assert.equal(ok(await gestao.reativarAnuncio(segundo)), 'ativo');
  assert.equal(ok(await gestao.moverParaLixeira(segundo)), 'excluido');
  assert.equal(await busca.anuncioPublico(segundo), null);
  assert.equal(ok(await gestao.restaurarAnuncio(segundo)), 'pausado');
  assert.equal((await busca.buscarAnuncios(filtros)).total, 0);
  assert.equal(ok(await gestao.reativarAnuncio(segundo)), 'ativo');
  assert.equal((await busca.buscarAnuncios(filtros)).total, 1);
  console.log('PASS: vendedor publicou, pausou, reativou, retirou e restaurou sem publicar automaticamente');
  const terceiro = randomUUID();
  assert.match(await publicar(vendedor, terceiro, 'Sofá verde avaliacaolocal', loja.id, vendedor.id, categoria.id), /status=analise/);
  const versao = await resultado(painel.from('anuncios').select('atualizado_em').eq('id', terceiro).single());
  const recusar = motivo => destino(moderar.decidirAnuncio('recusar', form({ id: terceiro, atualizado: versao.atualizado_em, motivo })));
  assert.match(await recusar(''), /falha=/);
  assert.equal(await catalogo.statusDaLoja(terceiro), 'em_analise');
  assert.match(await recusar('Revise a descrição da oferta.'), /aviso=/);
  assert.equal(await catalogo.statusDaLoja(terceiro), 'pausado');
  assert.equal(ok(await gestao.reativarAnuncio(terceiro)), 'em_analise');
  assert.equal(await busca.anuncioPublico(terceiro), null);
  console.log('PASS: recusa exige motivo e reenvio depende de nova revisão');
  assert.deepEqual(bloqueadas, []);
}

testar().catch(erro => { console.error(erro); process.exitCode = 1; });
