const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const { carregar } = require("./carregar.cjs");
const { atualizacaoApp } = carregar("src/lib/atualizacao-app.ts");
const atual = "1".repeat(36);
const nova = "2".repeat(36);
const falha = { target: { tagName: "SCRIPT", src: "https://teste/_next/static/chunks/6519.js" } };
const concluir = () => new Promise(resolve => setImmediate(resolve));
function aba(pathname = "/", versao = nova, dados = new Map()) {
  const eventos = {};
  const registrar = (nome, fn) => { eventos[nome] = fn; };
  const estado = { recargas: 0, consultas: 0 };
  const document = { addEventListener: registrar, visibilityState: "visible", querySelector: () => null };
  const navigator = { onLine: true };
  vm.runInNewContext(atualizacaoApp(atual), {
    window: { addEventListener: registrar }, document, navigator, AbortSignal,
    sessionStorage: { getItem: k => dados.get(k) ?? null, setItem: (k,v) => dados.set(k,v) },
    location: { pathname, origin: "https://teste", reload: () => estado.recargas++ },
    fetch: async () => { estado.consultas++; return { ok: true, json: async () => ({ versao }) }; },
  });
  return { eventos, document, navigator, estado };
}

test("retomada atualiza apenas se a versão mudou e a página está visível", async () => {
  const a = aba();
  a.document.visibilityState = "hidden";
  await a.eventos.visibilitychange();
  assert.equal(a.estado.consultas, 0);
  a.document.visibilityState = "visible";
  await a.eventos.visibilitychange();
  assert.equal(a.estado.recargas, 1);
  const b = aba("/", atual);
  await b.eventos.visibilitychange();
  assert.equal(b.estado.recargas, 0);
});

test("pacote ausente recupera ao voltar a rede e não cria ciclo em outra carga", async () => {
  const dados = new Map();
  const a = aba("/", atual, dados);
  a.navigator.onLine = false;
  a.eventos.error(falha);
  assert.equal(a.estado.consultas, 0);
  a.navigator.onLine = true;
  await a.eventos.online();
  assert.equal(a.estado.recargas, 1);
  const b = aba("/", atual, dados);
  b.eventos.unhandledrejection({ reason: Error("ChunkLoadError") });
  await concluir();
  assert.equal(b.estado.recargas, 0);
});

test("a edição iniciada durante a consulta cancela a atualização", async () => {
  const a = aba();
  const consulta = a.eventos.visibilitychange();
  a.eventos.input();
  await consulta;
  assert.equal(a.estado.recargas, 0);
});

test("nem retomada nem pacote ausente recarregam anúncio em edição ou foto em envio", async () => {
  for (const caminho of ["/anunciar", "/anunciar/fotos", "/anunciar/detalhes", "/anunciar/preco", "/anunciar/local", "/anunciar/categoria"]) {
    const a = aba(caminho);
    await a.eventos.visibilitychange();
    assert.equal(a.estado.recargas, 0);
    a.eventos.change();
    a.eventos.error(falha);
    await concluir();
    assert.equal(a.estado.recargas, 0);
  }
});

test("restaura campos só na mesma etapa e anúncio, sem substituir mudança do servidor", t => {
  const storage = Object.create({
    getItem(k) { return this[k] ?? null; }, setItem(k,v) { this[k] = v; }, removeItem(k) { delete this[k]; },
  });
  Object.defineProperty(global, "sessionStorage", { configurable: true, value: storage });
  t.after(() => delete global.sessionStorage);
  let valor;
  const { useCampoRascunho, limparEtapa } = carregar("src/components/anunciar/campo-rascunho.ts", {
    react: { useState(v) { valor = v; return [v, x => { valor = x; }]; }, useEffect(fn) { fn(); } },
  });
  const campo = (id, etapa, inicial) => useCampoRascunho(id, etapa, "campo", inicial)[1];
  for (const [base, novo] of [["", "Descrição"], [false, true], [null, "categoria"], [{modelo:""}, {modelo:"C"}]]) {
    campo("1", "etapa", base)(novo);
    campo("2", "etapa", base);
    assert.deepEqual(valor, base);
    campo("1", "etapa", base);
    assert.deepEqual(valor, novo);
    limparEtapa("1", "etapa");
    campo("1", "etapa", base);
    assert.deepEqual(valor, base);
  }
  campo("1", "titulo", "original")("local");
  campo("1", "titulo", "alterado em outro aparelho");
  assert.equal(valor, "alterado em outro aparelho");
});

test("falha comum de imagem não reinicia o app e falta de armazenamento não força recarga", async () => {
  const a = aba();
  a.eventos.error({ target: { tagName: "IMG", src: "https://teste/_next/static/foto.png" } });
  assert.equal(a.estado.consultas, 0);
  const b = aba("/", nova, { get() { throw Error("privado"); } });
  await b.eventos.visibilitychange();
  assert.equal(b.estado.recargas, 0);
});

test("a limpeza usa o atributo do formulário mesmo se o campo id ocultar a propriedade id", async () => {
  let acao;
  let limpo;
  const { useEnvioAnuncio } = carregar("src/components/anunciar/enviar.ts", { 'next/navigation': {},
    react: {
      useRef: current => ({ current }), useEffect() {},
      useActionState(fn) { acao = fn; return [null, () => {}, false]; },
      startTransition() {},
    },
    "./campo-rascunho": { limparEtapa: (...args) => { limpo = args; } },
    "@/lib/assistente": { tentativaAssistente: () => null },
  });
  const dados = new FormData();
  dados.set("id", "anuncio");
  const real = global.FormData;
  const janela = global.window;
  try {
    global.FormData = class { constructor() { return dados; } };
    global.window = { location: { search: "", assign() {} } };
    for (const resultado of [{ erro: { mensagem: "tente de novo" } }, { irPara: "/anunciar/preco" }]) {
      const [, enviar] = useEnvioAnuncio(async () => resultado);
      enviar({ preventDefault() {}, nativeEvent: {}, currentTarget: { id: {}, getAttribute: () => "form-detalhes" } });
      await acao(null, dados);
      assert.deepEqual(limpo, resultado.erro ? undefined : ["anuncio", "form-detalhes"]);
    }
  } finally {
    global.FormData = real;
    if (janela === undefined) delete global.window;
    else global.window = janela;
  }
});
