import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
const producao = args.some((arg) => /(?:^|[=/])wrangler\.producao\.jsonc$/.test(arg));
const estaticos = ".open-next/assets/_next/static";
const historico = ".open-next/historico-estaticos.json";
const versao = randomUUID();
const manifesto = ".next/server/server-reference-manifest.json";
let anterior;
if (producao) {
  const site = process.env.MDR_SITE_ANTERIOR;
  if (!site || realpathSync(site) === realpathSync(".")) {
    throw new Error("Defina MDR_SITE_ANTERIOR com a pasta separada da versão em produção.");
  }
  anterior = realpathSync(site);
  statSync(join(anterior, estaticos, "chunks"));
  if (existsSync(join(anterior, ".open-next/assets/versao-app.json"))) statSync(join(anterior, historico));
  // Preservar os identificadores das ações de formulário entre builds da mesma aplicação.
  const { encryptionKey } = JSON.parse(readFileSync(join(anterior, manifesto), "utf8"));
  if (typeof encryptionKey !== "string" || Buffer.from(encryptionKey, "base64").length !== 32) {
    throw new Error("Manifesto de ações da versão anterior inválido.");
  }
  process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY ??= encryptionKey;
  process.env.NEXT_PUBLIC_MDR_VERSAO = versao;
}

execFileSync("opennextjs-cloudflare", ["build", ...args], { stdio: "inherit" });

if (anterior) {
  // O caminho absoluto do build também entra nos identificadores das ações.
  const antigas = Object.keys(JSON.parse(readFileSync(join(anterior, manifesto), "utf8")).node);
  const atuais = JSON.parse(readFileSync(manifesto, "utf8")).node;
  const preservadas = antigas.filter((id) => Object.hasOwn(atuais, id)).length;
  if (antigas.length && !preservadas) {
    throw new Error("Todas as ações mudaram. Confira o caminho fixo do build e a chave de produção.");
  }
  console.log("Ações preservadas", preservadas, "de", antigas.length);
  const agora = Date.now();
  const limite = agora - 30 * 86400000;
  const arquivo = join(anterior, historico);
  const datas = existsSync(arquivo) ? JSON.parse(readFileSync(arquivo, "utf8")) : {};
  const manter = Object.create(null);
  // Só datar quando o arquivo deixa a versão ativa. Uma nova cópia não renova o prazo.
  const origem = join(anterior, estaticos);
  for (const item of readdirSync(origem, { recursive: true, withFileTypes: true })) {
    if (!item.isFile()) continue;
    const caminho = join(item.parentPath, item.name).slice(origem.length + 1);
    const destino = join(estaticos, caminho);
    if (existsSync(destino)) continue;
    const aposentado = datas[caminho] ?? agora;
    if (aposentado < limite) continue;
    mkdirSync(dirname(destino), { recursive: true });
    copyFileSync(join(origem, caminho), destino, constants.COPYFILE_EXCL);
    manter[caminho] = aposentado;
  }
  writeFileSync(historico, JSON.stringify(manter));
  writeFileSync(".open-next/assets/versao-app.json", JSON.stringify({ versao }));
  console.log("Versão do aplicativo", versao, "arquivos preservados", Object.keys(manter).length);
}
