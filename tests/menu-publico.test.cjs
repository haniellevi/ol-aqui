const { test } = require('node:test');
const assert = require('node:assert/strict');
const { carregar } = require('./carregar.cjs');

test('menu reutiliza só listas completas e independentes durante 30 segundos', async (t) => {
  let tempo = 100, chamadas = 0;
  t.mock.method(Date, 'now', () => tempo);
  const { menuPublico } = carregar('src/lib/dados/menu-publico.ts');
  const ler = menuPublico(async () => {
    chamadas++;
    if (chamadas === 1) throw Error('indisponível');
    return chamadas === 2 ? [] : [{ filhas: [chamadas] }];
  });
  await assert.rejects(ler(), /indisponível/);
  assert.deepEqual(await ler(), []);
  (await ler())[0].filhas.push(999);
  tempo += 29999;
  assert.deepEqual(await ler(), [{ filhas: [3] }]);
  tempo++;
  assert.deepEqual(await ler(), [{ filhas: [4] }]);
});

test('o menu público não busca nem transmite o token da pessoa', async () => {
  let leu = false;
  const { createClient } = carregar('src/lib/supabase/server.ts', {
    '@clerk/nextjs/server': { auth: async () => { leu = true; return { getToken: async () => 'sessao' }; } },
    '@supabase/supabase-js': { createClient: (_url, _chave, opcoes) => opcoes },
  });
  assert.equal(await (await createClient('publico')).accessToken(), null);
  assert.equal(leu, false);
  assert.equal(await (await createClient()).accessToken(), 'sessao');
});

test('busca filtra as cidades do menu por região e o cadastro continua com leitura direta', async () => {
  const acessos = [];
  const cidades = [{nome:'A',microrregiao_id:'1'}, {nome:'B',microrregiao_id:'2'}];
  const { listarCidadesAtivas, listarCidades } = carregar('src/lib/dados/regiao.ts', {
    'next/headers': {},
    '@/lib/supabase/server': { createClient: async acesso => {
      acessos.push(acesso);
      return { from: () => ({ data: cidades, select(){return this;}, eq(){return this;}, order(){return this;} }) };
    } },
  });
  assert.equal((await listarCidadesAtivas('menu')).length, 2);
  assert.deepEqual(await listarCidades('2','menu'), [cidades[1]]);
  await listarCidades('1');
  assert.deepEqual(acessos, ['publico', undefined]);
});

test('balão não repete a consulta de perfil existente e ainda recupera o cadastro atrasado', async () => {
  let criou = 0, leituras = 0, faltando = false;
  const { GET } = carregar('src/app/api/aki/route.ts', {
    '@clerk/nextjs/server': { auth: async () => ({ userId:'exemplo' }) },
    '@/lib/perfil': { garantirPerfil: async () => { criou++; faltando = false; } },
    '@/lib/aki/motor': { estadoAki: async () => { leituras++; return { motivo: faltando ? 'sem_perfil' : null }; } },
    '@/lib/supabase/server': {}, '@/lib/aki/textos': {}, '@/lib/aki/validar': {},
  });
  const req = new Request('https://exemplo.invalid/api/aki');
  await GET(req);
  assert.deepEqual([criou, leituras],[0,1]);
  faltando = true;
  assert.equal((await (await GET(req)).json()).motivo, null);
  assert.deepEqual([criou, leituras],[1,3]);
});
