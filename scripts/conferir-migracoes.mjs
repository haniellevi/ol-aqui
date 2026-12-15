import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

// SQL equivalente conferido na auditoria. A ordem local respeita as dependências.
const historico = new Map([
  ["20261201090000", "20261114220226"],
  ["20261202110000", "20261115012600"],
  ["20261202120000", "20261115014420"],
  ["20261202130000", "20261119101004"],
  ["20261214010000", "20261214225622"],
]);
const arquivos = readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort();
const vistos = new Set();
const hash = createHash("sha256");
for (const arquivo of arquivos) {
  const id = arquivo.split("_")[0];
  const versao = historico.get(id) ?? id;
  if (!/^\d{14}$/.test(id) || vistos.has(versao)) throw Error("Versão ausente ou duplicada em " + arquivo);
  vistos.add(versao);
  hash.update(arquivo + ":" + versao + "\n").update(readFileSync("supabase/migrations/" + arquivo));
}
if (process.argv[2]) {
  const dados = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const remoto = (dados.migrations ?? dados).map(m => m.version).sort();
  if (JSON.stringify(remoto) !== JSON.stringify([...vistos].sort())) throw Error("Histórico divergente. Compare as versões antes de publicar.");
  console.log("Histórico de versões conferido.");
}
console.log(arquivos.length, "migrações locais. SHA-256 do conjunto", hash.digest("hex"));
