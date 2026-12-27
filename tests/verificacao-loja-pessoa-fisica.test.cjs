const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// Loja verificada como pessoa física: WhatsApp (banco), e-mail (Clerk), nome completo, nascimento e documento com foto.
const regras = carregar('src/lib/verificacao-loja/pessoa-fisica.ts');
const passos = carregar('src/components/conta/passos-verificacao-loja-pf.ts');
const origem = 'https://olaki.test';
const foto = (texto = 'x') => new Blob([texto], { type: 'image/jpeg' });
const arquivo = (nome = 'rg.jpg', size = 1000, type = 'image/jpeg') => ({ name: nome, size, type });
const semTags = (html) => html.replace(/<[^>]*>/g, '');

test('nome: exige nome e sobrenome e recusa número e marcação', () => {
  for (const bom of ['Maria Silva', '  José   da Conceição ', "Ana D'Ávila", 'Li Wei-Souza']) assert.equal(regras.erroNomeCompleto(bom), null, bom);
  for (const ruim of ['', 'Maria', 'M S', 'Maria 2 Silva', 'Maria <b>Silva', 'Ana '.repeat(40)]) assert.equal(regras.erroNomeCompleto(ruim), regras.ERRO_NOME_PF, ruim);
});

test('nascimento: data de verdade, no passado, com 18 anos completos no horário da região', () => {
  assert.equal(regras.mascaraData('10051980'), '10/05/1980');
  assert.equal(regras.mascaraData('100'), '10/0');
  assert.equal(regras.dataIso('29/02/2000'), '2000-02-29');
  for (const ruim of ['', '10/05/80', '31/02/1990', '29/02/2001', '00/01/1990', '1990-05-10']) assert.equal(regras.dataIso(ruim), null, ruim);
  const agora = new Date('2026-12-24T12:00:00Z');
  assert.equal(regras.erroNascimento('24/12/2008', agora), null, 'faz 18 hoje');
  assert.equal(regras.erroNascimento('25/12/2008', agora), regras.ERRO_IDADE_PF, 'faz 18 amanhã');
  assert.equal(regras.erroNascimento('25/12/2026', agora), regras.ERRO_NASCIMENTO_PF);
  assert.equal(regras.erroNascimento('31/12/1899', agora), regras.ERRO_NASCIMENTO_PF);
  // 01h UTC do dia 25 ainda é dia 24 em Corrente.
  assert.equal(regras.erroNascimento('25/12/2008', new Date('2026-12-25T01:00:00Z')), regras.ERRO_IDADE_PF);
});

test('cada passo só pede o que pergunta; o verso é opcional', () => {
  const d = { nome: 'Maria Silva', nascimento: '10/05/1980', frente: arquivo(), verso: null };
  for (const n of [1, 2, 3, 4]) assert.equal(passos.erroDoPassoPf(n, d), null);
  assert.equal(passos.erroDoPassoPf(3, { ...d, frente: null }), passos.ERRO_SEM_FRENTE);
  assert.match(passos.erroDoPassoPf(3, { ...d, verso: arquivo('v.gif', 10, 'image/gif') }), /PDF, JPG ou PNG/);
  assert.equal(passos.erroDoPassoPf(4, { ...d, nome: 'Maria' }), regras.ERRO_NOME_PF);
  assert.deepEqual(passos.resumoPf(d).map((l) => [l.rotulo, l.valor, l.passo]), [
    ['Nome completo', 'Maria Silva', 1], ['Data de nascimento', '10/05/1980', 2],
    ['Frente do documento', 'rg.jpg', 3], ['Verso do documento', 'Não enviado', 3],
  ]);
});

test('telas do caminho sem CNPJ: não falam de CNPJ nem de IA, e o aviso diz quem confere e quando apaga', () => {
  const { PassoVerificacaoLojaPf } = carregar('src/components/conta/form-verificacao-loja-pf.tsx', { 'next/navigation': { useRouter: () => ({ refresh() {} }) } });
  const dados = { nome: 'Maria Silva', nascimento: '10/05/1980', frente: arquivo(), verso: null };
  const tela = (passo, extra = {}) => render(React.createElement(PassoVerificacaoLojaPf, { passo, dados, erro: null, aoMudar() {}, aoEscolher() {}, aoRemover() {}, aoTerCnpj() {}, irPara() {}, ...extra }));
  assert.match(tela(1), /name="nome"/);
  assert.match(tela(1), />Tenho CNPJ</);
  assert.match(tela(2), /inputMode="numeric"/i);
  assert.match(semTags(tela(3)), /Frente do documento[^]*Verso do documento\(opcional\)/);
  assert.match(tela(4), /apagados quando a conferência termina, em no máximo 7 dias/);
  for (const n of [2, 3, 4]) assert.doesNotMatch(semTags(tela(n)), /CNPJ|inteligência artificial/);
  // O erro aparece no arquivo em que aconteceu.
  const antes = (html) => html.indexOf('role="alert"') < html.indexOf('Verso do documento');
  assert.equal(antes(tela(3, { erro: 'Cada arquivo pode ter até 2 MB.', ladoErro: 'frente' })), true);
  assert.equal(antes(tela(3, { erro: 'Cada arquivo pode ter até 2 MB.', ladoErro: 'verso' })), false);
  assert.equal(antes(tela(3, { erro: passos.ERRO_SEM_FRENTE, ladoErro: 'verso' })), true);
});

test('envio pela tela: manda só os campos deste caminho para a rota própria', async () => {
  const { criarTrava } = carregar('src/components/conta/passos-verificacao-loja.ts');
  let pedido;
  const r = await passos.enviarVerificacaoLojaPf({ nome: ' Maria  Silva ', nascimento: '10/05/1980', frente: foto(), verso: null }, criarTrava(),
    async (url, init) => { pedido = { url, init }; return { ok: true, status: 200, json: async () => ({ ok: true, mensagem: 'ok' }) }; });
  assert.equal(r.tipo, 'ok');
  assert.equal(pedido.url, '/api/verificacao-loja/pessoa-fisica');
  assert.deepEqual([...pedido.init.body.keys()], ['nome', 'nascimento', 'frente']);
  assert.equal(pedido.init.body.get('nome'), 'Maria Silva');
});

function rota({ userId = 'user_dono', retorno = 'enviada', erro = null, usuario } = {}) {
  const chamadas = [];
  const conta = usuario === undefined
    ? { primaryEmailAddressId: 'e1', emailAddresses: [{ id: 'e1', verification: { status: 'verified' } }] } : usuario;
  const { POST } = carregar('src/app/api/verificacao-loja/pessoa-fisica/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }), currentUser: async () => { if (conta instanceof Error) throw conta; return conta; } },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ rpc: async (...a) => { chamadas.push(a); return { data: erro ? null : retorno, error: erro }; } }) },
  });
  return { chamadas, enviar: (campos = {}, origin = origem) => {
    const form = new FormData();
    const todos = { nome: 'Maria Silva', nascimento: '10/05/1980', frente: foto('frente'), ...campos };
    for (const [k, v] of Object.entries(todos)) if (v !== null) form.set(k, v);
    return POST(new Request(`${origem}/api/verificacao-loja/pessoa-fisica`, { method: 'POST', headers: { origin }, body: form }));
  } };
}

test('rota: recusa sem login, de outro site e com dado faltando, sem chamar o banco', async () => {
  const casos = [
    [{ userId: null }, {}, origem, 401], [{}, {}, 'https://fora.test', 403], [{}, { nome: 'Maria' }, origem, 400],
    [{}, { nascimento: '31/02/1990' }, origem, 400], [{}, { nascimento: '10/05/2020' }, origem, 400],
    [{}, { frente: null }, origem, 400], [{}, { frente: 'texto' }, origem, 400], [{}, { verso: 'texto' }, origem, 400],
    [{}, { frente: new Blob([new Uint8Array(2 * 1024 * 1024 + 1)]) }, origem, 400],
  ];
  for (const [opcoes, campos, origin, status] of casos) {
    const r = rota(opcoes);
    assert.equal((await r.enviar(campos, origin)).status, status, JSON.stringify(campos));
    assert.deepEqual(r.chamadas, []);
  }
});

test('rota: o e-mail confirmado vem do Clerk, nunca do formulário', async () => {
  const certo = rota();
  assert.equal((await certo.enviar()).status, 200);
  assert.deepEqual(certo.chamadas, [['enviar_verificacao_loja_pf', {
    p_usuario: 'user_dono', p_nome: 'Maria Silva', p_nascimento: '1980-05-10',
    p_frente: Buffer.from('frente').toString('base64'), p_verso: null, p_email_confirmado: true,
  }]]);
  const contas = [
    null,
    { primaryEmailAddressId: null, emailAddresses: [] },
    { primaryEmailAddressId: 'e1', emailAddresses: [{ id: 'e1', verification: { status: 'unverified' } }] },
    { primaryEmailAddressId: 'e1', emailAddresses: [{ id: 'e1', verification: null }] },
    // Outro e-mail confirmado não vale pelo principal.
    { primaryEmailAddressId: 'e1', emailAddresses: [{ id: 'e1', verification: { status: 'unverified' } }, { id: 'e2', verification: { status: 'verified' } }] },
  ];
  for (const usuario of contas) {
    const r = rota({ usuario, retorno: 'email' });
    const res = await r.enviar({ email: 'x@x.com', p_email_confirmado: 'true' });
    assert.equal(res.status, 403);
    assert.equal((await res.json()).mensagem, 'Confirme seu e-mail antes de enviar.');
    assert.equal(r.chamadas[0][1].p_email_confirmado, false);
  }
  const fora = rota({ usuario: new Error('Clerk fora') });
  assert.equal((await fora.enviar()).status, 503);
  assert.deepEqual(fora.chamadas, []);
});

test('rota: cada resposta do banco vira status certo e nenhum erro interno vaza', async () => {
  for (const [retorno, status] of Object.entries({ enviada: 200, pendente: 409, verificada: 409, tem_cnpj: 409, conta: 403, whatsapp: 403, email: 403, limite: 429, nome: 400, nascimento: 400, idade: 400, invalido: 400, outro: 503 })) {
    assert.equal((await rota({ retorno }).enviar()).status, status, retorno);
  }
  const res = await rota({ erro: { message: 'segredo interno' } }).enviar();
  assert.equal(res.status, 503);
  assert.doesNotMatch(JSON.stringify(await res.json()), /segredo/);
});

test('motivos: a equipe vê só os do caminho do pedido e a loja lê texto sem falar de empresa', () => {
  const { motivosDecisaoVerificacaoLoja: motivos, textoMotivoVerificacaoLoja: texto } = carregar('src/lib/verificacao-loja/constantes.ts');
  const cnpj = motivos('cnpj').map(([m]) => m), pf = motivos('pf').map(([m]) => m);
  assert.ok(cnpj.includes('cnpj_inativo') && !cnpj.includes('documento_invalido'));
  assert.ok(pf.includes('documento_invalido') && pf.includes('dados_nao_batem') && !pf.some((m) => /cnpj|comprovante/.test(m)));
  assert.ok(![...cnpj, ...pf].includes('prazo_esgotado'));
  for (const [m, t] of motivos('pf')) assert.doesNotMatch(t, /empresa|CNPJ|comprovante/i, m);
  assert.match(texto('titularidade', 'cnpj'), /empresa/);
  assert.match(texto('prazo_esgotado', 'pf'), /Envie de novo/);
});

test('fila da equipe: pessoa física mostra o que comparar com o documento, sem parecer de IA', () => {
  const { FilaLojas } = carregar('src/app/admin/lojas/fila-lojas.tsx', { './formularios': { FormAvisoVerificacaoLoja: () => null, FormDecidirVerificacaoLoja: ({ titular }) => `decidir:${titular}` } });
  const base = { id: 'p1', vitrine_id: 'v1', loja_nome: 'Loja da Maria', cidade: 'Corrente', cnpj: null, status: 'equipe', motivos_equipe: ['pessoa_fisica'], parecer: [], criado_em: '2026-12-24T12:00:00Z', prazo_em: null, atrasada: false, amostra: false, tem_fachada: true, titular: 'pf', nome_completo: 'Maria Silva', nascimento: '1980-05-10', whatsapp_da_loja_confirmado: false };
  const html = semTags(render(React.createElement(FilaLojas, { pedidos: [base], erro: false, verDocumentos: true })));
  const semPermissao = semTags(render(React.createElement(FilaLojas, { pedidos: [base], erro: false })));
  assert.doesNotMatch(semPermissao, /Maria Silva|10\/05\/1980/);
  for (const t of [/Pessoa física/, /Nome completo: Maria Silva/, /10\/05\/1980 \(\d+ anos\)/, /Diferente do número confirmado/, /Baixar documento/, /Baixar verso/, /decidir:pf/]) assert.match(html, t);
  assert.doesNotMatch(html, /CNPJ \d|IA não deixou parecer|comprovante|fachada/);
  const empresa = semTags(render(React.createElement(FilaLojas, { pedidos: [{ ...base, cnpj: '11222333000181', titular: 'cnpj', nome_completo: null, nascimento: null }], erro: false })));
  assert.match(empresa, /CNPJ 11\.222\.333\/0001-81[^]*Baixar comprovante[^]*decidir:cnpj/);
  assert.doesNotMatch(empresa, /Nome completo/);
});

test('foto do documento: toda imagem é refeita em JPEG e o arquivo original nunca segue', async () => {
  const pedidos = [];
  const comTamanhos = (...tamanhos) => carregar('src/components/conta/form-verificacao-loja-pf.tsx', {
    'next/navigation': { useRouter: () => ({ refresh() {} }) },
    '@/lib/fotos': { reduzirFoto: async (a, o) => { pedidos.push(o); return { blob: new Blob([new Uint8Array(tamanhos.shift())], { type: 'image/jpeg' }) }; } },
  }).prepararDocumento;
  const MB = 1024 * 1024;
  const pequena = new File(['com local gravado'], 'rg.PNG', { type: 'image/png' });
  const pronta = await comTamanhos(500)(pequena);
  assert.notEqual(pronta, pequena);
  assert.deepEqual([pronta.name, pronta.type, pronta.size], ['rg.jpg', 'image/jpeg', 500]);
  assert.equal(pedidos[0].formato, 'jpg');
  assert.equal((await comTamanhos(3 * MB, 1 * MB)(pequena)).size, 1 * MB, 'tenta menor quando passa de 2 MB');
  const { erroArquivo } = carregar('src/components/conta/passos-verificacao-loja.ts');
  assert.match(erroArquivo(await comTamanhos(3 * MB, 3 * MB)(pequena)), /até 2 MB/, 'grande demais é recusada, não trocada pela original');
  const pdf = new File(['%PDF'], 'cnh.pdf', { type: 'application/pdf' });
  assert.equal(await comTamanhos()(pdf), pdf);
});

test('loja que já tem CNPJ fica sempre no caminho do CNPJ, mesmo com a tela aberta no outro', () => {
  const { VerificarLoja } = carregar('src/components/conta/verificar-loja.tsx', { 'next/navigation': { useRouter: () => ({ refresh() {} }) } });
  const tela = (extra) => render(React.createElement(VerificarLoja, { emailOk: true, temCnpj: false, comecarSemCnpj: true, linkEmail: '/x', ...extra }));
  assert.match(tela(), /Qual é o seu nome completo/);
  assert.match(tela({ temCnpj: true }), /Qual é o CNPJ da loja/);
  assert.match(tela({ emailOk: false }), /href="\/x"[^>]*>[^]*Confirmar meu e-mail/);
});

test('foto em JPEG ganha fundo branco por baixo antes de ser gravada; WebP mantém a transparência', async (t) => {
  const passos = [];
  const ctx = { drawImage: () => passos.push('desenho'), fillRect: () => passos.push(`fundo ${ctx.globalCompositeOperation} ${ctx.fillStyle}`) };
  const antes = [globalThis.document, globalThis.createImageBitmap];
  t.after(() => { [globalThis.document, globalThis.createImageBitmap] = antes; });
  globalThis.createImageBitmap = async () => ({ width: 100, height: 50, close() {} });
  globalThis.document = { createElement: () => ({ getContext: () => ctx, toBlob: (ok, tipo) => { passos.push(tipo); ok(new Blob(['x'], { type: tipo })); } }) };
  const { reduzirFoto } = carregar('src/lib/fotos.ts');
  assert.equal((await reduzirFoto(foto(), { formato: 'jpg' })).formato, 'jpg');
  assert.deepEqual(passos.splice(0), ['desenho', 'fundo destination-over white', 'image/jpeg']);
  assert.equal((await reduzirFoto(foto())).formato, 'webp');
  assert.deepEqual(passos, ['desenho', 'image/webp']);
});
