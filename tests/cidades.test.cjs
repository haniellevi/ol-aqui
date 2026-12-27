const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup: render } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');
const { opcoesCidade, retornoCidade, linkCidades } = carregar('src/lib/cidades.ts');

const id = '11111111-1111-4111-8111-111111111111';
const regiao = { id: 'r', cidade: 'Bom Jesus', cidadeId: id };
const cidades = [
  { id: 'outra', nome: 'Bom Jesus', uf: 'GO', microrregiao_id: 'r' },
  { id, nome: 'Bom Jesus', uf: 'PI', microrregiao_id: 'r' },
  { id: 'sao', nome: 'São Felipe', uf: 'BA', microrregiao_id: 's' },
  { id: 'piata', nome: 'Piatã', uf: 'BA', microrregiao_id: 's' },
];

test('cidade atual vem primeiro pelo ID, sem confundir homônimas ou reordenar o cache', () => {
  const { opcoes, atualId } = opcoesCidade(cidades, regiao);
  assert.equal(atualId, id);
  assert.deepEqual(opcoes[0], cidades[1]);
  assert.equal(cidades[0].uf, 'GO');
  assert.equal(opcoesCidade(cidades, { id: 'r', cidadeSede: 'Bom Jesus' }).atualId, undefined);
  assert.equal(opcoesCidade(cidades, { id: 's', cidadeSede: 'Piatã' }).atualId, 'piata');
});

test('a troca preserva somente filtros das listagens e a desistência mantém a página e a cidade', () => {
  for (const rota of ['/busca', '/categorias', '/c/casa', '/c/casa/mesa']) {
    const destino = rota + '?q=mesa&c_cor=azul&c_cor=vermelha&visualizacao=grade';
    const origem = destino + '&cidade=Corrente&pagina=3';
    assert.equal(retornoCidade(origem, 'voltar'), origem);
    assert.equal(retornoCidade(origem + '&voltar=externo#filtros'), destino);
  }
  const lojas = '/lojas?nicho=casa&q=mesa&lojas=2&produtos=4';
  assert.equal(retornoCidade(lojas, 'voltar'), lojas);
  assert.equal(retornoCidade(lojas), '/lojas?nicho=casa&q=mesa');
  assert.equal(new URL(linkCidades(lojas), 'https://teste.invalid').searchParams.get('voltar'), lojas);
  for (const destino of ['https://outro.invalid', '//outro.invalid/busca', '/\\outro.invalid', '/%2foutro', '/c/%2e%2e/admin', '/admin', '/cidades']) {
    assert.equal(retornoCidade(destino), '/');
    assert.equal(retornoCidade(destino, 'voltar'), '/');
  }
});

async function pagina(busca, dados = cidades, parametros = {}) {
  const Cidades = carregar('src/app/(publico)/cidades/page.tsx', { '@/lib/falhas': { registrarFalha: async () => {} }, 'next/navigation': { unstable_rethrow: () => {} },
    react: { ...React, useState: () => React.useState(busca) },
    './actions': { escolherCidade: async () => assert.fail('Filtrar não pode trocar a cidade') },
    '@/lib/dados/regiao': {
      regiaoAtual: async () => regiao,
      listarCidadesAtivas: async () => { if (!dados) throw Error('rede'); return dados; },
    },
  }).default;
  return render(await Cidades({ searchParams: Promise.resolve(parametros) }));
}

test('uma busca local por nome ou UF, cidade atual única e saída para filtro sem resultado', async () => {
  const html = await pagina('', cidades, { voltar: '/busca?q=mesa&cidade=Corrente&pagina=2' });
  assert.match(html, /href="\/busca\?q=mesa&amp;cidade=Corrente&amp;pagina=2"/);
  assert.equal(html.match(/role="search"/g).length, 1);
  assert.equal(html.match(/aria-current="true"/g).length, 1);
  assert.equal(html.match(/name="cidade"/g).length, cidades.length);
  assert.match(await pagina('sao felipe ba'), /São Felipe/);
  const pi = await pagina('pi');
  assert.equal(pi.match(/name="cidade"/g).length, 1);
  assert.doesNotMatch(pi, /Piatã/);
  assert.match(await pagina('inexistente'), /Ver todas as cidades/);
  assert.match(await pagina('', []), /Nenhuma cidade disponível/);
  assert.match(await pagina('', null), /Não foi possível carregar as cidades.*Tentar novamente/s);
});

test('somente a escolha de cidade e região ativas altera o cookie', async () => {
  const gravados = [], filtros = [];
  let resposta = { data: null };
  const { escolherCidade } = carregar('src/app/(publico)/cidades/actions.ts', { '@/lib/falhas': { registrarFalha: async () => {} },
    'next/headers': { cookies: () => ({ set: (...args) => gravados.push(args) }) },
    'next/navigation': { redirect: url => { throw Error(url); }, unstable_rethrow: () => {} },
    '@/lib/dados/regiao': { COOKIE_CIDADE: 'olaki_cidade' },
    '@/lib/supabase/server': { createClient: async () => ({ from: () => ({
      select() { return this; }, eq(...par) { filtros.push(par); return this; }, maybeSingle: () => resposta,
    }) }) },
  });
  const form = new FormData();
  await assert.rejects(escolherCidade(form), { message: '/cidades?erro=1' });
  assert.deepEqual(filtros, []);
  form.set('cidade', id);
  await assert.rejects(escolherCidade(form), { message: '/cidades?erro=1' });
  assert.deepEqual(filtros, [['id', id], ['ativa', true], ['microrregioes.ativa', true]]);
  resposta = { error: 'falha' };
  await assert.rejects(escolherCidade(form), { message: '/cidades?erro=troca' });
  assert.deepEqual(gravados, []);
  resposta = { data: { id } };
  form.set('voltar', '/busca?q=mesa&cidade=Corrente&pagina=3');
  await assert.rejects(escolherCidade(form), { message: '/busca?q=mesa' });
  assert.equal(gravados.length, 1);
  assert.deepEqual(gravados[0].slice(0, 2), ['olaki_cidade', id]);
  assert.ok(gravados[0][2].httpOnly);
});

test('cookie com ID mantém a cidade e nome antigo ambíguo usa a região padrão', async () => {
  let salvo = id;
  const sede = { id: 'sede', nome: 'Região', cidade_sede: 'Sede' };
  const { regiaoAtual } = carregar('src/lib/dados/regiao.ts', {
    'next/headers': { cookies: () => ({ get: () => ({ value: salvo }) }) },
    '@/lib/supabase/server': { createClient: async () => ({ from: () => {
      let lista = cidades;
      return {
        select() { return this; },
        eq(k, v) { if (k === 'id' || k === 'nome') lista = lista.filter(c => c[k] === v); return this; },
        limit(n) { return { data: lista.slice(0, n).map(c => ({ ...c, microrregioes: { id: c.microrregiao_id } })) }; },
        maybeSingle() { return { data: sede }; },
      };
    } }) },
  });
  assert.equal((await regiaoAtual()).cidadeId, id);
  salvo = encodeURIComponent('São Felipe');
  assert.equal((await regiaoAtual()).cidadeId, 'sao');
  salvo = 'Bom Jesus';
  const padrao = await regiaoAtual();
  assert.equal(padrao.cidade, null);
  assert.equal(padrao.id, sede.id);
});

test('lista cada região uma vez e encontra a região pelo nome da cidade ou da região', async () => {
  const dados = cidades.map(c => ({ ...c, microrregioes: { nome: c.microrregiao_id === 'r' ? 'Sul' : 'Chapada' } }));
  const html = await pagina('', dados);
  assert.equal(html.match(/name="regiao"/g).length, 2);
  assert.match(await pagina('sao felipe', dados), /Chapada/);
  assert.doesNotMatch(await pagina('sao felipe', dados), />Sul</);
  assert.match(await pagina('chapada', dados), /value="s"[^>]*name="regiao"/);
  const locais = opcoesCidade(dados, { id: 's', cidadeSede: 'Piatã', todaRegiao: true });
  assert.equal(locais.atualId, undefined);
  assert.equal(locais.regioes[0].id, 's');
  assert.equal(retornoCidade('/?cidade=minha&ate=500&ordem=menor_preco&pagina=3'), '/?ate=500&ordem=menor_preco');
});

test('troca de região exige cidade ativa, persiste sem eleger a sede e não aceita duas escolhas', async () => {
  const sul = { id, slug: 'sul', nome: 'Sul', cidade_sede: 'Sede' };
  let salvo, ativa = false;
  const mocks = {
    'next/headers': { cookies: () => ({ get: () => ({ value: salvo }), set: (_, v) => { salvo = v; } }) },
    'next/navigation': { redirect: url => { throw Error(url); }, unstable_rethrow: () => {} },
    '@/lib/supabase/server': { createClient: async () => ({ from: () => ({
      select() { return this; }, eq(k, v) { this[k] = v; return this; },
      limit(n) {
        assert.equal(n, 1);
        assert.equal(this.microrregiao_id, id);
        assert.equal(this.ativa, true);
        assert.equal(this['microrregioes.ativa'], true);
        const data = ativa ? { id: 'outra', nome: 'Outra', microrregioes: sul } : null;
        return { data: data ? [data] : [], maybeSingle: () => ({ data }) };
      },
    }) }) },
  };
  const { escolherCidade } = carregar('src/app/(publico)/cidades/actions.ts', { '@/lib/falhas': { registrarFalha: async () => {} }, '@/lib/supabase/server': { createClient: async () => { throw new Error('banco não usado neste teste'); } }, 'next/headers': { headers: async () => new Headers(), cookies: async () => ({ get: () => undefined, getAll: () => [], set() {} }) }, 'next/navigation': { unstable_rethrow: () => {} }, ...mocks,});
  const { regiaoAtual } = carregar('src/lib/dados/regiao.ts', mocks, { opcionais: ['next/navigation'] });
  const form = new FormData();
  form.set('regiao', id);
  await assert.rejects(escolherCidade(form), { message: '/cidades?erro=1' });
  ativa = true;
  form.set('cidade', id);
  await assert.rejects(escolherCidade(form), { message: '/cidades?erro=1' });
  assert.equal(salvo, undefined);
  form.delete('cidade');
  form.set('voltar', '/busca?q=mesa&cidade=Outra&pagina=3');
  await assert.rejects(escolherCidade(form), { message: '/busca?q=mesa' });
  assert.equal(salvo, 'regiao:' + id);
  const local = await regiaoAtual();
  assert.equal(local.id, id);
  assert.equal(local.cidade, null);
  assert.equal(local.todaRegiao, true);
  assert.equal(carregar('src/components/busca/parametros.ts').lugarDaRegiao(local), 'Sul');
});
