const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { carregar } = require('./carregar.cjs');

// Mercado Premiado: página explicativa, dúvidas e regulamento. Dados sempre inventados.

const REGIAO = '90000000-0000-4000-a000-000000000001';
const OUTRA = '90000000-0000-4000-a000-000000000002';
const FECHA = '2027-02-06T00:00:00-03:00'; // o último dia é a sexta, 5 de fevereiro
const DESLIGADO = { ligado: false, fechaEm: null, premio: null, ultimo: null, esperando: null };
const LIGADO = { ligado: true, fechaEm: FECHA, premio: null, ultimo: null, esperando: null };
const PREMIO = { titulo: 'Bicicleta aro 29', texto: 'Com capacete.', foto: 'https://fotos.test/b.webp', loja: { nome: 'Loja Boa', slug: 'loja-boa' } };
const AJUSTES = {
  'premiado.numeros_captura': 1, 'premiado.numeros_indicou': 5, 'premiado.numeros_indicado': 2, 'premiado.numeros_anuncio_primeiro': 5,
  'premiado.numeros_anuncio_outros': 1, 'premiado.numeros_loja': 5, 'premiado.loja_anuncios_minimo': 3, 'premiado.numeros_radar': 3,
  'premiado.numeros_vendido': 1, 'premiado.vendidos_maximo': 5, 'premiado.anuncio_dias_minimo': 7, 'premiado.dias_captura': [1, 5],
  'premiado.limite_periodo': 0, 'premiado.exigir_acao_real': false,
};
const DUVIDAS = {
  categorias: [{ slug: 'vender', nome: 'Como vender' }, { slug: 'premiado', nome: 'Mercado Premiado' }],
  perguntas: [
    { id: '1', categoria: 'vender', pergunta: 'Como anunciar?', resposta: 'Use fotos nítidas.' },
    { id: '2', categoria: 'premiado', pergunta: 'Como sai o ganhador?', resposta: 'Pelo **resultado** da Loteria Federal.' },
  ],
};
const visivel = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1');
const laranjas = (html) => html.split('bg-laranja ').length - 1;
const ajustes = (mais = {}) => new Map(Object.entries({ ...AJUSTES, ...mais }));

// ---------------------------------------------------------------- tabela

const montar = (mais) => carregar('src/lib/premiado/tabela.ts').montarTabela(ajustes(mais));
const linhas = (mais) => montar(mais).linhas.map((l) => `${l.texto}: ${l.quantidade} (${l.condicao})`);
const linha = (acao, mais) => montar(mais).linhas.find((l) => l.acao === acao);

test('tabela: uma linha por ação, em forma de convite, com a quantidade e a condição do painel', () => {
  assert.deepEqual(linhas(), [
    'Pegar o número do dia: 1 (1 vez por dia, na segunda e na sexta.)',
    'Indicar um amigo: 5 (Por amigo, quando ele confirmar o WhatsApp.)',
    'Entrar pelo link de um amigo: 2 (1 vez, em conta nova, quando confirmar o WhatsApp.)',
    'Publicar um anúncio: 5 (No primeiro anúncio desta lista. Nos outros, 1. Se apagar antes de 7 dias sem ter vendido, perde.)',
    'Criar uma loja: 5 (1 vez, quando ela tiver 3 anúncios aprovados.)',
    'Pedir no Radar: 3 (1 vez por lista, quando o pedido for ao ar.)',
    'Marcar um anúncio como vendido: 1 (Até 5 anúncios por lista.)',
  ]);
  assert.equal(montar().limite, 0);
});

test('tabela: quantidade 0 tira a linha, uma por uma', () => {
  const todas = montar().linhas.map((l) => l.acao);
  for (const [chave, acao] of [['captura', 'captura'], ['indicou', 'indicou'], ['indicado', 'indicado'], ['loja', 'loja'], ['radar', 'radar'], ['vendido', 'vendido']]) {
    assert.deepEqual(montar({ [`premiado.numeros_${chave}`]: 0 }).linhas.map((l) => l.acao), todas.filter((a) => a !== acao), chave);
  }
  assert.equal(linha('vendido', { 'premiado.vendidos_maximo': 0 }), undefined, 'até 0 por lista: ninguém ganha');
  assert.equal(linha('captura', { 'premiado.dias_captura': [] }), undefined, 'sem dia marcado');
  assert.deepEqual(montar(Object.fromEntries(Object.keys(AJUSTES).filter((c) => c.includes('numeros_')).map((c) => [c, 0]))).linhas, []);
});

test('tabela: primeiro anúncio e os outros, com um deles em zero', () => {
  const sem = { 'premiado.anuncio_dias_minimo': 0 };
  assert.equal(linha('anuncio', { ...sem, 'premiado.numeros_anuncio_outros': 0 }).condicao, 'Só no primeiro anúncio desta lista.');
  assert.deepEqual([linha('anuncio', { ...sem, 'premiado.numeros_anuncio_outros': 5 })].map((l) => [l.quantidade, l.condicao]), [[5, 'Por anúncio aprovado.']]);
  // No banco, com o primeiro em zero, o anúncio seguinte continua sendo "o primeiro": ninguém ganha (teste 943).
  assert.equal(linha('anuncio', { 'premiado.numeros_anuncio_primeiro': 0 }), undefined);
  assert.match(linha('anuncio', { 'premiado.anuncio_dias_minimo': 1 }).condicao, /antes de 1 dia sem/);
});

test('tabela: dias, mínimo da loja, limite e a ação do amigo mudam com o painel', () => {
  const dias = (d) => linha('captura', { 'premiado.dias_captura': d }).condicao;
  assert.equal(dias([0]), '1 vez por dia, no domingo.');
  assert.equal(dias([0, 6, 3]), '1 vez por dia, na quarta, no sábado e no domingo.');
  assert.equal(dias([5, 1, 5]), '1 vez por dia, na segunda e na sexta.');
  assert.equal(dias([0, 1, 2, 3, 4, 5, 6]), '1 vez por dia, todos os dias.');
  assert.equal(linha('loja', { 'premiado.loja_anuncios_minimo': 1 }).condicao, '1 vez, quando ela tiver 1 anúncio aprovado.');
  assert.equal(linha('loja', { 'premiado.loja_anuncios_minimo': 0 }).condicao, '1 vez por loja.');
  assert.equal(linha('vendido', { 'premiado.vendidos_maximo': 1 }).condicao, '1 anúncio por lista.');
  assert.equal(montar({ 'premiado.limite_periodo': 50 }).limite, 50);
  const exige = { 'premiado.exigir_acao_real': true };
  assert.equal(linha('indicou', exige).condicao, 'Por amigo, quando ele confirmar o WhatsApp e anunciar, pedir no Radar ou favoritar um anúncio.');
  assert.match(linha('indicado', exige).condicao, /confirmar o WhatsApp e anunciar, pedir no Radar ou favoritar um anúncio\.$/);
});

test('tabela: ajuste ausente ou estragado, qualquer um, nunca vira número inventado', () => {
  const { montarTabela, CHAVES_TABELA } = carregar('src/lib/premiado/tabela.ts');
  assert.deepEqual([...CHAVES_TABELA].sort(), Object.keys(AJUSTES).sort());
  assert.equal(montarTabela(new Map()), null);
  for (const chave of CHAVES_TABELA) {
    const sem = ajustes(); sem.delete(chave);
    assert.equal(montarTabela(sem), null, `${chave} ausente`);
    for (const ruim of ['5', -1, 1.5, NaN, {}, null, [7], ['1']]) assert.equal(montarTabela(ajustes({ [chave]: ruim })), null, `${chave}: ${JSON.stringify(ruim)}`);
  }
  for (const chave of CHAVES_TABELA.filter((c) => c !== 'premiado.exigir_acao_real')) assert.equal(montarTabela(ajustes({ [chave]: true })), null, chave);
});

test('ajustes: uma consulta só, e a exceção da região vale mais que o geral', async () => {
  let consultas = 0;
  const { configsPublicas } = carregar('src/lib/dados/paginas.ts', {
    '@clerk/nextjs/server': {}, 'next/navigation': { unstable_rethrow() {} }, '@/lib/falhas': { registrarFalha: async () => {} },
    '@/lib/supabase/server': { createClient: async () => ({ from: () => ({ select: () => ({ in: async () => {
      consultas++;
      return { error: null, data: [
        { chave: 'premiado.numeros_radar', valor: 3, microrregiao_id: null }, { chave: 'premiado.numeros_radar', valor: 9, microrregiao_id: REGIAO },
        { chave: 'premiado.numeros_loja', valor: 5, microrregiao_id: null }, { chave: 'premiado.numeros_loja', valor: 8, microrregiao_id: OUTRA },
      ] };
    } }) }) }) },
  });
  const m = await configsPublicas(['premiado.numeros_radar', 'premiado.numeros_loja'], REGIAO);
  assert.deepEqual([m.get('premiado.numeros_radar'), m.get('premiado.numeros_loja'), consultas], [9, 5, 1]);
});

// ---------------------------------------------------------------- simulador

const simulador = (digitado = '') => renderToStaticMarkup(React.createElement(
  carregar('src/components/premiado/simulador.tsx', { react: { ...React, useState: () => React.useState(digitado) } }).Simulador,
));
const resultadoDe = (html) => visivel(html.match(/<p[^>]*role="status"[^>]*>([\s\S]*?)<\/p>/)[1]).trim();

test('simulador: seis números de exemplo, campo de números com rótulo e nenhum ganhador antes de digitar', () => {
  const html = simulador();
  assert.match(html, />Exemplo</);
  assert.match(html, /<label[^>]*for="campo-resultado"/);
  assert.match(html, /inputMode="numeric"/i);
  assert.match(visivel(html), /5 últimos dígitos do resultado/);
  const numeros = [...html.matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g)].map((m) => visivel(m[1]).trim());
  assert.equal(numeros.length, 6);
  for (const n of numeros) assert.match(n, /^\d{5}$/);
  assert.ok(numeros.includes('00010') && numeros.includes('00020'));
  assert.doesNotMatch(resultadoDe(html), /vence o/i);
});

test('simulador: o mais próximo vence, com a distância; no empate vence o maior', () => {
  assert.equal(resultadoDe(simulador('00015')), 'O 00010 e o 00020 ficaram a 5 de distância. Vence o maior: 00020.');
  assert.equal(resultadoDe(simulador('00012')), 'Vence o 00010, a 2 de distância.');
  assert.equal(resultadoDe(simulador('00020')), 'Vence o 00020, igual ao resultado.');
  assert.doesNotMatch(resultadoDe(simulador('99999')), /00010/, '99999 e 00000 não são vizinhos');
  assert.match(simulador('00015'), /<li[^>]*bg-selecao[^>]*>(?:(?!<\/li>).)*00020/);
});

test('simulador: menos de 5 dígitos ou colar os 6 da Loteria não mostra ganhador, e diz o que fazer', () => {
  for (const pouco of ['0', '0001']) {
    assert.equal(resultadoDe(simulador(pouco)), 'Digite os 5 dígitos.');
    assert.doesNotMatch(simulador(pouco), /bg-selecao|vence o/i);
  }
  const colado = simulador('033701');
  assert.equal(resultadoDe(colado), 'Use só os 5 últimos: 33701.');
  assert.match(colado, /value="033701"/, 'o que a pessoa colou continua à vista');
  assert.doesNotMatch(colado, /bg-selecao|vence o/i);
});

// ---------------------------------------------------------------- página

const VISITANTE = { userId: null };
const conta = (mais = {}) => ({ userId: 'user_a', perfil: { microrregiao_id: REGIAO, e_admin: false, ...mais } });
function preparar({ quem = VISITANTE, resumo = LIGADO, config = {}, ajuda = DUVIDAS, regiao = { id: REGIAO, nome: 'Extremo Sul', cidadeSede: 'Corrente' } } = {}) {
  const lidos = [];
  const modulo = carregar('src/app/(publico)/mercado-premiado/page.tsx', {
    'next/navigation': { unstable_rethrow() {} }, '@/lib/falhas': { registrarFalha: async () => {} },
    '@clerk/nextjs/server': { auth: async () => ({ userId: quem.userId }) },
    '@/lib/supabase/server': { createClient: async () => ({
      rpc: async (nome) => { assert.equal(nome, 'meu_perfil'); lidos.push('perfil'); if (quem.perfil instanceof Error) return { data: null, error: quem.perfil }; return { data: quem.perfil ? [quem.perfil] : [], error: null }; },
      from: (t) => { assert.equal(t, 'microrregioes', 'loja e plano não entram: se eles falham, quem tem conta vê a página do mesmo jeito'); lidos.push('nome'); return { select: () => ({ eq: (c, v) => ({ maybeSingle: async () => ({ data: { nome: `Região ${v.slice(-1)}` }, error: null }) }) }) }; },
    }) },
    '@/lib/dados/regiao': { regiaoAtual: async () => { lidos.push('regiao'); if (regiao instanceof Error) throw regiao; return regiao; } },
    '@/lib/dados/premiado': { lerResumoPremiado: async (r) => { lidos.push(r); return resumo; } },
    '@/lib/dados/paginas': { configsPublicas: async (chaves, r) => { assert.equal(await r, quem.perfil?.microrregiao_id ?? regiao?.id ?? null); return config === null ? new Map() : ajustes(config); }, ajudaCompleta: async () => ajuda },
  });
  return { ...modulo, lidos };
}
async function pagina(op = {}, params = {}) {
  const p = preparar(op);
  return { html: renderToStaticMarkup(await p.default({ searchParams: Promise.resolve(params) })), meta: await p.generateMetadata(), lidos: p.lidos };
}

test('página ligada, visitante: prêmio, fechamento, passos, tabela, simulador, último sorteio, dúvidas e regulamento, nesta ordem', async () => {
  const ultimo = { numeroLoteria: '12345', numeroGanhador: '12340', nome: 'Ana', cidade: 'Corrente', foto: null, extracaoEm: '2027-01-06', vizinhos: [] };
  const { html, meta, lidos } = await pagina({ resumo: { ...LIGADO, premio: PREMIO, ultimo } });
  const texto = visivel(html);
  const ordem = ['Bicicleta aro 29', 'sexta, 5 de fevereiro', 'Participar', 'Faça algo no site', 'Junte números', 'Confira o resultado', 'Publicar um anúncio', '00010', 'Último sorteio', 'Como sai o ganhador?', 'regulamento'];
  let depois = 0;
  for (const t of ordem) { const em = texto.indexOf(t, depois); assert.ok(em >= 0, `"${t}" fora de ordem`); depois = em + t.length; }
  assert.match(texto, /Extremo Sul/);
  assert.match(html, /<h1[^>]*>Mercado Premiado<\/h1>/);
  assert.match(html, /<img[^>]*alt="[^"]*Bicicleta aro 29[^"]*"/);
  assert.match(html, /href="\/loja\/loja-boa"/);
  assert.match(html, /<th[^>]*scope="col"[\s\S]*<th[^>]*scope="row"/);
  assert.match(html, /href="\/mercado-premiado\/regulamento"/);
  assert.equal(laranjas(html), 1);
  assert.match(html, /<a[^>]*bg-laranja [^>]*href="\/entrar\?redirect_url=%2Fminha-conta%2Fnumeros"|<a[^>]*href="\/entrar\?redirect_url=%2Fminha-conta%2Fnumeros"[^>]*bg-laranja /);
  assert.match(html, /<strong[^>]*>resultado<\/strong>/, 'resposta passa pelo leitor de texto');
  assert.doesNotMatch(texto, /Como anunciar\?|Prévia|amigo te convidou/);
  assert.equal(meta.robots, undefined);
  assert.equal(meta.alternates.canonical, '/mercado-premiado');
  assert.ok(!lidos.includes('perfil') && !lidos.includes('nome'), 'visitante não paga leitura a mais');
});

test('página ligada, com conta: região do perfil, "Ver meus números" e convite ignorado', async () => {
  const { html, lidos } = await pagina({ quem: conta({ microrregiao_id: OUTRA }) }, { convite: '1' });
  assert.match(html, /<a[^>]*href="\/minha-conta\/numeros"[^>]*>[\s\S]*?Ver meus números/);
  assert.match(visivel(html), /Região 2/);
  assert.equal(laranjas(html), 1);
  assert.doesNotMatch(visivel(html), /amigo te convidou|Participar/);
  assert.ok(lidos.includes(OUTRA) && !lidos.includes(REGIAO) && !lidos.includes('regiao'));
});

test('perfil ainda sem cadastro ou sem região: vale a região que a pessoa está vendo', async () => {
  for (const quem of [{ userId: 'user_a' }, conta({ microrregiao_id: null })]) assert.ok((await pagina({ quem })).lidos.includes(REGIAO));
});

test('convite sem conta: quantidade do painel; zero, sem leitura e ação obrigatória mudam a frase', async () => {
  const frase = async (config) => visivel((await pagina({ config }, { convite: '1' })).html).match(/Seu amigo te convidou\.[^.]*\./)[0];
  assert.equal(await frase({}), 'Seu amigo te convidou. Crie a conta, confirme o WhatsApp e ganhe 2 números.');
  assert.equal(await frase({ 'premiado.numeros_indicado': 1 }), 'Seu amigo te convidou. Crie a conta, confirme o WhatsApp e ganhe 1 número.');
  assert.equal(await frase({ 'premiado.exigir_acao_real': true }), 'Seu amigo te convidou. Crie a conta, confirme o WhatsApp e ganhe 2 números quando anunciar, pedir no Radar ou favoritar um anúncio.');
  for (const config of [{ 'premiado.numeros_indicado': 0 }, null]) assert.equal(await frase(config), 'Seu amigo te convidou. Crie a conta e confirme o WhatsApp para participar.');
  assert.doesNotMatch(visivel((await pagina()).html), /amigo te convidou/);
});

test('sem prêmio cadastrado, com limite por pessoa e sem dúvidas', async () => {
  const { html } = await pagina({ config: { 'premiado.limite_periodo': 50, 'premiado.numeros_radar': 0 }, ajuda: { categorias: [], perguntas: [] } });
  const texto = visivel(html);
  assert.match(texto, /O prêmio deste mês ainda não foi divulgado\./);
  assert.match(texto, /até 50 números/);
  assert.match(texto, /confirmou o WhatsApp/);
  assert.doesNotMatch(texto, /Dúvidas|Pedir no Radar|Último sorteio/);
  const oculto = { ...DUVIDAS, categorias: DUVIDAS.categorias.filter((c) => c.slug !== 'premiado') };
  assert.doesNotMatch(visivel((await pagina({ ajuda: oculto })).html), /Dúvidas|Como sai o ganhador/, 'assunto desligado no painel');
});

test('ajuste que não carregou: a tabela dá lugar a um aviso, sem número nenhum', async () => {
  for (const config of [null, { 'premiado.numeros_loja': 'cinco' }]) {
    const { html } = await pagina({ config });
    assert.match(visivel(html), /Não conseguimos carregar a tabela/);
    assert.match(html, /<a[^>]*href="\/mercado-premiado"[^>]*>[\s\S]*?Tentar de novo/);
    assert.doesNotMatch(html, /<table|cinco/);
    assert.match((await pagina({ config }, { convite: '1' })).html, /href="\/mercado-premiado\?convite=1"[^>]*>[\s\S]*?Tentar de novo/);
    assert.equal(laranjas(html), 1);
  }
});

test('desligado, falha e prévia da equipe são três telas diferentes', async () => {
  const REGRAS = /Publicar um anúncio|Como funciona|Participar|regulamento/;
  for (const quem of [VISITANTE, conta()]) {
    const { html, meta } = await pagina({ quem, resumo: DESLIGADO }, { convite: '1' });
    assert.match(visivel(html), /O Mercado Premiado não está aberto em (Extremo Sul|Região 1) agora\./);
    assert.match(html, /<h1[^>]*>Mercado Premiado<\/h1>/);
    assert.match(html, /<a[^>]*href="\/"[^>]*>[\s\S]*?Ver anúncios/);
    assert.doesNotMatch(visivel(html), REGRAS);
    assert.doesNotMatch(visivel(html), /amigo te convidou|Prévia/);
    assert.equal(meta.robots.index, false);
  }
  for (const op of [{ resumo: null }, { regiao: new Error('rede') }, { quem: { userId: 'user_a', perfil: new Error('rede') } }]) {
    const { html, meta } = await pagina(op);
    assert.match(visivel(html), /Não conseguimos carregar/);
    assert.match(html, /<a[^>]*href="\/mercado-premiado"[^>]*>[\s\S]*?Tentar de novo/);
    assert.doesNotMatch(visivel(html), /não está aberto|Publicar um anúncio/);
    assert.equal(meta.robots, undefined, 'falha passageira não tira a página da busca');
    assert.match((await pagina(op, { convite: '1' })).html, /href="\/mercado-premiado\?convite=1"[^>]*>[\s\S]*?Tentar de novo/);
  }
  assert.match(visivel((await pagina({ regiao: null })).html), /não está aberto em sua região agora/);
  const previa = await pagina({ quem: conta({ e_admin: true }), resumo: DESLIGADO });
  assert.match(visivel(previa.html), /Prévia: só a equipe vê esta página\. O Mercado Premiado está desligado em Região 1\./);
  assert.match(visivel(previa.html), /Publicar um anúncio[\s\S]*Como sai o ganhador\?/);
  assert.doesNotMatch(previa.html, /href="\/minha-conta\/numeros"/, 'Meus números não abre com o programa desligado');
  assert.doesNotMatch(visivel(previa.html), /ainda não foi divulgado/, 'o banco não conta o prêmio com o programa desligado');
  assert.equal(previa.meta.robots.index, false);
  assert.doesNotMatch(visivel((await pagina({ quem: conta({ e_admin: true }) })).html), /Prévia/);
});

test('resumo que falhou é nulo para a página e continua "desligado" para quem já usava', async () => {
  const ler = (rpc) => carregar('src/lib/dados/premiado.ts', {
    'next/navigation': { unstable_rethrow() {} }, '@clerk/nextjs/server': {}, '@/lib/falhas': { registrarFalha: async () => {} },
    '@/lib/premiado/indicacao': { ESPERA_MAXIMA_MS: 3000 },
    '@/lib/supabase/server': { createClient: async () => ({ rpc: () => ({ abortSignal: async () => rpc }) }) },
  });
  const falha = ler({ data: null, error: { code: '57014' } });
  assert.deepEqual([await falha.lerResumoPremiado(REGIAO), await falha.resumoPremiado(REGIAO)], [null, DESLIGADO]);
  const fora = ler({ data: { ligado: false }, error: null });
  assert.deepEqual([await fora.lerResumoPremiado(REGIAO), await fora.resumoPremiado(REGIAO)], [DESLIGADO, DESLIGADO]);
});

test('página ligada: lista fechada esperando o resultado tem um cartão curto, antes do último sorteio', async () => {
  const ultimo = { numeroLoteria: '12345', numeroGanhador: '12340', nome: 'Ana', cidade: 'Corrente', foto: null, extracaoEm: '2027-01-06', vizinhos: ['12340', '12351'] };
  const texto = visivel((await pagina({ resumo: { ...LIGADO, ultimo, esperando: '2027-02-05' } })).html);
  assert.match(texto, /A lista que fechou em 5 de fevereiro está esperando a confirmação do resultado\./);
  assert.ok(texto.indexOf('está esperando') < texto.indexOf('Último sorteio'));
  assert.match(texto, /Ver os 2 números mais próximos/);
  assert.doesNotMatch(visivel((await pagina({ resumo: LIGADO })).html), /está esperando/);
});

// ---------------------------------------------------------------- links do site

test('o sorteio existe: a trava saiu do código, e os passos não prometem mais do que a lista atual', async () => {
  const regras = carregar('src/lib/premiado/regras.ts');
  assert.ok(!('SORTEIO_PRONTO' in regras) && !('AVISO_SORTEIO' in regras));
  assert.match(visivel((await pagina()).html), /Eles valem para o sorteio desta lista\./);
});

test('a página pública está pronta, e o rodapé só leva a ela com o programa ligado', () => {
  assert.equal(carregar('src/lib/premiado/regras.ts').PAGINA_PUBLICA_PRONTA, true);
  const { RodapeInicio } = carregar('src/components/paginas/rodape-inicio.tsx');
  const rodape = (props) => renderToStaticMarkup(React.createElement(RodapeInicio, props));
  assert.match(rodape({ premiado: true }), /<a[^>]*href="\/mercado-premiado"[^>]*>Mercado Premiado<\/a>/);
  for (const props of [{}, { premiado: false }]) assert.doesNotMatch(rodape(props), /premiado/i);
});

test('mapa do site: só com o programa ligado na região-piloto', async () => {
  for (const [resumo, tem] of [[LIGADO, true], [DESLIGADO, false]]) {
    const { default: sitemap } = carregar('src/app/sitemap.ts', {
      '@/lib/dados/categorias': { listarCategorias: async () => [] }, '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: REGIAO }) },
      '@/lib/dados/catalogo': { lojasCatalogo: async () => [], anunciosCatalogo: async () => [] },
      '@/lib/dados/premiado': { resumoPremiado: async (r) => { assert.equal(r, REGIAO); return resumo; } },
      'next/navigation': { unstable_rethrow() {} }, '@/lib/falhas': { registrarFalha: async () => {} },
    });
    const caminhos = (await sitemap()).map((i) => new URL(i.url).pathname);
    assert.equal(caminhos.includes('/mercado-premiado'), tem);
    assert.ok(!caminhos.includes('/mercado-premiado/regulamento'));
  }
});

test('Ajuda: o assunto do Mercado Premiado, e a busca nele, só com o programa ligado', async () => {
  const ajuda = async (resumo) => {
    let recebido;
    const { default: Ajuda } = carregar('src/app/(publico)/ajuda/page.tsx', {
      './lista-ajuda': { ListaAjuda: (p) => { recebido = p; return null; } },
      '@/lib/dados/regiao': { regiaoAtual: async () => ({ id: REGIAO, nome: 'Extremo Sul', cidadeSede: 'Corrente' }) },
      '@/lib/dados/premiado': { resumoPremiado: async (r) => { assert.equal(r, REGIAO); return resumo; } },
      '@/lib/dados/paginas': { ajudaCompleta: async () => DUVIDAS, contatoEquipe: async () => ({}), precosDestaqueAjuda: async () => [] },
      '@/lib/dados/vitrine-completa': { planosPublicos: async () => [] },
    });
    renderToStaticMarkup(await Ajuda());
    return [recebido.categorias.map((c) => c.slug), recebido.perguntas.map((p) => p.id)];
  };
  assert.deepEqual(await ajuda(LIGADO), [['vender', 'premiado'], ['1', '2']]);
  assert.deepEqual(await ajuda(DESLIGADO), [['vender'], ['1']]);
});

// ---------------------------------------------------------------- regulamento

const DOC = { id: 'r1', tipo: 'premiado', versao: 1, titulo: 'Regulamento do Mercado Premiado', conteudo: 'Regras de teste.\n\n## Quem participa\n\nQuem confirmou o WhatsApp.', resumo_mudancas: null, revisado_advogado: false, ativo: true, publicado_em: '2027-01-02T12:00:00Z' };
async function regulamento(atual, { situacao = 'desligado', params = {}, antiga = null } = {}) {
  const m = carregar('src/app/(publico)/mercado-premiado/regulamento/page.tsx', {
    '@/lib/dados/paginas': {
      documentoAtivo: async (tipo) => { assert.equal(tipo, 'premiado'); return atual; },
      documentoVersao: async () => antiga, versoesDocumento: async () => (atual ? [atual] : []),
    },
    '@/lib/dados/programa-premiado': { programaPremiado: async () => ({ situacao }) },
  });
  const entrada = { searchParams: Promise.resolve(params) };
  const conteudo = await m.default(entrada);
  return { html: renderToStaticMarkup(await conteudo.type(conteudo.props)), meta: await m.generateMetadata() };
}

test('regulamento publicado abre com o programa ligado ou não, e a volta ao programa só com ele ligado', async () => {
  const fora = await regulamento(DOC);
  assert.match(visivel(fora.html), /Regulamento do Mercado Premiado[\s\S]*Versão vigente[\s\S]*Quem confirmou o WhatsApp\./);
  assert.match(fora.html, /href="\/ajuda"/);
  assert.doesNotMatch(fora.html, /href="\/mercado-premiado"|href="\/termos"|href="\/privacidade"/);
  assert.equal(fora.meta.robots, undefined);
  assert.equal(fora.meta.alternates.canonical, '/mercado-premiado/regulamento');
  assert.match((await regulamento(DOC, { situacao: 'ligado' })).html, /<a[^>]*href="\/mercado-premiado"[^>]*>[\s\S]*?Mercado Premiado/);
});

test('regulamento nunca publicado é diferente de falha de leitura', async () => {
  const nunca = await regulamento(null);
  assert.match(visivel(nunca.html), /O regulamento será publicado antes do início\./);
  assert.doesNotMatch(visivel(nunca.html), /Tentar novamente/);
  assert.equal(nunca.meta.robots.index, false);
  const falha = await regulamento(undefined);
  assert.match(falha.html, /<a[^>]*href="\/mercado-premiado\/regulamento"[^>]*>[\s\S]*?Tentar novamente/);
  assert.doesNotMatch(visivel(falha.html), /será publicado/);
  assert.equal(falha.meta.robots, undefined, 'falha passageira não tira o regulamento da busca');
});

test('documento no ar: nulo quando não existe, indefinido quando a leitura falhou', async () => {
  const ler = (resposta) => carregar('src/lib/dados/paginas.ts', {
    '@clerk/nextjs/server': {}, 'next/navigation': { unstable_rethrow() {} }, '@/lib/falhas': { registrarFalha: async () => {} },
    '@/lib/supabase/server': { createClient: async () => { const q = { select: () => q, eq: () => q, maybeSingle: resposta }; return { from: () => q }; } },
  }).documentoAtivo('premiado');
  assert.equal(await ler(async () => ({ data: null, error: null })), null);
  assert.equal(await ler(async () => ({ data: null, error: { message: 'x' } })), undefined);
  assert.equal(await ler(async () => { throw new TypeError('rede'); }), undefined);
});

// ---------------------------------------------------------------- painel

async function abaDocumentos(doc) {
  const lidas = [];
  const atual = { ...DOC, tipo: doc };
  const supabase = { from(nome) {
    lidas.push(nome);
    return { select() { return this; }, order() { return this; }, eq() { return this; }, data: nome === 'aceites' ? [] : [atual], count: 5, error: null };
  } };
  const { default: Textos } = carregar('src/app/admin/textos/page.tsx', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ supabase }) },
    './actions': new Proxy({}, { get: () => async () => assert.fail('a leitura não grava') }),
  });
  const { prerenderToNodeStream } = require('react-dom/static');
  const { prelude } = await prerenderToNodeStream(await Textos({ searchParams: Promise.resolve({ aba: 'termos', doc }) }));
  let html = '';
  for await (const pedaco of prelude.setEncoding('utf8')) html += pedaco;
  return { html: html.replaceAll('<!-- -->', ''), lidas };
}

test('painel: o regulamento é o terceiro documento e não fala em aceite; termos continuam iguais', async () => {
  const r = await abaDocumentos('premiado');
  assert.match(r.html, /href="\/admin\/textos\?aba=termos&amp;doc=premiado"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/admin\/textos\?aba=termos&amp;doc=premiado"/);
  assert.match(r.html, /href="\/mercado-premiado\/regulamento"/);
  assert.match(visivel(r.html), /Publicar nova versão/);
  assert.doesNotMatch(visivel(r.html), /aceit|aviso para as pessoas|encarregado de dados/i);
  assert.ok(!r.lidas.includes('aceites'));
  const t = await abaDocumentos('termos');
  assert.match(visivel(t.html), /5 pessoas aceitaram[\s\S]*prova do que cada pessoa aceitou[\s\S]*aparece no aviso para as pessoas/);
  const fonte = fs.readFileSync('src/app/admin/textos/publicar-documento.tsx', 'utf8');
  assert.match(fonte, /Quem entrar terá de aceitar o novo texto\./);
});

test('painel: a confirmação de publicar o regulamento não diz que alguém terá de aceitar', () => {
  const confirmacao = (tipo) => {
    let n = 0;
    const { PublicarDocumento } = carregar('src/app/admin/textos/publicar-documento.tsx', {
      react: { ...React, useState: (inicial) => React.useState(n++ === 3 ? true : inicial) }, './actions': { publicarDocumento: async () => null, marcarRevisado: async () => null },
    });
    return visivel(renderToStaticMarkup(React.createElement(PublicarDocumento, { tipo, atual: { ...DOC, tipo } })));
  };
  assert.match(confirmacao('termos'), /entra no ar agora[\s\S]*Quem entrar terá de aceitar o novo texto\./);
  assert.match(confirmacao('premiado'), /entra no ar agora[\s\S]*Confira as diferenças acima\./);
  assert.doesNotMatch(confirmacao('premiado'), /aceit/i);
});

test('publicar o regulamento: renova a página certa e a resposta não fala em aceite; marcador continua recusado', async () => {
  const caminhos = [], chamadas = [];
  const { publicarDocumento } = carregar('src/app/admin/textos/actions.ts', {
    '@/lib/admin/auth': { exigirAdmin: async () => ({ userId: 'admin', supabase: { rpc: async (nome, args) => { chamadas.push([nome, args.p_tipo]); return { data: { versao: 2 }, error: null }; } } }) },
    'next/cache': { revalidatePath: (...a) => caminhos.push(a) },
  });
  const form = (tipo, conteudo = 'Regra de teste. '.repeat(5)) => { const f = new FormData(); for (const [k, v] of Object.entries({ tipo, titulo: 'Regulamento', conteudo })) f.append(k, v); return f; };
  assert.deepEqual(await publicarDocumento(null, form('premiado')), { ok: 'Versão 2 publicada. Ela já está no ar.' });
  assert.ok(caminhos.some(([c]) => c === '/mercado-premiado/regulamento') && caminhos.some(([c]) => c === '/admin/textos'));
  assert.match((await publicarDocumento(null, form('premiado', `${'Regra de teste. '.repeat(5)}[a preencher: nome]`))).erro, /trechos pendentes/);
  assert.match((await publicarDocumento(null, form('termos'))).ok, /aviso para aceitar/);
  assert.deepEqual(chamadas, [['publicar_documento_legal', 'premiado'], ['publicar_documento_legal', 'termos']]);
  assert.match((await publicarDocumento(null, form('outro'))).erro, /Tipo inválido/);
});

// ---------------------------------------------------------------- textos

test('nem a página, nem as dúvidas, nem o regulamento falam em Pix, dinheiro ou prometem ganho', async () => {
  const migracao = fs.readFileSync('supabase/migrations/20270102040000_premiado_regulamento_ajuda.sql', 'utf8');
  const rascunho = fs.readFileSync('docs/preparacao-piloto/regulamento-premiado.md', 'utf8');
  const textos = [migracao, rascunho, simulador('00015')];
  for (const op of [{}, { quem: conta({ e_admin: true }), resumo: DESLIGADO }, { resumo: { ...LIGADO, premio: PREMIO } }]) textos.push(visivel((await pagina(op, { convite: '1' })).html));
  for (const t of textos) assert.doesNotMatch(t, /\bpix\b|dinheiro|ganhe o prêmio|prêmio garantido/i);
});

test('rascunho do regulamento: o que falta fica marcado, e quantidades e regras são as do sistema', () => {
  const texto = fs.readFileSync('docs/preparacao-piloto/regulamento-premiado.md', 'utf8');
  const corte = texto.indexOf('## Texto para publicar');
  const topo = texto.slice(texto.indexOf('## Antes de publicar (esta parte não vai ao ar)'), corte), publicavel = texto.slice(corte);
  assert.ok(topo.length > 100 && corte > 0);
  for (const falta of [/\[a preencher: nome[^\]]*\]/, /\[a preencher: CNPJ[^\]]*\]/, /\[a preencher: contato[^\]]*\]/, /\[a preencher: prazo[^\]]*\]/, /\[a preencher: local[^\]]*\]/]) assert.match(publicavel, falta);
  assert.match(publicavel, /valem as que estiverem na página do Mercado Premiado na hora da ação/);
  for (const regra of [/23h59/, /véspera do primeiro sábado do mês/, /1º prêmio da primeira extração da Loteria Federal depois/, /5 últimos/, /vence o \*{0,2}maior/, /99999 e 00000 não são vizinhos/, /WhatsApp confirmado/, /equipe[^.]*não (participa|concorre)/i]) assert.match(publicavel, regra);
  assert.doesNotMatch(publicavel, /\b\d+ números?\b(?! mais)|notificaç|no celular/i, 'quantidade fixa ou promessa do que ainda não existe');
  assert.doesNotMatch(texto, /\bLei\b|jurídic|advogad|Caixa autoriz|autorização da/i, 'nada da parte legal');
  assert.match(publicavel, /mostra os 10 números mais próximos do resultado, sem nomes/);
  assert.doesNotMatch(topo, /Parte 3|não deixa ligar/, 'o sorteio já existe');
  assert.match(publicavel, /O WhatsApp do amigo não pode ter sido usado antes em outra conta, e cada número vale para uma indicação só\./);
  const migracao = fs.readFileSync('supabase/migrations/20270102040000_premiado_regulamento_ajuda.sql', 'utf8');
  for (const t of [publicavel, migracao]) assert.match(t, /Se a equipe bloquear o anúncio por descumprir as regras do site, os números que ele ganhou por ser publicado também saem enquanto a lista estiver aberta, mesmo que ele já tenha sido vendido\. O número ganho por marcar como vendido continua valendo\./);
  // Apagar cedo tira só os números de publicar: o de "vendido" o sistema não tira.
  assert.match(publicavel, /com a lista aberta e sem ter vendido, perde os números que ele ganhou por ser publicado\./);
  assert.match(migracao, /com a lista aberta e sem ter vendido, saem os números que ele ganhou por ser publicado\./);
  for (const t of [publicavel, migracao]) assert.doesNotMatch(t, /números dele\b|números daquele anúncio/);
  assert.doesNotMatch(topo, /lembrete[^.]*ainda não existe|Se a equipe liberar/i, 'nada de aviso vencido nem de botão que o painel não tem');
});
