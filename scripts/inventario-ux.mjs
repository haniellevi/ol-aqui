// Triagem de telas. O JSX importado pode mudar o resultado no navegador.
import { readdirSync, readFileSync } from "node:fs";

const paginas = readdirSync("src/app", { recursive: true }).filter(f => f.endsWith("/page.tsx") || f === "page.tsx").sort();
const linhas = paginas.map(arquivo => {
  const s = readFileSync("src/app/" + arquivo, "utf8");
  const area = arquivo.startsWith("admin/") ? "Painel" : arquivo.startsWith("(conta)/") ? "Conta" : "Site e outros";
  return {
    area, arquivo,
    acoes: (s.match(/<(?:Botao|Button|button|Link|a)\b/g) ?? []).length,
    estreita: /<PaginaConta>/.test(s) || /max-w-(?:sm|md|lg|xl)\b/.test(s),
    detalhes: /<(?:details|Accordion)\b/.test(s),
    titulos: (s.match(/<h[12]\b|<TopoConta\b/g) ?? []).length,
    tabelas: /<(?:table|Table)\b/.test(s),
  };
});
for (const area of new Set(linhas.map(l => l.area))) {
  const grupo = linhas.filter(l => l.area === area);
  console.log(area, grupo.length, "páginas,", grupo.filter(l => l.estreita && l.acoes >= 6).length, "com largura restrita e 6+ ações,", grupo.filter(l => l.tabelas).length, "com tabela");
  for (const l of grupo.sort((a,b)=>b.acoes-a.acoes).slice(0,3)) console.log(l.acoes, l.arquivo);
}
if (process.argv.includes("--json")) console.log(JSON.stringify(linhas, null, 2));
