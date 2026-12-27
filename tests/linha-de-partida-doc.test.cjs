const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// A tabela de indicadores da Linha de partida no documento de lançamento precisa cobrir cada número
// que admin_linha_partida devolve, com a fonte. Lê a migração para não deixar a tabela para trás.
const doc = fs.readFileSync(path.join('docs/ADMIN-LANCAMENTO.md'), 'utf8');
const migracao = fs.readFileSync(path.join('supabase/migrations/20261227070000_linha_de_partida.sql'), 'utf8');

const CHAVES = ['contas', 'whatsapp', 'primeiro_anuncio_criado', 'primeiro_anuncio_publicado', 'lojas'];

function secao() {
  const inicio = doc.indexOf('## Linha de partida');
  assert.ok(inicio >= 0, 'o documento não tem a seção "## Linha de partida"');
  const fim = doc.indexOf('\n## ', inicio + 5);
  return doc.slice(inicio, fim < 0 ? undefined : fim);
}

test('a seção aponta a função e a migração de onde os números saem', () => {
  const s = secao();
  assert.ok(s.includes('admin_linha_partida'), 'falta o nome da função');
  assert.ok(s.includes('20261227070000_linha_de_partida.sql'), 'falta a migração');
});

test('cada número devolvido pela função tem uma linha na tabela', () => {
  for (const chave of CHAVES) {
    assert.ok(migracao.includes(`'${chave}'`), `a migração deixou de devolver "${chave}": atualize a tabela`);
    const linha = secao().split('\n').find((l) => l.startsWith('|') && l.includes(`\`${chave}\``));
    assert.ok(linha, `falta a linha de "${chave}" na tabela da Linha de partida`);
    assert.equal(linha.split('|').length - 2, 3, `a linha de "${chave}" precisa de 3 colunas: indicador, o que conta, de onde vem`);
  }
});

test('a tabela diz o que fica de fora (equipe, administrador, anúncio apagado) e o que não é medido', () => {
  const s = secao();
  assert.match(s, /equipe/i, 'não diz que a equipe fica de fora de contas e WhatsApp');
  assert.match(s, /apagad/i, 'não diz que anúncio apagado some da conta');
  assert.match(s, /rascunho/i, 'não diz que o rascunho entra no primeiro anúncio criado');
});
