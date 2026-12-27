// Publicação do site no Cloudflare, sempre por aqui.
// Uso:
//   node scripts/publicar.mjs teste [--ensaio]
//   node scripts/publicar.mjs producao --config wrangler.producao.jsonc --commit <sha> [--ensaio]
// --ensaio roda tudo (checagens e build) e para antes de enviar. Sem ele, pede a digitação
// dos 7 primeiros caracteres do commit e só então envia a versão, SEM ativar tráfego.
// Ativar a versão (wrangler versions deploy) é passo separado, feito pelo dono.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { createInterface } from "node:readline";

const args = process.argv.slice(2);
const alvo = args[0];
const ensaio = args.includes("--ensaio");
const valorDe = (nome) => {
  const i = args.indexOf(nome);
  return i >= 0 ? args[i + 1] : undefined;
};
const configInformado = valorDe("--config");
const commitInformado = valorDe("--commit");
const CONFIG = { teste: "wrangler.jsonc", producao: "wrangler.producao.jsonc" };
const CHECAGENS = ["typecheck", "lint", "design:conferir", "classes:conferir", "test", "test:fotos"];

function parar(mensagem) {
  console.error(`\nNão publiquei: ${mensagem}`);
  process.exit(1);
}

function passou(comando, argumentos) {
  try {
    execFileSync(comando, argumentos, { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
}

function capturar(comando, argumentos) {
  return execFileSync(comando, argumentos, { encoding: "utf8" }).trim();
}

function rodar(comando, argumentos, env = process.env) {
  execFileSync(comando, argumentos, { stdio: "inherit", env });
}

async function perguntar(texto) {
  const entrada = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    let respondeu = false;
    entrada.question(texto, (resposta) => {
      respondeu = true;
      entrada.close();
      resolve(resposta.trim());
    });
    entrada.on("close", () => {
      if (!respondeu) resolve("");
    });
  });
}

// Impressão digital das migrações do banco que esta versão espera: nome e conteúdo de cada .sql, em ordem.
// Fica no resumo e na mensagem do envio, para conferir depois se o banco está na mesma versão do código.
function hashMigracoes() {
  const pasta = "supabase/migrations";
  const hash = createHash("sha256");
  const nomes = existsSync(pasta) ? readdirSync(pasta).filter((nome) => nome.endsWith(".sql")).sort() : [];
  for (const nome of nomes) {
    hash.update(`${nome}\0`);
    hash.update(readFileSync(`${pasta}/${nome}`));
    hash.update("\0");
  }
  return hash.digest("hex").slice(0, 12);
}

function contarArquivos(pasta) {
  if (!existsSync(pasta)) return 0;
  return readdirSync(pasta, { recursive: true, withFileTypes: true }).filter((item) => item.isFile()).length;
}

async function main() {
  if (!CONFIG[alvo]) parar("use 'teste' ou 'producao'.");
  if (configInformado && configInformado !== CONFIG[alvo]) {
    parar(`o alvo ${alvo} usa ${CONFIG[alvo]}, não ${configInformado}.`);
  }
  if (alvo === "producao" && configInformado !== CONFIG.producao) {
    parar(`produção exige --config ${CONFIG.producao}.`);
  }

  // 1. Árvore limpa: nada sem commit, nem arquivo rastreado alterado nem arquivo novo. O build lê a pasta
  // inteira, então um arquivo não rastreado entraria na versão sem estar no commit informado.
  if (!passou("git", ["diff", "--quiet", "HEAD"]) || !passou("git", ["diff", "--cached", "--quiet"])) {
    parar("há mudanças em arquivos rastreados. Faça commit ou desfaça antes de publicar.");
  }
  if (capturar("git", ["status", "--porcelain", "--untracked-files=all"]) !== "") {
    parar("há arquivos não rastreados (ainda não foram enviados ao commit). Faça commit ou tire-os da pasta antes de publicar.");
  }

  // 2. Commit: em produção, tem de ser exatamente o que foi pedido e estar no GitHub.
  const head = capturar("git", ["rev-parse", "HEAD"]);
  if (alvo === "producao") {
    if (!commitInformado || commitInformado.length < 7) parar("informe --commit com pelo menos 7 caracteres do commit.");
    if (!head.startsWith(commitInformado)) parar(`o commit atual (${head.slice(0, 7)}) não é o informado (${commitInformado}).`);
    let noGitHub = "";
    try {
      noGitHub = capturar("git", ["branch", "-r", "--contains", "HEAD"]);
    } catch {
      noGitHub = "";
    }
    if (!noGitHub) parar("este commit ainda não está enviado ao GitHub.");
  }

  // 3. Prazo da prévia de leitura (só o Worker de teste tem esse prazo).
  let versaoAnterior;
  if (alvo === "teste") {
    const config = JSON.parse(readFileSync(CONFIG.teste, "utf8"));
    const expira = config.vars?.CLOUDFLARE_LEITURA_EXPIRA;
    if (expira && Date.parse(expira) < Date.now()) {
      parar(`a prévia de leitura venceu em ${expira}. Renove o prazo depois de revisar as funções (decisão do dono).`);
    }
  } else {
    versaoAnterior = process.env.MDR_SITE_ANTERIOR;
    if (!versaoAnterior || !existsSync(versaoAnterior)) parar("defina MDR_SITE_ANTERIOR com a pasta separada da versão em produção.");
    if (realpathSync(versaoAnterior) === realpathSync(".")) parar("MDR_SITE_ANTERIOR não pode ser a própria pasta do projeto.");
  }

  // 4. Checagens, na ordem. Qualquer erro para aqui.
  for (const script of CHECAGENS) rodar("npm", ["run", script]);

  const migracoes = hashMigracoes();
  // 5. Build. Em produção, o build recebe a pasta da versão anterior.
  rodar("npm", ["run", "build:cloudflare", "--", "--config", CONFIG[alvo]]);
  // O build de teste não grava a versão (só o de produção, com a pasta anterior). Sem o arquivo, não é erro.
  const arquivoVersao = ".open-next/assets/versao-app.json";
  const versao = existsSync(arquivoVersao) ? JSON.parse(readFileSync(arquivoVersao, "utf8")).versao : "de teste (sem número)";
  const estaticos = contarArquivos(".open-next/assets/_next/static");
  console.log(`\nVersão do aplicativo: ${versao}. Arquivos estáticos: ${estaticos}. Commit: ${head.slice(0, 7)}. Migrações: ${migracoes}.`);

  if (ensaio) {
    console.log("Ensaio concluído. Parei antes de enviar. Nada foi publicado.");
    return;
  }

  // 6. Envio sem tráfego, depois de confirmar o commit.
  const digitado = await perguntar(`Para enviar esta versão sem ativar o tráfego, digite os 7 primeiros caracteres do commit (${head.slice(0, 7)}): `);
  if (digitado !== head.slice(0, 7)) parar("a confirmação não bate. Nada foi enviado.");
  rodar("npx", ["wrangler", "versions", "upload", "--config", CONFIG[alvo], "--message", `Versão ${versao} do commit ${head.slice(0, 7)} · migrações ${migracoes}`]);
  console.log("Versão enviada sem tráfego. Ativar a versão é passo separado, feito pelo dono.");
}

main().catch((erro) => {
  console.error(erro.message ?? erro);
  process.exit(1);
});
