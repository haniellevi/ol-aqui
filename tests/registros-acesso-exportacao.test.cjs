const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { carregar } = require('./carregar.cjs');

const raiz = path.join(__dirname, '..');
const lerFonte = (arquivo) => fs.readFileSync(path.join(raiz, arquivo), 'utf8');

// Banco de mentira: cada tabela é uma lista de linhas. Aceita eq, in, range e maybeSingle, como o site usa.
function fabricaBanco(tabelas, erros = {}) {
  const lidas = [];
  function resolver(q, unica) {
    if (erros[q.nome]) return Promise.resolve({ data: null, error: { message: 'falha fictícia' } });
    let linhas = (tabelas[q.nome] ?? []).filter((linha) => q.filtros.every(([tipo, coluna, valor]) =>
      tipo === 'eq' ? linha[coluna] === valor : valor.includes(linha[coluna])));
    if (q.faixa) linhas = linhas.slice(q.faixa[0], q.faixa[1] + 1);
    // Devolve só as colunas pedidas (como o banco), para o teste pegar coluna a mais, como bytes de documento.
    const pedidas = q.colunas && !/[()!*]/.test(q.colunas) ? q.colunas.split(',').map((c) => c.trim()) : null;
    if (pedidas) linhas = linhas.map((linha) => Object.fromEntries(pedidas.filter((c) => c in linha).map((c) => [c, linha[c]])));
    return Promise.resolve({ data: unica ? (linhas[0] ?? null) : linhas, error: null });
  }
  return {
    lidas,
    // A função do selo devolve os pedidos da conta sem os bytes, como a do banco. A do Premiado tem teste próprio.
    rpc(nome, args) {
      lidas.push({ nome: `rpc:${nome}`, filtros: [['eq', 'perfil_id', args?.p_perfil]], faixa: null });
      if (erros[nome]) return Promise.resolve({ data: null, error: { message: 'falha fictícia' } });
      if (nome === 'conta_premiado') return Promise.resolve({ data: { numeros: [] }, error: null });
      if (nome !== 'conta_pedidos_selo') return Promise.resolve({ data: null, error: { message: 'função desconhecida' } });
      const linhas = (tabelas.verificacoes_loja ?? []).filter((l) => l.perfil_id === args.p_perfil)
        .map((l) => ({ id: l.id, titular: l.titular, status: l.status, motivo: l.motivo, criado_em: l.criado_em,
          decidido_em: l.decidido_em, cnpj: l.cnpj, nome_completo: l.nome_completo, nascimento: l.nascimento, documentos_guardados: 0 }));
      return Promise.resolve({ data: linhas, error: null });
    },
    from(nome) {
      const q = { nome, filtros: [], faixa: null };
      const encadeado = {
        select: (colunas) => { q.colunas = colunas; return encadeado; },
        eq: (coluna, valor) => { q.filtros.push(['eq', coluna, valor]); return encadeado; },
        in: (coluna, valores) => { q.filtros.push(['in', coluna, valores]); return encadeado; },
        not: () => encadeado,
        order: () => encadeado,
        returns: () => encadeado,
        range: (inicio, fim) => { q.faixa = [inicio, fim]; return encadeado; },
        maybeSingle: () => { lidas.push(q); return resolver(q, true); },
        then: (ok, falha) => { lidas.push(q); return resolver(q, false).then(ok, falha); },
      };
      return encadeado;
    },
  };
}

const dadosDoBanco = () => ({
  perfis: [
    { id: 'user_lixeira', nome: 'Ana Maria Souza', whatsapp: '86999990000' },
    { id: 'user_outra', nome: 'Bruno Lima', whatsapp: '86977776666' },
  ],
  vitrines_lojas: [
    { id: 'v1', dono_id: 'user_lixeira', nome: 'Loja da Ana', whatsapp: '86988887777', instagram: 'ana.loja' },
    { id: 'v2', dono_id: 'user_outra', nome: 'Mercado do Bruno', whatsapp: '86977776666', instagram: null },
  ],
  conversas: [
    { id: 'c1', cliente_id: 'user_lixeira', vitrine_id: 'v2', origem: 'anuncio', criado_em: '2026-12-01', ultima_msg_em: '2026-12-02', whatsapp_liberado_em: null },
    { id: 'c2', cliente_id: 'user_outra', vitrine_id: 'v1', origem: 'anuncio', criado_em: '2026-12-03', ultima_msg_em: '2026-12-04', whatsapp_liberado_em: null },
  ],
  conversa_mensagens: [
    { id: 'm1', conversa_id: 'c1', autor_id: 'user_lixeira', lado: 'cliente', tipo: 'texto', texto: 'Oi, tem disponível?', criado_em: '2026-12-01' },
    { id: 'm2', conversa_id: 'c1', autor_id: 'user_outra', lado: 'loja', tipo: 'texto', texto: 'Sim. Me chama no 86 99999-1234', criado_em: '2026-12-02' },
    { id: 'm3', conversa_id: 'c2', autor_id: 'user_outra', lado: 'cliente', tipo: 'texto', texto: 'Oi, sou o Bruno', criado_em: '2026-12-03' },
  ],
  verificacoes_loja: [
    { id: 'vl1', perfil_id: 'user_lixeira', titular: 'pf', status: 'equipe', motivo: null, criado_em: '2026-12-01', decidido_em: null, cnpj: null, nome_completo: 'Ana Maria Souza', nascimento: '1990-01-02' },
  ],
  verificacoes_vendedor_pf: [
    { id: 'pf1', perfil_id: 'user_lixeira', status: 'pendente', motivo: null, criado_em: '2026-12-05', analisado_em: null,
      tipo_documento: 'image/jpeg', tipo_comprovante: 'application/pdf', identidade: 'hash-interno',
      documento: 'BYTES_DO_DOCUMENTO', comprovante: 'BYTES_DO_COMPROVANTE' },
  ],
  preferencias_avisos: [
    { usuario_id: 'user_lixeira', tipo: 'pedidos', canal: 'whatsapp', ligado: true, atualizado_em: '2026-12-01', consentido_em: '2026-11-30' },
  ],
});

function rotaComo({ userId = 'user_lixeira', emExclusao = true, bloqueada = false, tabelas = dadosDoBanco(), erros = {} } = {}) {
  const banco = fabricaBanco({ ...tabelas, contas_bloqueadas: bloqueada ? [{ usuario_id: userId }] : [] }, erros);
  // A sessão da pessoa não enxerga nada (como na lixeira): se a rota usar só a sessão, a exportação sai vazia e falha.
  const usadoPeloSite = fabricaBanco({});
  const { GET } = carregar('src/app/(conta)/minha-conta/privacidade/baixar/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/supabase/server': { createClient: async () => usadoPeloSite },
    '@/lib/supabase/admin': { supabaseAdmin: () => banco },
    '@/lib/conta-exclusao': { contaEmExclusao: async () => emExclusao },
  });
  return { GET, banco };
}

// --- Q56: contagem das filas -------------------------------------------------

test('quantosFaltam: diferença entre o total real e o que a tela mostra, nunca negativa', () => {
  const { quantosFaltam } = carregar('src/lib/admin/quantos-faltam.ts');
  assert.equal(quantosFaltam(51, 50), 1);
  assert.equal(quantosFaltam(50, 50), 0);
  assert.equal(quantosFaltam(0, 50), 0);
  assert.equal(quantosFaltam(120, 50), 70);
  assert.equal(quantosFaltam(3, 50), 0);
});

test('lojas: a página conta o total real, mostra "e mais" e confere antes de gerar link', () => {
  const fonte = lerFonte('src/app/admin/lojas/page.tsx');
  assert.match(fonte, /\{ count: "exact" \}/, 'a lista antiga pede a contagem exata');
  assert.match(fonte, /supabase\.rpc\("admin_contagem_verificacoes"\)/, 'as filas usam a contagem real');
  assert.match(fonte, /e mais \{quantosFaltam\(antigasTotal/, 'a lista antiga avisa quando há mais');
  assert.match(fonte, /e mais \{quantosFaltam\(pfTotal/, 'a fila de pessoas avisa quando há mais');
  const registro = fonte.indexOf('registrar_acesso_documento');
  const assinatura = fonte.indexOf('createSignedUrls(');
  assert.ok(registro > 0 && assinatura > registro, 'o link só é gerado depois do registro do acesso');
});

test('fila de lojas: nome completo e nascimento ficam escondidos de quem não pode ver documentos', async () => {
  const { FilaLojas } = carregar('src/app/admin/lojas/fila-lojas.tsx', {
    './formularios': { FormDecidirVerificacaoLoja: () => null },
    '@/components/admin/ui': { Aviso: () => null, Cartao: ({ children }) => children, estiloBotao: () => '' },
    '@/components/ui/badge': { Badge: () => null },
    '@/lib/verificacao-vendedor': { API_VERIFICACAO_LOJA: '/x', API_VERIFICACAO_VENDEDOR: '/y' },
  }, { opcionais: ['@/lib/verificacao-vendedor'] });
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const pedido = {
    id: 'p1', vitrine_id: 'v1', loja_nome: 'Loja', cidade: 'Corrente', cnpj: null, status: 'equipe', motivos_equipe: [], parecer: [],
    criado_em: '2026-12-01', prazo_em: null, atrasada: false, amostra: false, tem_fachada: false, titular: 'pf',
    nome_completo: 'Ana Maria Souza', nascimento: '1990-01-02', whatsapp_da_loja_confirmado: true,
  };
  const escondido = renderToStaticMarkup(React.createElement(FilaLojas, { pedidos: [pedido], erro: false, verDocumentos: false, faltam: 4 }));
  assert.doesNotMatch(escondido, /Ana Maria/);
  assert.doesNotMatch(escondido, /1990/);
  assert.match(escondido, /Só o administrador principal/);
  assert.match(escondido, /e mais 4/);
  const visivel = renderToStaticMarkup(React.createElement(FilaLojas, { pedidos: [pedido], erro: false, verDocumentos: true }));
  assert.match(visivel, /Ana Maria Souza/);
});

// --- Registro de acesso e exportações ----------------------------------------

test('CSV de pagamentos grava a exportação antes de montar o arquivo e, se não gravar, não entrega nada', async () => {
  const ordem = [];
  const rpcs = [];
  const fake = (erroRegistro) => ({
    rpc: async (nome, args) => {
      rpcs.push([nome, args]);
      if (nome === 'meu_papel') return { data: 'administrador', error: null };
      if (nome === 'registrar_exportacao') { ordem.push('registro'); return { data: 'id', error: erroRegistro }; }
      return { data: null, error: null };
    },
    from: () => ({ select: async () => ({ data: [], error: null }) }),
  });
  const montar = (erroRegistro) => carregar('src/app/admin/pagamentos/csv/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'user_admin' }) },
    '@/lib/supabase/server': { createClient: async () => fake(erroRegistro) },
    '@/lib/admin/pagamentos': {
      NOME_AMBIENTE: {}, NOME_STATUS: {}, NOME_TIPO: {},
      lerFiltros: () => ({}),
      listarTodosPagamentos: async () => { ordem.push('listar'); return { linhas: [], cortado: false }; },
    },
  });
  const { GET } = montar(null);
  const ok = await GET(new Request('https://olaki.test/admin/pagamentos/csv'));
  assert.equal(ok.status, 200);
  assert.deepEqual(ordem, ['registro', 'listar']);
  assert.deepEqual(rpcs.find(([nome]) => nome === 'registrar_exportacao')[1], { p_acao: 'pagamentos_csv' });

  ordem.length = 0;
  const { GET: GETFalha } = montar({ message: 'sem registro' });
  const falhou = await GETFalha(new Request('https://olaki.test/admin/pagamentos/csv'));
  assert.equal(falhou.status, 503);
  assert.deepEqual(ordem, ['registro'], 'sem registro, a listagem não roda');
});

test('CSV de relatórios grava a exportação antes de ler os dados', () => {
  const fonte = lerFonte('src/app/admin/relatorios/csv/route.ts');
  const registro = fonte.indexOf('registrar_exportacao');
  assert.ok(registro > 0, 'a rota chama o registro');
  assert.ok(fonte.indexOf('lerAnuncios(') > registro, 'o registro vem antes da leitura');
  assert.match(fonte, /p_acao: "relatorio_csv"/);
});

test('exportação: conta na lixeira entrega perfil, conversas com lojas e mensagens, sem dado do outro lado', async () => {
  const { GET, banco } = rotaComo();
  const resposta = await GET();
  assert.equal(resposta.status, 200);
  const texto = await resposta.text();
  const dados = JSON.parse(texto);
  assert.equal(dados.perfil.id, 'user_lixeira');
  assert.equal(dados.conversas_com_lojas.length, 2);
  const c1 = dados.conversas_com_lojas.find((c) => c.id === 'c1');
  assert.deepEqual(c1.com, { tipo: 'loja', nome: 'Mercado do Bruno' }, 'quem é cliente vê a loja pelo nome público');
  const c2 = dados.conversas_com_lojas.find((c) => c.id === 'c2');
  assert.deepEqual(c2.com, { tipo: 'cliente', nome: 'Bruno' }, 'quem é dono vê o cliente só pelo primeiro nome');
  assert.equal(c1.mensagens.length, 2);
  assert.doesNotMatch(texto, /86977776666/, 'o whatsapp do outro lado não sai');
  assert.doesNotMatch(texto, /Bruno Lima/, 'o sobrenome do outro lado não sai');
  assert.doesNotMatch(texto, /"autor_id"/, 'o autor de cada mensagem não sai');
  assert.doesNotMatch(texto, /99999-1234/, 'telefone escrito na mensagem do outro lado sai mascarado');
  assert.match(texto, /\[número removido\]/);
  assert.equal(dados.preferencias_de_avisos[0].consentido_em, '2026-11-30', 'as preferências trazem a data do consentimento');
  assert.equal(dados.verificacoes_da_loja[0].caminho, 'pessoa_fisica', 'o selo da conta sai pela função do banco');
  assert.equal(dados.verificacoes_da_loja[0].documentos_guardados, 0);
  assert.deepEqual(dados.documentos_vendedor_pf.map((d) => d.id), ['pf1'], 'os documentos de vendedor PF saem como metadados');
  assert.doesNotMatch(texto, /BYTES_DO_DOCUMENTO|BYTES_DO_COMPROVANTE|hash-interno/, 'nem os bytes nem o identificador interno saem');
  assert.ok(banco.lidas.some((q) => q.nome === 'rpc:conta_pedidos_selo'), 'o selo passa pela função com filtro pelo id');
  assert.ok(banco.lidas.some((q) => q.nome === 'perfis' && q.filtros.some(([t, c, v]) => t === 'eq' && c === 'id' && v === 'user_lixeira')),
    'a leitura do perfil filtra pelo id de quem entrou');
});

test('exportação: conta suspensa (bloqueada) usa o mesmo caminho e não lê linha de outra conta', async () => {
  const { GET, banco } = rotaComo({ emExclusao: false, bloqueada: true });
  const resposta = await GET();
  assert.equal(resposta.status, 200);
  const dados = JSON.parse(await resposta.text());
  assert.equal(dados.perfil.id, 'user_lixeira');
  for (const q of banco.lidas.filter((x) => x.nome === 'perfis')) {
    assert.ok(q.filtros.some(([t, c]) => t === 'eq' && c === 'id') || q.filtros.some(([t, c]) => t === 'in' && c === 'id'),
      'toda leitura de perfil filtra por id (a própria conta ou o nome de quem está numa conta dela)');
  }
  assert.ok(banco.lidas.some((q) => q.nome === 'perfis' && q.filtros.some(([t, c, v]) => t === 'eq' && c === 'id' && v === 'user_lixeira')));
});

test('exportação: se uma leitura falha, não entrega arquivo parcial', async () => {
  const { GET } = rotaComo({ erros: { perfis: true } });
  const resposta = await GET();
  assert.equal(resposta.status, 500);
  assert.match(await resposta.text(), /Não deu para juntar/);
});

test('conta na lixeira: a tela de conta em exclusão tem o botão para baixar os dados', () => {
  const fonte = lerFonte('src/app/conta-em-exclusao/page.tsx');
  assert.match(fonte, /href="\/minha-conta\/privacidade\/baixar" download/);
});

test('banco: a troca de ID não é usada para desligar a trilha de gestão', () => {
  const migracao = lerFonte('supabase/migrations/20261227050000_registros_acesso.sql');
  assert.match(migracao, /create trigger admin_gestao_eventos_imutavel/);
  assert.doesNotMatch(migracao, /'admin_gestao_eventos', 'logs_atividade'/);
});

test('exportação: a chave de serviço não lê a tabela de documentos nem traz bytes', () => {
  const fonte = lerFonte('src/app/(conta)/minha-conta/privacidade/baixar/route.ts');
  assert.doesNotMatch(fonte, /from\("verificacoes_loja"\)/, 'o selo sai pela função, que não tem acesso a bytes');
  const pf = fonte.match(/from\("verificacoes_vendedor_pf"\)\s*\.select\("([^"]+)"\)/);
  assert.ok(pf, 'a leitura dos documentos PF existe');
  const colunas = pf[1].split(',').map((c) => c.trim());
  for (const proibida of ['documento', 'comprovante', 'identidade']) {
    assert.ok(!colunas.includes(proibida), `${proibida} não sai no arquivo`);
  }
});

test('fila de lojas: sem dizer quem pode ver, nome e nascimento ficam escondidos por padrão', () => {
  const { FilaLojas } = carregar('src/app/admin/lojas/fila-lojas.tsx', {
    './formularios': { FormDecidirVerificacaoLoja: () => null },
    '@/components/admin/ui': { Aviso: () => null, Cartao: ({ children }) => children, estiloBotao: () => '' },
    '@/components/ui/badge': { Badge: () => null },
    '@/lib/verificacao-vendedor': { API_VERIFICACAO_LOJA: '/x', API_VERIFICACAO_VENDEDOR: '/y' },
  }, { opcionais: ['@/lib/verificacao-vendedor'] });
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const pedido = {
    id: 'p1', vitrine_id: 'v1', loja_nome: 'Loja', cidade: 'Corrente', cnpj: null, status: 'equipe', motivos_equipe: [], parecer: [],
    criado_em: '2026-12-01', prazo_em: null, atrasada: false, amostra: false, tem_fachada: false, titular: 'pf',
    nome_completo: 'Ana Maria Souza', nascimento: '1990-01-02', whatsapp_da_loja_confirmado: true,
  };
  const padrao = renderToStaticMarkup(React.createElement(FilaLojas, { pedidos: [pedido], erro: false }));
  assert.doesNotMatch(padrao, /Ana Maria/);
  assert.doesNotMatch(padrao, /1990/);
});
