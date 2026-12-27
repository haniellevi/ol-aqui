const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

const id = '91100000-0000-4000-a000-000000000001';
const regiao = '91100000-0000-4000-a000-000000000002';
const loja = {
  id, nome_loja: 'Loja modelo', contato_nome: 'Maria', microrregiao_id: regiao,
  etapa: 'visita', etapa_desde: '2026-03-14', proximo_em: '2026-03-16', proximo_passo: 'Ligar',
  whatsapp: '558933330000', origem: 'anterior',
};

async function abrir(tela, { filtros = {}, falha, vazio } = {}) {
  const dados = {
    funil_etapas: [
      { codigo: 'visita', nome: 'Visita', ativa: true, tipo: 'aberta' },
      { codigo: 'saiu', nome: 'Desistiu', ativa: false, tipo: 'perdido' },
    ],
    microrregioes: [{ id: regiao, nome: 'Região modelo' }],
    equipe: [{ usuario_id: 'user_Equipe', perfis: { nome: 'Pessoa da equipe' } }],
    funil_lojistas: vazio ? [] : [loja],
    funil_notas: [{ id, texto: 'Primeira visita', automatica: true, criado_em: '2026-03-14T17:25:00Z' }],
  };
  const consultas = [];
  const supabase = {
    from(tabela) {
      assert.notEqual(tabela, 'perfis', 'A sessão de usuário não tem leitura de perfis.e_admin');
      return {
        data: dados[tabela] ?? [], error: tabela === falha,
        select(_, opcoes) {
          if (opcoes?.head) {
            this.error = falha === 'totais';
            this.count = this.error ? null : 1;
          }
          return this;
        },
        order() { return this; },
        limit() { return this; },
        maybeSingle() { this.data = this.data[0]; return this; },
        eq(k, v) { if (this.count === undefined) consultas.push([k, v]); return this; },
        in(k, v) { consultas.push([k, v]); return this; },
        or(filtro) { consultas.push(filtro); return this; },
      };
    },
  };
  const pagina = carregar(`src/app/admin/funil/${tela}page.tsx`, { 'next/navigation': {},
    '@/lib/admin/equipe': { exigirTela: async chave => { assert.equal(chave, 'funil'); return { supabase }; } },
    '@/lib/admin/hoje': { hojeLocal: () => '2026-03-17' },
    './actions': new Proxy({}, { get: () => async () => assert.fail('Gravação indevida') }),
  }, { opcionais: ['next/navigation', '@/lib/admin/hoje'] }).default;
  const html = renderToStaticMarkup(await pagina({ searchParams: Promise.resolve(filtros), params: Promise.resolve({ id }) }));
  return { html, consultas };
}

test('captação reúne busca, etapa e região em um GET e mantém etapas inativas com contatos', async () => {
  const { html, consultas } = await abrir('', { filtros: { regiao, etapa: 'visita', q: 'Maria' } });
  assert.equal((html.match(/role="search"/g) ?? []).length, 1);
  assert.match(html, /action="\/admin\/funil" method="get"/);
  assert.match(html, /Visita \(1\)/);
  assert.match(html, /Desistiu \(1\)/);
  assert.match(html.replace(/<[^>]+>/g, ''), /Atrasado 16\/03 · Ligar/);
  assert.match(html, /Limpar filtros/);
  assert.match(html, /wa.me\/558933330000/);
  assert.doesNotMatch(html, /overflow-x-auto/);
  assert.deepEqual(consultas.slice(0, 2), [['etapa', 'visita'], ['microrregiao_id', regiao]]);
  assert.match(consultas[2], /contato_nome.ilike."%Maria%"/);
});

test('a lista padrão exclui perdas e distingue falhas de contagem, consulta e ausência de resultados', async () => {
  const parcial = await abrir('', { falha: 'totais' });
  assert.deepEqual(parcial.consultas[0], ['etapa', ['visita']]);
  assert.match(parcial.html, /Contagens por etapa indisponíveis/);
  assert.match(parcial.html, /Loja modelo/);
  assert.doesNotMatch(parcial.html, /Visita \(0\)/);
  const erro = await abrir('', { falha: 'funil_lojistas', filtros: { etapa: 'visita' } });
  assert.match(erro.html, /href="\/admin\/funil\?etapa=visita"/);
  assert.doesNotMatch(erro.html, /Nenhum contato/);
  const vazio = await abrir('', { vazio: true, filtros: { q: 'Ausente' } });
  assert.match(vazio.html, /Nenhum contato com esses filtros/);
  assert.match(vazio.html, /Ver contatos em andamento/);
});

test('novo contato mostra campos essenciais e mantém os opcionais no formulário', async () => {
  const { html } = await abrir('novo/');
  assert.match(html, /<form[^>]*method="post"/);
  const essenciais = html.split('<details')[0];
  for (const campo of ['nome_loja', 'whatsapp', 'regiao', 'etapa']) assert.ok(essenciais.includes(`name="${campo}"`));
  assert.doesNotMatch(essenciais, /name="nota"/);
  assert.match(html, /value="user_Equipe">Pessoa da equipe/);
  for (const campo of ['cidade', 'categoria', 'origem', 'responsavel', 'nota', 'proximo_em']) assert.ok(html.includes(`name="${campo}"`));
});

test('ficha preserva valores antigos e hora local, sem permitir edição parcial quando faltam opções', async () => {
  const { html } = await abrir('[id]/');
  assert.match(html, /16\/03\/2026/);
  assert.match(html, /14:25/);
  assert.match(html, /value="anterior" selected=""/);
  assert.match(html, /\(89\) 3333-0000/);
  assert.doesNotMatch(html, /name="nota"/);
  const erro = await abrir('[id]/', { falha: 'categorias' });
  assert.match(erro.html, /Não foi possível carregar as opções/);
  assert.doesNotMatch(erro.html, /Salvar alterações/);
  assert.match(erro.html, /Primeira visita/);
});
