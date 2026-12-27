const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { carregar } = require("./carregar.cjs");

const { travasDeCobrancaLigadas } = carregar("src/lib/ambiente.ts");
const raiz = path.join(__dirname, "..");

test("sem nenhuma variável de ambiente, as travas de cobrança ficam ligadas", () => {
  assert.equal(travasDeCobrancaLigadas({}), true);
});

test("MDR_AMBIENTE=desenvolvimento é a única forma de desligar as travas", () => {
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "desenvolvimento" }), false);
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "producao" }), true);
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "qualquer-coisa" }), true);
});

test("MDR_AMBIENTE vence o VERCEL_ENV antigo", () => {
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "producao", VERCEL_ENV: "preview" }), true);
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "desenvolvimento", VERCEL_ENV: "production" }), false);
});

test("sem MDR_AMBIENTE, o VERCEL_ENV antigo ainda decide: production liga, preview e development desligam", () => {
  assert.equal(travasDeCobrancaLigadas({ VERCEL_ENV: "production" }), true);
  assert.equal(travasDeCobrancaLigadas({ VERCEL_ENV: "preview" }), false);
  assert.equal(travasDeCobrancaLigadas({ VERCEL_ENV: "development" }), false);
});

test("valor vazio de MDR_AMBIENTE conta como ausente", () => {
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "   ", VERCEL_ENV: "preview" }), false);
  assert.equal(travasDeCobrancaLigadas({ MDR_AMBIENTE: "" }), true);
});

test("só ambiente.ts e a prévia de WhatsApp leem VERCEL_ENV diretamente", () => {
  const permitidos = new Set([
    path.join("src", "lib", "ambiente.ts"),
    // Libera só os domínios da prévia da Vercel. Não é trava de cobrança.
    path.join("src", "lib", "whatsapp", "servico.ts"),
  ]);
  const achados = [];
  const varrer = (pasta) => {
    for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
      const caminho = path.join(pasta, item.name);
      if (item.isDirectory()) varrer(caminho);
      else if (/\.(ts|tsx|mjs|cjs|js)$/.test(item.name) && fs.readFileSync(caminho, "utf8").includes("VERCEL_ENV")) {
        achados.push(path.relative(raiz, caminho));
      }
    }
  };
  varrer(path.join(raiz, "src"));
  varrer(path.join(raiz, "scripts"));
  const fora = achados.filter((arquivo) => !permitidos.has(arquivo));
  assert.deepEqual(fora, []);
});

test("os dois wrangler definem MDR_AMBIENTE=producao, para as travas de cobrança continuarem nos Workers", () => {
  for (const arquivo of ["wrangler.producao.jsonc", "wrangler.jsonc"]) {
    const config = JSON.parse(fs.readFileSync(path.join(raiz, arquivo), "utf8"));
    assert.equal(config.vars.MDR_AMBIENTE, "producao", arquivo);
  }
});
