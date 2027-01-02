const test = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

// Banco falso: só o que pastasDaConta e apagarConta leem e gravam.
function bancoFalso({ trocas = [], perfisVivos = [], apagarPerfilFalha = null } = {}) {
  const fila = [];
  const removidos = [];
  const listas = { user_novo1: ['a.webp'], user_antigo1: ['b.webp'], user_desfeito1: ['c.webp'] };
  const consulta = (tabela) => {
    const filtros = {};
    const q = {
      select() { return q; },
      eq(c, v) { filtros[c] = v; return q; },
      in(c, v) { filtros[c] = v; return q; },
      upsert(linha) { if (tabela === 'limpeza_arquivos') fila.push(linha.pasta); return Promise.resolve({ error: null }); },
      delete() { q._delete = true; return q; },
      then(res) {
        if (tabela === 'admin_gestao_eventos') {
          const alvos = [].concat(filtros.alvo);
          const data = trocas.filter((t) => filtros.acao === 'troca_id_clerk' && alvos.includes(t.alvo)).map((t) => ({ detalhes: t.detalhes }));
          return res({ data, error: null });
        }
        if (tabela === 'perfis' && q._delete) return res({ error: apagarPerfilFalha });
        if (tabela === 'perfis') return res({ data: (filtros.id ?? []).filter((id) => perfisVivos.includes(id)).map((id) => ({ id })), error: null });
        return res({ data: [], error: null });
      },
    };
    return q;
  };
  const db = {
    from: consulta,
    rpc: (nome, args) => Promise.resolve(nome === 'urls_sem_uso' ? { data: args.p_urls, error: null } : { data: null, error: null }),
    storage: {
      from: () => ({
        list: (pasta) => Promise.resolve({ data: (listas[pasta] ?? []).map((name) => ({ name, id: name })), error: null }),
        getPublicUrl: (c) => ({ data: { publicUrl: `https://x/storage/v1/object/public/anuncios/${c}` } }),
        remove: (c) => { removidos.push(...c); return Promise.resolve({ error: null }); },
      }),
    },
  };
  return { db, fila, removidos };
}

function modulo(db) {
  return carregar('src/lib/conta-exclusao.ts', { '@/lib/supabase/admin': { supabaseAdmin: () => db } });
}

test('pastasDaConta: só a pasta do ID atual quando não houve troca', async () => {
  const { db } = bancoFalso();
  assert.deepEqual(await modulo(db).pastasDaConta(db, 'user_novo1'), ['user_novo1']);
});

test('pastasDaConta: inclui a pasta do ID antigo do Clerk, sem repetir e sem ID inválido', async () => {
  const { db } = bancoFalso({
    trocas: [
      { alvo: 'user_novo1', detalhes: { id_antigo: 'user_antigo1' } },
      { alvo: 'user_novo1', detalhes: { id_antigo: 'user_antigo1' } },
      { alvo: 'user_novo1', detalhes: { id_antigo: '../outra' } },
      { alvo: 'user_outro', detalhes: { id_antigo: 'user_naoe' } },
    ],
  });
  assert.deepEqual(await modulo(db).pastasDaConta(db, 'user_novo1'), ['user_novo1', 'user_antigo1']);
});

test('pastasDaConta: ID antigo que voltou a ser perfil (troca desfeita) não entra', async () => {
  const { db } = bancoFalso({
    trocas: [{ alvo: 'user_novo1', detalhes: { id_antigo: 'user_desfeito1' } }],
    perfisVivos: ['user_desfeito1'],
  });
  assert.deepEqual(await modulo(db).pastasDaConta(db, 'user_novo1'), ['user_novo1']);
});

test('pastasDaConta: segue a cadeia de trocas (A → B → C) e para em ciclo', async () => {
  const { db } = bancoFalso({
    trocas: [
      { alvo: 'user_b', detalhes: { id_antigo: 'user_a' } },
      { alvo: 'user_c', detalhes: { id_antigo: 'user_b' } },
      { alvo: 'user_a', detalhes: { id_antigo: 'user_c' } },
    ],
  });
  assert.deepEqual(await modulo(db).pastasDaConta(db, 'user_c'), ['user_c', 'user_b', 'user_a']);
});

test('pastasDaConta: cadeia para num ID antigo que voltou a ser perfil', async () => {
  const { db } = bancoFalso({
    trocas: [
      { alvo: 'user_b', detalhes: { id_antigo: 'user_a' } },
      { alvo: 'user_c', detalhes: { id_antigo: 'user_b' } },
    ],
    perfisVivos: ['user_b'],
  });
  assert.deepEqual(await modulo(db).pastasDaConta(db, 'user_c'), ['user_c']);
});

test('apagarConta: põe as duas pastas na fila e apaga os arquivos das duas', async () => {
  const { db, fila, removidos } = bancoFalso({ trocas: [{ alvo: 'user_novo1', detalhes: { id_antigo: 'user_antigo1' } }] });
  await modulo(db).apagarConta('user_novo1');
  assert.deepEqual(fila, ['user_novo1', 'user_antigo1']);
  assert.deepEqual(removidos.sort(), ['user_antigo1/b.webp', 'user_novo1/a.webp']);
});

// Banco falso para a conta que fica sem dados e para a fila de arquivos: anota a ordem do que foi pedido.
function bancoAnotado(op = {}) {
  const passos = [];
  const db = {
    from(tabela) {
      const p = { tabela };
      const q = {
        then(res) {
          passos.push(p);
          if (tabela === 'perfis' && p.acao === 'delete' && !op.perfilSai) return res({ error: { code: '55000', message: 'Conteúdo congelado exige revisão' } });
          return res({ data: [], error: null });
        },
      };
      for (const acao of ['select', 'upsert', 'update', 'delete']) q[acao] = (valores) => { p.acao ??= acao; if (acao !== 'select') p.valores = valores; return q; };
      for (const filtro of ['eq', 'in', 'neq', 'is', 'or', 'not']) q[filtro] = (...f) => { (p.filtros ??= []).push([filtro, ...f]); return q; };
      return q;
    },
    rpc: async (nome, args) => { passos.push(nome === 'premiado_apagar_conta' ? { rpc: nome, args } : { rpc: nome }); return nome === op.rpcErro ? { data: null, error: { message: 'fora do ar' } } : { data: nome === 'urls_sem_uso' ? args.p_urls.filter((u) => u !== op.emUso) : null, error: null }; },
    storage: { from: () => ({
      list: async () => { passos.push({ storage: 'list' }); return { data: [], error: null }; },
      getPublicUrl: (c) => ({ data: { publicUrl: `https://x/storage/v1/object/public/anuncios/${c}` } }),
      remove: async (c) => { passos.push({ storage: 'remove', caminhos: c }); return { error: op.storageErro ? { message: 'fora do ar' } : null }; },
    }) },
  };
  return { db, passos };
}

test('apagarConta: o Mercado Premiado é solto por uma função só, nos dois caminhos, antes de apagar o perfil e de conferir os arquivos', async () => {
  for (const fica of [true, false]) {
    const { db, passos } = bancoAnotado({ perfilSai: !fica });
    await modulo(db).apagarConta('user_novo1');
    const onde = (acha) => passos.findIndex(acha);
    const solta = onde((p) => p.rpc === 'premiado_apagar_conta');
    assert.deepEqual(passos[solta]?.args, { p_usuario: 'user_novo1' }, 'só a conta que está saindo');
    assert.equal(passos.filter((p) => p.rpc === 'premiado_apagar_conta').length, 1);
    assert.ok(onde((p) => p.rpc === 'revogar_conta_definitivamente') < solta, 'a conta já revogada não ganha número enquanto sai');
    assert.ok(solta < onde((p) => p.tabela === 'perfis' && p.acao === 'delete'), 'antes de tentar apagar o perfil');
    assert.ok(solta < onde((p) => p.storage === 'list'), 'a foto de quem ganhou sai do banco antes de o arquivo ser conferido');
    assert.equal(passos.some((p) => p.tabela?.startsWith('premiado_')), false, 'nenhuma tabela do Premiado é mexida por fora da função');
    assert.equal(passos.some((p) => p.tabela === 'perfis' && p.acao === 'update'), fica, 'só a conta que fica é anonimizada');
  }
});

test('apagarConta: se o Mercado Premiado não soltar a conta, o perfil não é apagado e a limpeza tenta de novo', async () => {
  const { db, passos } = bancoAnotado({ rpcErro: 'premiado_apagar_conta' });
  await assert.rejects(modulo(db).apagarConta('user_novo1'), /fora do ar/);
  assert.equal(passos.some((p) => p.tabela === 'perfis' && p.acao), false);
  assert.ok(passos.some((p) => p.tabela === 'limpeza_arquivos' && p.acao === 'upsert'), 'a pasta já está na fila');
});

test('apagarDaFila: apaga o arquivo na hora e só então o tira da fila; em uso fica; se o armazenamento falhar, a fila guarda', async () => {
  const url = 'https://x/storage/v1/object/public/anuncios/user_novo1/premiado/admin-1.webp';
  const certo = bancoAnotado();
  await modulo(certo.db).apagarDaFila(url);
  assert.deepEqual(certo.passos, [{ rpc: 'urls_sem_uso' }, { storage: 'remove', caminhos: ['user_novo1/premiado/admin-1.webp'] },
    { tabela: 'limpeza_arquivos', acao: 'delete', valores: undefined, filtros: [['eq', 'url', url]] }]);
  const emUso = bancoAnotado({ emUso: url });
  await modulo(emUso.db).apagarDaFila(url);
  assert.equal(emUso.passos.some((p) => p.storage), false);
  const falhou = bancoAnotado({ storageErro: true });
  await assert.rejects(modulo(falhou.db).apagarDaFila(url), /fora do ar/);
  assert.equal(falhou.passos.some((p) => p.tabela === 'limpeza_arquivos'), false, 'continua na fila');
});
