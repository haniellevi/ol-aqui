// Executar com node docs/marca/propostas/gerar.mjs. Não altera os arquivos oficiais.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { feira } from "../feira.mjs";
import sharp from "sharp";

const destino = (arquivo) => fileURLToPath(new URL(arquivo, import.meta.url));
const original = readFileSync(destino("../../../public/logo/mercado-da-regiao-marca.svg"), "utf8");
const nome = original.match(/<path fill="#4B1248" d="[^"]+"\/>/g)?.at(-1);
if (!nome) throw Error("Verifique a assinatura em curvas do logo oficial.");

const uva = "#4B1248", pin = "#FF6A13", branco = "#FFFFFF";
const local = (x, y, escala, fundo) => `<g transform="translate(${x} ${y}) scale(${escala})">
  <path fill="${pin}" d="M0 40C-6 31-21 14-21 0a21 21 0 1 1 42 0C21 14 6 31 0 40Z"/>
  <circle r="8" fill="${fundo}"/>
</g>`;

const opcoes = [
  {
    arquivo: "feira", titulo: "Feira", ideia: "O M desenha o toldo de uma loja.",
    desenho: (tinta, fundo) => feira(tinta, fundo, pin)
  },
  {
    arquivo: "sacola", titulo: "Sacola", ideia: "A alça une as duas pontas do M.",
    desenho: (tinta, fundo) => `
      <path fill="none" stroke="${tinta}" stroke-width="13" d="M27 50V37a29 29 0 0 1 58 0V50"/>
      <path fill="${tinta}" d="M8 50Q9 40 19 40H93Q103 40 104 50L111 110Q113 128 95 128H17Q-1 128 1 110Z"/>
      <path fill="none" stroke="${fundo}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round" d="M26 106L30 65L56 99L82 65L86 106"/>
      ${local(56, 59, .54, tinta)}`
  },
  {
    arquivo: "encontro", titulo: "Encontro", ideia: "Dois caminhos se encontram no pin.",
    desenho: (tinta, fundo) => `
      <path fill="${tinta}" d="M1 80Q1 49 32 42L56 77L80 42Q111 49 111 80V125Q88 125 88 101V75L56 121L24 75V101Q24 125 1 125Z"/>
      ${local(56, 26, 1, fundo)}`
  }
];

function svg(largura, altura, corpo, titulo, lado = largura) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${largura} ${altura}" width="${lado}" height="${lado * altura / largura}" role="img" aria-label="${titulo}">${corpo}</svg>\n`;
}

let painel = `<rect width="1080" height="796" fill="#F7F8FA"/>
  <g fill="${uva}" font-family="Noto Sans, sans-serif">
  <text x="48" y="62" font-size="30" font-weight="700">Mercado da Região</text>
  <text x="1030" y="60" font-size="18" text-anchor="end">Estudos de marca e ícone</text>`;
for (const [i, {arquivo, titulo, ideia, desenho}] of opcoes.entries()) {
  const marca = `<g transform="translate(0 2)">${desenho(uva, branco)}</g>${nome}`;
  const icone = `<rect width="160" height="160" rx="37" fill="${uva}"/><g transform="translate(35.2 25.6) scale(.8)">${desenho(branco, uva)}</g>`;
  const alt = `Mercado da Região · ${titulo}`;
  const imagem = svg(160,160,icone,alt,512);
  writeFileSync(destino(arquivo+"-logo.svg"),svg(677,136,marca,alt));
  writeFileSync(destino(arquivo+"-icone.svg"), imagem);
  await sharp(Buffer.from(imagem)).png().toFile(destino(arquivo+"-512.png"));
  painel += `<g transform="translate(36 ${96 + i * 228})">
    <rect width="1008" height="208" rx="20" fill="white" stroke="#E6E0E9"/>
    <text x="32" y="46" font-size="21" font-weight="700">0${i+1}   ${titulo}</text>
    <text x="226" y="46" font-size="18" fill="#5E5266">${ideia}</text>
    <g transform="translate(32 66) scale(.86)">${marca}</g>
    <path stroke="#E6E0E9" d="M720 32V176"/>
    <g transform="translate(764 40) scale(.8)">${icone}</g>
    <g transform="translate(926 84) scale(.25)">${icone}</g>
  </g>`;
}
await sharp(Buffer.from(svg(1080,796,painel+"</g>","Três propostas de marca"))).png().toFile(destino("comparativo.png"));
