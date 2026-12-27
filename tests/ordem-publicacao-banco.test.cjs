const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

// O banco sobe antes do site. O que o site que está no ar ainda lê só pode ser fechado numa mudança
// "depois_do_site", que é a última a aplicar.
const pasta = 'supabase/migrations';
const etapa = fs.readdirSync(pasta).filter((f) => f.startsWith('20261227') && f.endsWith('.sql')).sort();
const semComentarios = (f) => fs.readFileSync(`${pasta}/${f}`, 'utf8').replace(/--.*$/gm, '');
const fecha = /revoke\s+select\s+on\s+(table\s+)?public\.perfis_verificacoes/i;

test('a leitura que a tela Lojas do site atual usa só é fechada depois de o site novo subir', () => {
  assert.deepEqual(etapa.filter((f) => !f.includes('depois_do_site') && fecha.test(semComentarios(f))), []);
  assert.deepEqual(etapa.filter((f) => fecha.test(semComentarios(f))), etapa.filter((f) => f.includes('depois_do_site')));
});

test('a mudança de depois do site é a última da etapa', () => {
  assert.match(etapa.at(-1), /depois_do_site/);
});
