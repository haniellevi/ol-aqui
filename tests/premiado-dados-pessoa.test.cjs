const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { carregar } = require('./carregar.cjs');

// Mercado Premiado, dados da pessoa. O que a função do banco devolve e o que sobra da conta apagada são conferidos em
// supabase/testes/947_premiado_dados_pessoa.sql; aqui, a rota de verdade e as funções recriadas.
const migracao = (nome) => fs.readFileSync(path.join(__dirname, '..', 'supabase/migrations', nome), 'utf8');

const EU = 'user_eu_teste';
const AMIGO = 'user_amigo_teste';
// O formato de conta_premiado (o mesmo que o 947 confere no banco)
const premiadoDe = (nome, codigo, numero, pasta) => ({
  codigo_de_indicacao: { codigo, toques_no_link: 4, criado_em: '2027-01-10T15:00:00+00:00' },
  numeros: [{ periodo: '2027-02-06', numero, acao: 'captura', estado: 'valendo', motivo_do_cancelamento: null, criado_em: '2027-01-11T12:00:00+00:00' }],
  indicacoes_feitas: [{ estado: 'valendo', registrada_em: '2027-01-14T15:00:00+00:00', confirmada_em: '2027-01-14T16:00:00+00:00', numeros_ganhos: 5 }],
  entrou_por_indicacao: { entrou: false, estado: null, registrada_em: null },
  sorteios_ganhos: [{ periodo: '2027-02-06', numero, premio: 'Cesta', nome, cidade: 'Corrente', foto_url: `https://x/anuncios/${pasta}/premiado/admin-1.webp`, entregue: true, entregue_em: '2027-02-08T13:00:00+00:00' }],
  aparelhos_com_lembrete: { quantos: 1, ligados_em: ['2027-01-12T12:00:00+00:00'] },
});

// Banco fictício: as tabelas do Premiado têm, de propósito, tudo que não pode sair. A rota só pode chegar nelas pela função.
function rota({ userId = EU, emExclusao = false, suspensa = false, premiado } = {}) {
  const pedidos = [];
  const tabelas = {
    perfis: [{ id: EU, nome: 'Eunice Própria', whatsapp: '5589999947001' }, { id: AMIGO, nome: 'Amarildo Segredo', whatsapp: '5589999947003' }],
    contas_bloqueadas: suspensa ? [{ usuario_id: userId }] : [],
    premiado_codigos: [{ usuario_id: AMIGO, codigo: 'AMGA234', aparelho: 'aparelho-do-amigo', ip: '203.0.113.9' }],
    premiado_indicacoes: [{ indicador_id: EU, indicado_id: AMIGO, suspeitas: ['mesmo_aparelho'] }],
    premiado_aparelhos: [{ usuario_id: EU, endpoint: 'https://fcm.googleapis.com/fcm/send/segredo' }],
  };
  const banco = (chave) => ({
    rpc(nome, args) {
      pedidos.push({ chave, nome, args });
      const resposta = {
        meu_perfil: () => ({ data: tabelas.perfis.filter((p) => p.id === userId), error: null }),
        meus_contatos_vitrine: () => ({ data: null, error: null }),
        meus_pedidos_verificacao_loja: () => ({ data: [], error: null }),
        conta_pedidos_selo: () => ({ data: [], error: null }),
        conta_premiado: () => premiado ?? { data: { [EU]: premiadoDe('Eunice', 'EUABC23', '10001', EU), [AMIGO]: premiadoDe('Amarildo', 'AMGA234', '40001', AMIGO) }[args?.p_perfil] ?? null, error: null },
      }[nome]();
      return { maybeSingle: async () => resposta, then: (ok, falha) => Promise.resolve(resposta).then(ok, falha) };
    },
    from(tabela) {
      const filtros = [];
      let inicio = 0;
      const linhas = () => (tabelas[tabela] ?? []).filter((l) => filtros.every(([c, v]) => l[c] === v)).slice(inicio);
      pedidos.push({ chave, tabela });
      const q = { eq(c, v) { filtros.push([c, v]); return q; }, range(i) { inicio = i; return q; },
        maybeSingle: async () => ({ data: linhas()[0] ?? null, error: null }), then: (ok, falha) => Promise.resolve({ data: linhas(), error: null }).then(ok, falha) };
      for (const nome of ['select', 'in', 'order', 'returns']) q[nome] = () => q;
      return q;
    },
  });
  const { GET } = carregar('src/app/(conta)/minha-conta/privacidade/baixar/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId }) },
    '@/lib/supabase/server': { createClient: async () => banco('sessao') },
    '@/lib/supabase/admin': { supabaseAdmin: () => banco('servico') },
    '@/lib/conta-exclusao': { contaEmExclusao: async () => emExclusao },
    '@/lib/formato': { SITE: 'olaki.test' },
  });
  return { GET, pedidos };
}

test('baixar meus dados: a parte do Mercado Premiado vem da função do banco, com o ID de quem entrou, em toda situação da conta', async () => {
  for (const situacao of [{}, { emExclusao: true }, { suspensa: true }]) {
    const { GET, pedidos } = rota(situacao);
    const resposta = await GET();
    assert.equal(resposta.status, 200, JSON.stringify(situacao));
    const texto = await resposta.text();
    assert.deepEqual(JSON.parse(texto).mercado_premiado, premiadoDe('Eunice', 'EUABC23', '10001', EU));
    assert.deepEqual(pedidos.filter((p) => p.nome === 'conta_premiado'), [{ chave: 'servico', nome: 'conta_premiado', args: { p_perfil: EU } }]);
    assert.equal(pedidos.some((p) => p.tabela?.startsWith('premiado_')), false, 'a rota não lê as tabelas do Premiado por fora da função');
    for (const alheio of [AMIGO, 'Amarildo', 'Segredo', 'AMGA234', '40001', '5589999947003', 'aparelho-do-amigo', '203.0.113', 'mesmo_aparelho', 'fcm.googleapis', 'endpoint']) {
      assert.equal(texto.includes(alheio), false, `o arquivo mostra ${alheio}`);
    }
  }
});

test('baixar meus dados: cada conta recebe só o seu Premiado', async () => {
  const texto = await (await rota({ userId: AMIGO }).GET()).text();
  assert.match(texto, /AMGA234/);
  assert.doesNotMatch(texto, /EUABC23|Eunice|user_eu_teste|10001/);
});

test('baixar meus dados: quem nunca participou recebe as listas vazias', async () => {
  const vazio = { codigo_de_indicacao: null, numeros: [], indicacoes_feitas: [], entrou_por_indicacao: { entrou: false, estado: null, registrada_em: null }, sorteios_ganhos: [], aparelhos_com_lembrete: { quantos: 0, ligados_em: [] } };
  const resposta = await rota({ premiado: { data: vazio, error: null } }).GET();
  assert.equal(resposta.status, 200);
  assert.deepEqual((await resposta.json()).mercado_premiado, vazio);
});

test('baixar meus dados: se o Premiado não puder ser lido, não sai arquivo pela metade', async () => {
  for (const premiado of [{ data: null, error: { message: 'fora do ar' } }, { data: null, error: null }, { data: [], error: null }, { data: 'x', error: null }]) {
    const resposta = await rota({ premiado }).GET();
    assert.equal(resposta.status, 500, JSON.stringify(premiado));
    assert.match(await resposta.text(), /Não deu para juntar seus dados agora/);
  }
});

/** O texto de uma função na migração, linha por linha. */
function definicao(arquivo, nome, fim) {
  const sql = migracao(arquivo);
  const inicio = sql.indexOf(`create or replace function public.${nome}(`);
  assert.ok(inicio >= 0, `${nome} em ${arquivo}`);
  return sql.slice(inicio, sql.indexOf(fim, inicio) + fim.length).split('\n');
}
/** As linhas que entraram, se o resto é igual e está na mesma ordem. */
function acrescimos(antes, depois) {
  const novas = [];
  let i = 0;
  for (const linha of depois) {
    if (linha === antes[i]) i++;
    else novas.push(linha.trim());
  }
  assert.equal(i, antes.length, `linha mudada ou tirada: ${antes[i]}`);
  return novas;
}

test('troca de ID do Clerk: a função é a que está no ar, só com as colunas do Mercado Premiado a mais', () => {
  const pasta = path.join(__dirname, '..', 'supabase/migrations');
  const ultimas = fs.readdirSync(pasta).sort().filter((f) => /\.sql$/.test(f) && /function public\.admin_trocar_id_usuario\(/.test(fs.readFileSync(path.join(pasta, f), 'utf8'))).slice(-2);
  assert.deepEqual(ultimas, ['20261227050000_registros_acesso.sql', '20270102070000_premiado_dados_pessoa.sql'], 'parte da última definição');
  const [antes, depois] = ultimas.map((f) => definicao(f, 'admin_trocar_id_usuario', 'end $function$;'));
  assert.ok(antes.length > 150, 'a definição inteira');
  assert.deepEqual(acrescimos(antes, depois), [
    "('premiado_falhas', 'usuario_id'), ('premiado_edicoes', 'confirmado_por'), ('premiado_edicoes', 'resultado_digitado_por'),",
    "('premiado_edicoes', 'foto_ganhador_url'),",
  ]);
});

test('limpeza diária: a função é a que está no ar, só com as falhas do Premiado a mais', () => {
  const [antes, depois] = ['20261227030000_falhas_sistema.sql', '20270102070000_premiado_dados_pessoa.sql'].map((f) => definicao(f, 'falhas_limpar_diario_cron', 'end $$;'));
  assert.deepEqual(acrescimos(antes, depois), ["delete from public.premiado_falhas where criado_em < now() - interval '90 days';"]);
});

test('volta de versão: o comando de limpeza do documento é o mesmo que o 947 roda no banco', () => {
  const ler = (arquivo) => fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8');
  const sql = ler('supabase/testes/947_premiado_dados_pessoa.sql').match(/-- limpeza: começo\n([\s\S]+?)-- limpeza: fim/)[1].trim();
  assert.match(sql, /premiado_apagar_conta/);
  assert.ok(ler('docs/auditoria/mercado-premiado-2027-01.md').includes('```sql\n' + sql + '\n```'), 'o documento tem outro comando');
});
