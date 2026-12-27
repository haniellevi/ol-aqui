const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const raiz = path.join(__dirname, "..");
const SCRIPT = path.join(raiz, "scripts", "publicar.mjs");
const SHA = "abcdef1234567890abcdef1234567890abcdef12";
const ORDEM_ENSAIO = [
  "npm run typecheck",
  "npm run lint",
  "npm run design:conferir",
  "npm run classes:conferir",
  "npm run test",
  "npm run test:fotos",
  "npm run build:cloudflare -- --config wrangler.producao.jsonc",
];

/** Monta uma pasta de trabalho falsa: git, npm e npx que só registram o que receberam. */
function ambiente(t, { configProducao = { vars: { VERCEL_ENV: "production" } }, configTeste = { vars: { CLOUDFLARE_LEITURA_EXPIRA: "2099-01-01T00:00:00Z" } } } = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "mdr-publicar-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const bin = path.join(cwd, "bin");
  fs.mkdirSync(bin);
  const log = path.join(cwd, "log.txt");
  const comando = (nome, corpo) => {
    const arquivo = path.join(bin, nome);
    fs.writeFileSync(arquivo, `#!/bin/sh\necho "${nome} $*" >> "$LOG"\n${corpo}\n`, { mode: 0o755 });
  };
  comando("git", `case "$*" in
  "diff --quiet HEAD"|"diff --cached --quiet") [ -z "$FAKE_SUJO" ] ;;
  "status --porcelain --untracked-files=all") if [ -n "$FAKE_NAO_RASTREADO" ]; then echo "?? src/lib/novo.ts"; fi ;;
  "rev-parse HEAD") echo "$FAKE_HEAD" ;;
  "branch -r --contains HEAD") [ -n "$FAKE_REMOTO" ] && echo "  origin/main" ;;
  *) exit 2 ;;
esac`);
  comando("npm", `if [ "$1 $2" = "run build:cloudflare" ]; then
  mkdir -p .open-next/assets/_next/static/chunks
  if [ -z "$FAKE_SEM_VERSAO" ]; then echo '{"versao":"versao-teste"}' > .open-next/assets/versao-app.json; fi
  touch .open-next/assets/_next/static/chunks/a.js
fi
exit 0`);
  comando("npx", "exit ${FAKE_UPLOAD_FALHA:-0}");
  const anterior = path.join(cwd, "..", `${path.basename(cwd)}-anterior`);
  fs.mkdirSync(anterior, { recursive: true });
  t.after(() => fs.rmSync(anterior, { recursive: true, force: true }));
  fs.writeFileSync(path.join(cwd, "wrangler.producao.jsonc"), JSON.stringify(configProducao));
  fs.writeFileSync(path.join(cwd, "wrangler.jsonc"), JSON.stringify(configTeste));
  const rodar = (args, { entrada = "", env = {} } = {}) => {
    const resultado = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd,
      input: entrada,
      encoding: "utf8",
      env: {
        PATH: `${bin}${path.delimiter}${process.env.PATH}`,
        LOG: log,
        FAKE_HEAD: SHA,
        MDR_SITE_ANTERIOR: anterior,
        ...env,
      },
    });
    const linhas = fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean) : [];
    return { ...resultado, linhas };
  };
  return { rodar };
}

test("producao recusa --config diferente de wrangler.producao.jsonc", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--commit", SHA.slice(0, 7), "--config", "wrangler.jsonc", "--ensaio"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /wrangler\.producao\.jsonc/);
  assert.equal(r.linhas.some((l) => l.startsWith("npm ")), false);
});

test("producao recusa árvore com mudança em arquivo rastreado", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7), "--ensaio"], { env: { FAKE_SUJO: "1" } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /mudanças/);
  assert.equal(r.linhas.some((l) => l.startsWith("npm ")), false);
});

test("producao recusa árvore com arquivo novo que ainda não foi enviado ao commit", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7), "--ensaio"], { env: { FAKE_REMOTO: "1", FAKE_NAO_RASTREADO: "1" } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /não rastreados|ainda não foram enviados/);
  assert.equal(r.linhas.some((l) => l.startsWith("npm ")), false);
});

test("publicar registra o hash das migrações no resumo e na mensagem do envio", (t) => {
  const { rodar } = ambiente(t);
  const ensaio = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7), "--ensaio"], { env: { FAKE_REMOTO: "1" } });
  assert.equal(ensaio.status, 0, ensaio.stderr);
  assert.match(ensaio.stdout, /Migrações: [0-9a-f]{12}/);
  const envio = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7)], { env: { FAKE_REMOTO: "1" }, entrada: `${SHA.slice(0, 7)}\n` });
  assert.equal(envio.status, 0, envio.stderr);
  assert.ok(envio.linhas.some((l) => l.startsWith("npx wrangler versions upload") && /migrações [0-9a-f]{12}/.test(l)), envio.linhas.join('\n'));
});

test("producao recusa quando HEAD difere de --commit", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", "fff0000", "--ensaio"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /commit/);
  assert.equal(r.linhas.some((l) => l.startsWith("npm ")), false);
});

test("producao recusa commit que não foi enviado ao GitHub", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7), "--ensaio"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /GitHub/);
});

test("producao recusa sem MDR_SITE_ANTERIOR", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7), "--ensaio"], { env: { FAKE_REMOTO: "1", MDR_SITE_ANTERIOR: "" } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /MDR_SITE_ANTERIOR/);
  assert.equal(r.linhas.some((l) => l.startsWith("npx ")), false);
});

test("ensaio de produção roda as checagens na ordem, faz o build e para antes do envio", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7), "--ensaio"], { env: { FAKE_REMOTO: "1" } });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(r.linhas.filter((l) => l.startsWith("npm ")), ORDEM_ENSAIO);
  assert.equal(r.linhas.some((l) => l.startsWith("npx ")), false);
  assert.match(r.stdout, /Nada foi publicado/);
});

test("sem --ensaio, produção só envia depois de digitar os 7 primeiros caracteres do commit", (t) => {
  const { rodar } = ambiente(t);
  const errado = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7)], { env: { FAKE_REMOTO: "1" }, entrada: "outro1\n" });
  assert.notEqual(errado.status, 0);
  assert.equal(errado.linhas.some((l) => l.startsWith("npx ")), false);

  const certo = rodar(["producao", "--config", "wrangler.producao.jsonc", "--commit", SHA.slice(0, 7)], { env: { FAKE_REMOTO: "1" }, entrada: `${SHA.slice(0, 7)}\n` });
  assert.equal(certo.status, 0, certo.stderr);
  const envio = certo.linhas.find((l) => l.startsWith("npx "));
  assert.match(envio, /^npx wrangler versions upload --config wrangler\.producao\.jsonc --message /);
  assert.doesNotMatch(envio, /versions deploy/);
});

test("teste recusa prévia de leitura com prazo vencido", (t) => {
  const { rodar } = ambiente(t, { configTeste: { vars: { CLOUDFLARE_LEITURA_EXPIRA: "2026-11-15T15:00:00Z" } } });
  const r = rodar(["teste", "--ensaio"]);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /prévia/);
  assert.equal(r.linhas.some((l) => l.startsWith("npm ")), false);
});

test("teste com prazo válido roda o ensaio sem pedir --commit", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["teste", "--ensaio"], { env: { FAKE_REMOTO: "1" } });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(r.linhas.includes("npm run build:cloudflare -- --config wrangler.jsonc"));
  assert.equal(r.linhas.some((l) => l.startsWith("npx ")), false);
});

test("teste termina o ensaio mesmo quando o build de teste não grava a versão", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["teste", "--ensaio"], { env: { FAKE_REMOTO: "1", FAKE_SEM_VERSAO: "1" } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Ensaio concluído/);
});

test("producao sem --config é recusado, mesmo com o commit certo", (t) => {
  const { rodar } = ambiente(t);
  const r = rodar(["producao", "--commit", SHA.slice(0, 7), "--ensaio"], { env: { FAKE_REMOTO: "1" } });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /exige --config wrangler\.producao\.jsonc/);
  assert.equal(r.linhas.some((l) => l.startsWith("npm ")), false);
});

test("package.json tem test:fotos, publicação pelo script e nenhum atalho de deploy", () => {
  const pacote = JSON.parse(fs.readFileSync(path.join(raiz, "package.json"), "utf8"));
  assert.equal(pacote.scripts["test:fotos"], "node --test tests/fixtures/fotos-anuncio.cjs");
  assert.match(pacote.scripts["publicar:teste"], /scripts\/publicar\.mjs teste/);
  assert.match(pacote.scripts["publicar:producao"], /scripts\/publicar\.mjs producao/);
  assert.doesNotMatch(pacote.scripts["deploy:cloudflare"], /opennextjs-cloudflare deploy/);
});

test("as provas de foto acham o esbuild do projeto", () => {
  assert.ok(require.resolve("esbuild", { paths: [raiz] }));
});

test("checagens.yml só confere: sem segredo e sem publicar", () => {
  const arquivo = path.join(raiz, ".github", "workflows", "checagens.yml");
  const texto = fs.readFileSync(arquivo, "utf8");
  assert.match(texto, /contents: read/);
  assert.match(texto, /npm test/);
  assert.doesNotMatch(texto, /secrets\./);
  assert.doesNotMatch(texto, /wrangler (deploy|versions deploy)/);
});
