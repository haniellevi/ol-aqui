const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Confere os rascunhos da versão nova (o que vai ao ar é a parte depois de "## Texto para publicar").
// Pendências ficam na lista do topo ("## Antes de publicar"), nunca dentro do texto colado no painel.
// O banco recusa publicar enquanto houver "[a preencher" (migração 20261227080000); este teste cuida do resto:
// nome de fornecedor, nome da IA certos, números só os que têm fonte conferida no código.
const MARCA_TEXTO = '## Texto para publicar';
const TOPO = '## Antes de publicar';

function partes(arquivo) {
  const texto = fs.readFileSync(path.join('docs/preparacao-piloto', arquivo), 'utf8');
  assert.ok(texto.includes(MARCA_TEXTO), `${arquivo} não tem a seção "${MARCA_TEXTO}"`);
  assert.ok(texto.includes(TOPO), `${arquivo} não tem a seção "${TOPO}"`);
  return {
    topo: texto.slice(texto.indexOf(TOPO), texto.indexOf(MARCA_TEXTO)),
    publicavel: texto.slice(texto.indexOf(MARCA_TEXTO)),
  };
}

// Números que o texto pode afirmar, cada um com a fonte conferida no código (o topo de cada rascunho cita a fonte):
//  8h e 20h: janela de envio dos avisos por WhatsApp (proxima_janela_whatsapp, migração 20261118040000).
//  180 dias: conversas sem mensagem nova (chave conversas.guarda_dias, migração 20261120050000) e o cookie
//            de preferência de medição de 180 dias (src/lib/metricas/cliente.ts, Max-Age=15552000).
//  30 dias:  lixeira antes da limpeza (migração 20261111011000).
//  7 dias:   revisão por amostra da verificação de loja (migração 20261118030000) e limpeza diária dos documentos (migração 20261118050000).
//  18 anos e 6 meses: já estão no texto que está no ar (a base dos rascunhos); ficam na lista para o advogado.
const NUMEROS_COM_FONTE = ['8h', '20h', '180 dias', '30 dias', '7 dias', '18 anos', '6 meses'];

// Único campo que pode ficar em branco no rascunho: o e-mail do encarregado não vai para o repositório.
// O banco recusa publicar se alguém esquecer de trocar.
const MARCADOR_EMAIL = '[inserir o e-mail do encarregado, o mesmo que está no ar hoje]';

function numerosDoTexto(texto) {
  const achados = [];
  for (const m of texto.matchAll(/\b\d+\s?(dias|h|anos|meses|horas)\b/g)) achados.push(m[0].replace(/\s/g, ' '));
  return achados;
}

test('textos ativos não citam Vercel nem o nome antigo do robô', () => {
  for (const arquivo of ['termos-v5.md', 'privacidade-v10.md']) {
    const { publicavel } = partes(arquivo);
    assert.equal(/\bVercel\b/.test(publicavel), false, `${arquivo} cita Vercel`);
    assert.equal(/\bMerc\b/.test(publicavel), false, `${arquivo} cita o nome antigo do robô (Merc)`);
  }
});

test('política cita a hospedagem, o envio de WhatsApp e a confirmação anti-robô que o código usa', () => {
  const { publicavel } = partes('privacidade-v10.md');
  for (const nome of ['Cloudflare', 'Evolution', 'Turnstile', 'Asaas', 'BrasilAPI', 'TypeSafe', 'OpenRouter']) {
    assert.ok(publicavel.includes(nome), `falta ${nome}`);
  }
  assert.ok(publicavel.includes('a versão do texto que leu'), 'falta a versão do consentimento do WhatsApp');
});

test('termos apresentam a Lia e não prometem aviso no celular', () => {
  const { publicavel } = partes('termos-v5.md');
  assert.ok(publicavel.includes('a Lia'), 'falta a Lia');
  assert.equal(/aviso no celular|notificação no celular|push/i.test(publicavel), false, 'promete aviso no celular antes de existir');
});

test('o texto para publicar não tem marcador que o banco recusa, nem campo para preencher', () => {
  // Mesmo padrão da trava do banco (texto_tem_pendencia): colchete com "a preencher", "preencher", "a definir" ou "inserir".
  const trava = /\[\s*(a\s+preencher|preencher|a\s+definir|inserir)\b/i;
  for (const arquivo of ['termos-v5.md', 'privacidade-v10.md']) {
    const { publicavel } = partes(arquivo);
    assert.equal(trava.test(publicavel.replaceAll(MARCADOR_EMAIL, '')), false, `${arquivo} tem marcador de pendência dentro do texto`);
    assert.equal(/\{\{|_{3,}/.test(publicavel), false, `${arquivo} tem campo em branco dentro do texto`);
  }
});

test('o texto para publicar só afirma números com fonte conferida; leis e idade não entram', () => {
  for (const arquivo of ['termos-v5.md', 'privacidade-v10.md']) {
    const { publicavel } = partes(arquivo);
    for (const achado of numerosDoTexto(publicavel)) {
      assert.ok(NUMEROS_COM_FONTE.includes(achado), `${arquivo} afirma "${achado}" sem fonte conferida`);
    }
    assert.equal(/\b\d{1,2}\.\d{3}\/\d{4}\b/.test(publicavel.replaceAll('Lei 13.709/2018', '')), false, `${arquivo} cita número de lei (fica para o advogado)`);
  }
});

test('a lista do topo diz o que depende de advogado e de quem é o dono, fora do texto', () => {
  for (const arquivo of ['termos-v5.md', 'privacidade-v10.md']) {
    const { topo } = partes(arquivo);
    assert.match(topo, /a confirmar com advogado/, `${arquivo}: o topo não marca nada para o advogado`);
    assert.match(topo, /dono/, `${arquivo}: o topo não diz quem resolve o dono`);
  }
});
