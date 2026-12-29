const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { carregar } = require('./carregar.cjs');

// Sem a flag, quem fecha a página antes de ela chegar vira erro "had hung" na Cloudflare.
test('Worker é avisado quando o visitante desiste', () => {
  for (const arquivo of ['wrangler.jsonc', 'wrangler.producao.jsonc']) {
    const linha = readFileSync(join(__dirname, '..', arquivo), 'utf8').match(/"compatibility_flags":.*$/m)[0];
    assert.match(linha, /"enable_request_signal"/, arquivo);
  }
});

// Com a flag, o Worker é encerrado junto com a conexão: o chat precisa segurá-lo até registrar o gasto.
test('chat segura o Worker até a Lia terminar, mesmo com a pessoa indo embora', async () => {
  let seguro, liberarMotor, liberado = false;
  const motor = new Promise((r) => { liberarMotor = r; });
  const { POST } = carregar('src/app/api/aki/route.ts', {
    'next/server': { after: (tarefa) => { seguro = tarefa; } },
    '@clerk/nextjs/server': { auth: async () => ({ userId: 'exemplo' }) },
    '@/lib/perfil': { garantirPerfil: async () => {} },
    '@/lib/supabase/server': { createClient: async () => ({}) },
    '@/lib/aki/motor': {
      lerAjustes: async () => ({}), lerPodeEnviar: async () => ({}), motivoFinal: () => null,
      limitesFoto: () => ({ maxKb: 500 }), estadoAki: async () => ({}), responder: () => motor,
    },
    '@/lib/aki/textos': { mensagemBloqueio: () => '' },
    '@/lib/aki/validar': { ehId: () => false },
  });
  const resposta = await POST(new Request('https://exemplo.invalid/api/aki', { method: 'POST', body: '{"texto":"oi"}' }));
  assert.ok(seguro, 'a rota não pediu para o Worker ficar vivo');
  seguro.then(() => { liberado = true; });
  await resposta.body.cancel();
  await new Promise((r) => setImmediate(r));
  assert.equal(liberado, false);
  liberarMotor();
  await seguro;
  assert.equal(liberado, true);
});

// A pessoa fecha no meio: o texto cortado não pode voltar no histórico como resposta inteira.
async function responderFechando({ antes }) {
  const { ErroProvedor } = carregar('src/lib/aki/provedores/base.ts');
  const fechar = new AbortController();
  if (antes) fechar.abort();
  const gravado = [];
  let abortadoNaChamada = null;
  const consulta = () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null }) }; return q; };
  const { responder } = carregar('src/lib/aki/motor.ts', {
    '@/lib/supabase/server': { createClient: async () => ({ from: consulta }) },
    '@/lib/supabase/admin': { supabaseAdmin: () => ({ from: consulta, rpc: async (nome, p) => {
      if (nome === 'robo_reservar') return { data: { pode: true, uso_id: 1, usadas_hoje: 0, limite_diario: 9, provedor: 'x', modelo: 'y' } };
      if (nome === 'robo_registrar_resposta') gravado.push(p);
      return { data: null };
    } }) },
    '@/lib/dados/conta': { meuPerfilEVitrine: async () => null },
    '@/lib/dados/regiao': { listarCidades: async () => [], regiaoAtual: async () => null },
    '@/lib/dados/anuncios': { meuAnuncio: async () => null },
    '@/lib/aki/ferramentas': { executarFerramenta: async () => ({}), FERRAMENTAS: [], rotuloFerramenta: () => '' },
    '@/lib/aki/provedores': {
      ErroProvedor, lerArgumentos: () => ({}), somarUso: (a) => a, usoVazio: () => ({ entrada: 0, saida: 0, cacheLeitura: 0, cacheEscrita: 0 }),
      adaptador: () => ({ temChave: () => true, conversar: async (e, texto) => {
        abortadoNaChamada = e.sinal.aborted;
        texto('Em Corrente dá para vender ');
        fechar.abort();
        throw new ErroProvedor('tempo', 'fechou');
      } }),
    },
  });
  await responder({ userId: 'u', pedido: { texto: 'oi', conversaId: null, foto: null, rascunhoId: null }, ajustes: {}, emitir: () => {}, sinal: fechar.signal });
  return { gravado, abortadoNaChamada };
}

test('resposta cortada pela pessoa é guardada com a marca de interrompida', async () => {
  const { gravado } = await responderFechando({ antes: false });
  assert.equal(gravado.length, 1);
  assert.match(gravado[0].p_resposta.texto, /^Em Corrente dá para vender\s+\(Resposta interrompida/);
});

test('quem fechou antes de a Lia começar não gasta uma chamada de IA', async () => {
  const { gravado, abortadoNaChamada } = await responderFechando({ antes: true });
  assert.equal(abortadoNaChamada, null);
  assert.equal(gravado.length, 1);
  assert.match(gravado[0].p_resposta.texto, /^\(Resposta interrompida/);
});
