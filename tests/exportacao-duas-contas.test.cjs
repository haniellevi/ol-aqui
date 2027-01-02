const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

// Duas contas comuns fictícias. Cada uma baixa os próprios dados; nenhuma recebe nada da outra
// que não seja o que a própria conversa já mostra (o outro lado de uma conversa em que ela está).
const ANA = 'user_ana_teste';
const BRUNO = 'user_bruno_teste';
const TERCEIRO = 'user_terceiro_teste';

const tabelasPadrao = () => ({
  perfis: [
    { id: ANA, nome: 'Ana Souza', whatsapp: '5589900000001', cidade: 'Corrente' },
    { id: BRUNO, nome: 'Bruno Lima', whatsapp: '5589900000002', cidade: 'Corrente' },
    { id: TERCEIRO, nome: 'Carla Dias', whatsapp: '5589900000003', cidade: 'Bom Jesus' },
  ],
  vitrines_lojas: [
    { id: 'loja-ana', dono_id: ANA, nome: 'Loja da Ana', whatsapp: '5589900000001' },
    { id: 'loja-bruno', dono_id: BRUNO, nome: 'Loja do Bruno', whatsapp: '5589900000002' },
  ],
  // c1: Ana conversa com a loja do Bruno. c2: Bruno conversa com a loja da Ana.
  // c3: uma terceira pessoa conversa com a loja do Bruno. Ana não participa de c3.
  conversas: [
    { id: 'c1', vitrine_id: 'loja-bruno', origem: 'anuncio', criado_em: '2026-12-20', ultima_msg_em: '2026-12-21', whatsapp_liberado_em: null, cliente_id: ANA },
    { id: 'c2', vitrine_id: 'loja-ana', origem: 'anuncio', criado_em: '2026-12-22', ultima_msg_em: '2026-12-23', whatsapp_liberado_em: null, cliente_id: BRUNO },
    { id: 'c3', vitrine_id: 'loja-bruno', origem: 'anuncio', criado_em: '2026-12-24', ultima_msg_em: '2026-12-24', whatsapp_liberado_em: null, cliente_id: TERCEIRO },
  ],
  conversa_mensagens: [
    { id: 1, conversa_id: 'c1', criado_em: '2026-12-20', lado: 'cliente', tipo: 'texto', texto: 'texto-ana-1', autor_id: ANA, anuncio_id: null, pedido_id: null, proposta_id: null },
    { id: 2, conversa_id: 'c1', criado_em: '2026-12-21', lado: 'loja', tipo: 'texto', texto: 'texto-bruno-1', autor_id: BRUNO, anuncio_id: null, pedido_id: null, proposta_id: null },
    { id: 3, conversa_id: 'c2', criado_em: '2026-12-22', lado: 'cliente', tipo: 'texto', texto: 'texto-bruno-2', autor_id: BRUNO, anuncio_id: null, pedido_id: null, proposta_id: null },
    { id: 4, conversa_id: 'c2', criado_em: '2026-12-23', lado: 'loja', tipo: 'texto', texto: 'texto-ana-2', autor_id: ANA, anuncio_id: null, pedido_id: null, proposta_id: null },
    { id: 5, conversa_id: 'c3', criado_em: '2026-12-24', lado: 'cliente', tipo: 'texto', texto: 'texto-terceiro-3', autor_id: TERCEIRO, anuncio_id: null, pedido_id: null, proposta_id: null },
  ],
  // Dados privados de cada conta (a Lia e os favoritos), que nunca devem sair para a outra.
  robo_conversas: [
    { id: 'lia-ana', usuario_id: ANA, titulo: 'Conversa da Ana com a Lia', criado_em: '2026-12-01', atualizado_em: '2026-12-01' },
    { id: 'lia-bruno', usuario_id: BRUNO, titulo: 'segredo-bruno-lia', criado_em: '2026-12-01', atualizado_em: '2026-12-01' },
  ],
  robo_mensagens: [
    { id: 10, conversa_id: 'lia-ana', usuario_id: ANA, papel: 'usuario', conteudo: { texto: 'pergunta-ana-lia' }, tipo: 'texto', criado_em: '2026-12-01' },
    { id: 11, conversa_id: 'lia-bruno', usuario_id: BRUNO, papel: 'usuario', conteudo: { texto: 'pergunta-bruno-lia' }, tipo: 'texto', criado_em: '2026-12-01' },
  ],
  favoritos: [
    { anuncio_id: 'anuncio-ana', usuario_id: ANA, criado_em: '2026-12-01' },
    { anuncio_id: 'anuncio-bruno-favorito', usuario_id: BRUNO, criado_em: '2026-12-01' },
  ],
  preferencias_avisos: [
    { usuario_id: ANA, tipo: 'conversas', canal: 'whatsapp', ligado: true, atualizado_em: '2026-12-01', consentido_em: '2026-12-01' },
    { usuario_id: BRUNO, tipo: 'conversas', canal: 'whatsapp', ligado: false, atualizado_em: '2026-12-01', consentido_em: null },
  ],
});

// Banco fictício: o banco real aplica a segurança por linha (RLS), que este teste não simula.
// Aqui o que se prova é que cada consulta da rota filtra pelo id de quem entrou.
function criarBanco(tabelas, usuario) {
  const consultas = [];
  const rpcs = {
    meu_perfil: () => ({ data: tabelas.perfis.filter((p) => p.id === usuario), error: null }),
    meus_contatos_vitrine: () => ({ data: tabelas.vitrines_lojas.find((v) => v.dono_id === usuario) ?? null, error: null }),
    meus_pedidos_verificacao_loja: () => ({ data: [], error: null }),
    conta_premiado: () => ({ data: { numeros: [] }, error: null }),   // tests/premiado-dados-pessoa.test.cjs
  };
  const bancoDe = (sessao) => ({
    rpc(nome) {
      const resposta = rpcs[nome]();
      return {
        async maybeSingle() { return { data: resposta.data, error: resposta.error }; },
        then(ok, falha) { return Promise.resolve(resposta).then(ok, falha); },
      };
    },
    from(tabela) {
      const c = { tabela, sessao, filtros: [], ordem: [], inicio: 0, fim: 499 };
      const q = {
        select(colunas) { c.colunas = colunas; return q; },
        eq(coluna, valor) { c.filtros.push(['eq', coluna, valor]); return q; },
        in(coluna, valores) { c.filtros.push(['in', coluna, valores]); return q; },
        order(coluna) { c.ordem.push(coluna); return q; },
        range(inicio, fim) { c.inicio = inicio; c.fim = fim; return q; },
        returns() { return q; },
        async maybeSingle() { const r = await q; return { ...r, data: r.data?.[0] ?? null }; },
        then(ok, falha) {
          consultas.push(c);
          const linhas = (tabelas[tabela] ?? []).filter((linha) => c.filtros.every(([tipo, coluna, valor]) => {
            const atual = coluna.split('.').reduce((o, k) => o?.[k], linha);
            return tipo === 'in' ? valor.includes(atual) : atual === valor;
          }));
          linhas.sort((a, b) => c.ordem.reduce((v, coluna) => v || String(a[coluna]).localeCompare(String(b[coluna])), 0));
          // Simula um servidor que devolve no máximo 2 linhas por vez: a paginação precisa continuar.
          return Promise.resolve({ data: linhas.slice(c.inicio, Math.min(c.fim + 1, c.inicio + 2)), error: null }).then(ok, falha);
        },
      };
      return q;
    },
  });
  return { bancoDe, consultas };
}

function exportar(usuario, tabelas = tabelasPadrao()) {
  const { bancoDe, consultas } = criarBanco(tabelas, usuario);
  const sessao = bancoDe('sessao');
  const admin = bancoDe('chave-de-servico');
  const rota = carregar('src/app/(conta)/minha-conta/privacidade/baixar/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId: usuario }) },
    '@/lib/supabase/server': { createClient: async () => sessao },
    '@/lib/supabase/admin': { supabaseAdmin: () => admin },
    '@/lib/conta-exclusao': { contaEmExclusao: async () => false },
    '@/lib/formato': { SITE: 'olaki.test' },
  });
  return { get: rota.GET, consultas };
}

const textoDaConta = (dados) => JSON.stringify(dados);

test('conta comum: o arquivo traz só as conversas em que ela está e as mensagens delas', async () => {
  const r = await exportar(ANA).get();
  assert.equal(r.status, 200);
  const dados = await r.json();
  assert.deepEqual(dados.conversas_com_lojas.map((c) => c.id).sort(), ['c1', 'c2']);
  const porId = Object.fromEntries(dados.conversas_com_lojas.map((c) => [c.id, c]));
  assert.deepEqual(porId.c1.mensagens.map((m) => m.texto), ['texto-ana-1', 'texto-bruno-1']);
  assert.deepEqual(porId.c2.mensagens.map((m) => m.texto), ['texto-bruno-2', 'texto-ana-2']);
  assert.equal(porId.c1.eu_sou, 'cliente');
  assert.equal(porId.c2.eu_sou, 'loja');
});

test('conta comum: não recebe conversa de terceiros, nem o texto delas, nem o id da outra conta', async () => {
  const texto = textoDaConta(await (await exportar(ANA).get()).json());
  assert.doesNotMatch(texto, /texto-terceiro-3/);
  assert.doesNotMatch(texto, /"c3"/);
  assert.doesNotMatch(texto, /user_bruno_teste|user_terceiro_teste/);
  assert.doesNotMatch(texto, /5589900000002|5589900000003/);
});

test('conta comum: não recebe a conversa com a Lia, os favoritos nem os avisos da outra conta', async () => {
  const dados = await (await exportar(ANA).get()).json();
  assert.deepEqual(dados.conversas_com_o_aki.map((c) => c.id), ['lia-ana']);
  assert.deepEqual(dados.conversas_com_o_aki[0].robo_mensagens.map((m) => m.id), [10]);
  assert.deepEqual(dados.favoritos.map((f) => f.anuncio_id), ['anuncio-ana']);
  assert.deepEqual(dados.preferencias_de_avisos.map((p) => p.tipo), ['conversas']);
  assert.equal(dados.preferencias_de_avisos[0].consentido_em, '2026-12-01');
  const texto = textoDaConta(dados);
  assert.doesNotMatch(texto, /segredo-bruno-lia|pergunta-bruno-lia|anuncio-bruno-favorito/);
});

test('o mesmo vale para a outra conta: quem entra vê só o que é dela', async () => {
  const dados = await (await exportar(BRUNO).get()).json();
  // Bruno está em c1 e c2 (as mensagens da Ana nelas são o outro lado) e é a loja de c3.
  assert.deepEqual(dados.conversas_com_lojas.map((c) => c.id).sort(), ['c1', 'c2', 'c3']);
  assert.deepEqual(dados.conversas_com_o_aki.map((c) => c.id), ['lia-bruno']);
  assert.deepEqual(dados.favoritos.map((f) => f.anuncio_id), ['anuncio-bruno-favorito']);
  const texto = textoDaConta(dados);
  assert.doesNotMatch(texto, /pergunta-ana-lia|lia-ana|anuncio-ana\b/);
  assert.doesNotMatch(texto, /user_ana_teste|5589900000001/);
  assert.equal(dados.preferencias_de_avisos[0].consentido_em, null);
});

test('terceira pessoa: vê só a própria conversa, sem nenhum texto das contas Ana e Bruno', async () => {
  const dados = await (await exportar(TERCEIRO).get()).json();
  assert.deepEqual(dados.conversas_com_lojas.map((c) => c.id), ['c3']);
  assert.deepEqual(dados.conversas_com_lojas[0].mensagens.map((m) => m.texto), ['texto-terceiro-3']);
  assert.doesNotMatch(textoDaConta(dados), /texto-ana|texto-bruno|segredo-bruno-lia|user_ana_teste/);
});

test('a paginação segue até o fim sem repetir nem pular mensagens', async () => {
  const tabelas = tabelasPadrao();
  for (let i = 0; i < 5; i++) {
    tabelas.conversa_mensagens.push({ id: 100 + i, conversa_id: 'c1', criado_em: '2026-12-25', lado: 'cliente', tipo: 'texto', texto: `extra-${i}`, autor_id: ANA, anuncio_id: null, pedido_id: null, proposta_id: null });
  }
  const a = exportar(ANA, tabelas);
  const dados = await (await a.get()).json();
  const c1 = dados.conversas_com_lojas.find((c) => c.id === 'c1');
  assert.equal(c1.mensagens.length, 7);
  assert.equal(new Set(c1.mensagens.map((m) => m.id)).size, 7);
  const paginas = a.consultas.filter((c) => c.tabela === 'conversa_mensagens').map((c) => c.inicio);
  assert.ok(paginas.length > 1);
});
