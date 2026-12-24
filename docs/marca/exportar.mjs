// Execute na raiz, após atualizar os SVGs com gerar-logos.mjs.
import { feiraCentralizada } from "./feira.mjs";
import sharp from "sharp";
import { copyFileSync, writeFileSync } from "node:fs";

const base = "public/logo/mercado-da-regiao-";
const app = base + "icone-app.svg";
const compartilhar = "docs/marca/mercado-da-regiao-compartilhar.svg";
writeFileSync(app, feiraCentralizada(512, 512, 3.3));
// O título do link já traz o nome. Preserve o símbolo até no recorte quadrado.
writeFileSync(compartilhar, feiraCentralizada(1200, 630, 4));
const png = svg => sharp(svg).removeAlpha().png();
// Android pode cortar tudo fora do círculo central de raio 40% do lado.
await png(Buffer.from(feiraCentralizada(512, 512, 2.8))).toFile("public/icone-maskable-512.png");
for (const lado of [180, 192, 512]) {
  await png(app).resize(lado).toFile(lado === 180 ? "public/apple-icon.png" : `public/icone-${lado}.png`);
}
await png(compartilhar).toFile("src/app/opengraph-image.png");

copyFileSync("public/apple-icon.png", "public/apple-touch-icon.png");
copyFileSync("public/icon.svg", "public/favicon-feira-01.svg");

// Contêiner ICO com as três resoluções em PNG.
const lados = [48, 32, 16];
const imagens = await Promise.all(lados.map(lado => sharp("public/icon.svg").resize(lado).png().toBuffer()));
const cabecalho = Buffer.alloc(6 + 16 * lados.length);
cabecalho.writeUInt16LE(1, 2);
cabecalho.writeUInt16LE(lados.length, 4);
let inicio = cabecalho.length;
for (const [i, imagem] of imagens.entries()) {
  const pos = 6 + 16 * i;
  cabecalho[pos] = cabecalho[pos + 1] = lados[i];
  cabecalho.writeUInt16LE(1, pos + 4);
  cabecalho.writeUInt16LE(32, pos + 6);
  cabecalho.writeUInt32LE(imagem.length, pos + 8);
  cabecalho.writeUInt32LE(inicio, pos + 12);
  inicio += imagem.length;
}
writeFileSync("public/favicon.ico", Buffer.concat([cabecalho, ...imagens]));

const pecas = [
  ["marca", 676, 112, 48],
  ["logo-fundo-escuro", 720, 90, 228],
  ["simbolo", 128, 130, 512],
  ["icone-app", 128, 386, 512],
  ["linha", 200, 590, 556],
];
const camadas = await Promise.all(pecas.map(async ([nome, largura, left, top]) => ({
  input: await sharp(base + nome + ".svg", { density: 144 }).resize(largura).png().toBuffer(), left, top,
})));
camadas.push({ input: await sharp("src/app/opengraph-image.png").resize(900).png().toBuffer(), left: 0, top: 704 });
await sharp({ create: { width: 900, height: 1177, channels: 3, background: "white" } })
  .composite(camadas).png().toFile("docs/marca/mercado-da-regiao-previa.png");
