const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { spawnSync } = require("node:child_process");

test("produção guarda 30 dias sem reiniciar a validade em cada publicação", (t) => {
  const cwd = fs.mkdtempSync(join(tmpdir(), "mdr-build-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const anterior = join(cwd, "anterior");
  const chunks = ".open-next/assets/_next/static/chunks";
  const historico = ".open-next/historico-estaticos.json";
  const chave = require("node:crypto").randomBytes(32).toString("base64");
  fs.mkdirSync(join(anterior, ".next/server"), { recursive: true });
  fs.writeFileSync(join(anterior, ".next/server/server-reference-manifest.json"), JSON.stringify({ encryptionKey: chave, node: { salvar: {} } }));
  fs.mkdirSync(join(anterior, chunks), { recursive: true });
  for (const nome of ["ativo", "recente", "expirado", "novo"]) fs.writeFileSync(join(anterior, chunks, nome), nome);
  const recente = Date.now() - 29 * 86400000;
  fs.writeFileSync(join(anterior, historico), JSON.stringify({
    "chunks/recente": recente, "chunks/expirado": Date.now() - 31 * 86400000,
  }));
  fs.writeFileSync(join(cwd, "opennextjs-cloudflare"),
    `#!/bin/sh\nset -e\ntest "$NEXT_SERVER_ACTIONS_ENCRYPTION_KEY" = "$ESPERADA"\nmkdir -p ${chunks} .next/server\necho '{"node":{"salvar":{}}}' > .next/server/server-reference-manifest.json\necho "$NEXT_PUBLIC_MDR_VERSAO" > ${chunks}/novo\n`, { mode: 0o755 });
  const build = (site) => spawnSync(process.execPath, [
    join(__dirname, "../scripts/build-cloudflare.mjs"), "--config", "wrangler.producao.jsonc",
  ], { cwd, env: { PATH: cwd + ":" + process.env.PATH, MDR_SITE_ANTERIOR: site, ESPERADA: chave }, encoding: "utf8" });
  assert.notEqual(build("").status, 0);
  assert.notEqual(build(cwd).status, 0);
  const arquivo = join(anterior, ".next/server/server-reference-manifest.json");
  const original = fs.readFileSync(arquivo);
  fs.writeFileSync(arquivo, JSON.stringify({ encryptionKey: chave, node: { outra: {} } }));
  assert.match(build(anterior).stderr, /Todas as ações mudaram/);
  fs.writeFileSync(arquivo, original);
  const resultado = build(anterior);
  assert.equal(resultado.status, 0, resultado.stderr);
  assert.deepEqual(fs.readdirSync(join(cwd, chunks)).sort(), ["ativo", "novo", "recente"]);
  const datas = JSON.parse(fs.readFileSync(join(cwd, historico)));
  assert.equal(datas["chunks/recente"], recente);
  assert.ok(datas["chunks/ativo"] > recente);
  assert.equal(datas["chunks/novo"], undefined);
  assert.equal(JSON.parse(fs.readFileSync(join(cwd, ".open-next/assets/versao-app.json"))).versao,
    fs.readFileSync(join(cwd, chunks, "novo"), "utf8").trim());
});
