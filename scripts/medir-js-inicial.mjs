// Depois de npm run build, rode node scripts/medir-js-inicial.mjs [pasta .next].
// Estima o JS da rota e de seus layouts. O navegador também pode buscar scripts sob demanda.
import { readFileSync } from "node:fs";
import { join, posix } from "node:path";
import { gzipSync } from "node:zlib";

const pasta = process.argv[2] ?? ".next";
const { pages } = JSON.parse(readFileSync(join(pasta, "app-build-manifest.json"), "utf8"));
const rotas = {
  Início: "/(publico)/page",
  Busca: "/(publico)/busca/page",
  Anúncio: "/(anuncio-publico)/anuncio/[idslug]/page",
};

for (const [nome, rota] of Object.entries(rotas)) {
  if (!pages[rota]) throw new Error(`Rota ausente no manifesto de compilação: ${rota}`);
  const arquivos = new Set(pages[rota]);
  let pastaRota = posix.dirname(rota);
  while (true) {
    for (const item of pages[posix.join(pastaRota, "layout")] ?? []) arquivos.add(item);
    if (pastaRota === "/") break;
    pastaRota = posix.dirname(pastaRota);
  }
  const scripts = [...arquivos].filter((item) => item.endsWith(".js"));
  const bytes = scripts.reduce((soma, item) => soma + gzipSync(readFileSync(join(pasta, item))).length, 0);
  console.log(`${nome} · ${scripts.length} arquivos · ${bytes.toLocaleString("pt-BR")} bytes em gzip`);
}
