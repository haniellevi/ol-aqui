// Leitura pública, sem cookies. Código 1 indica falha técnica e 2 indica pendências de abertura.
import assert from "node:assert/strict";

const origem = "https://mercadodaregiao.com.br";
const pendencias = [];
const publicas = ["/", "/busca", "/lojas", "/categorias", "/entrar", "/ajuda", "/termos", "/privacidade", "/planos", "/sitemap.xml", "/robots.txt", "/manifest.webmanifest"];
const restritas = ["/minha-conta", "/admin", "/completar-perfil", "/confirmar-celular"];

function consultar(rota) {
  return fetch(origem + rota, {
    redirect: "manual",
    signal: AbortSignal.timeout(15000),
    headers: { accept: rota.includes(".") ? "*/*" : "text/html", "sec-fetch-dest": "document", "sec-fetch-mode": "navigate" },
  });
}

for (const rota of publicas) {
  const resposta = await consultar(rota);
  assert.equal(resposta.status, 200, rota + " retornou HTTP " + resposta.status);
  const pagina = await resposta.text();
  assert.ok(pagina.trim(), rota + " sem conteúdo");
  if (rota === "/entrar") {
    assert.ok(pagina.includes("pk_live_") && !pagina.includes("pk_test_"), "Conferir ambiente do login");
  }
  if (rota === "/termos" || rota === "/privacidade") {
    const visivel = pagina.replace(/<(script|style|svg|template)\b[^>]*>[\s\S]*?<\/\1>/gi, "").replace(/<[^>]+>/g, " ");
    const n = visivel.match(/\[\s*(?:a\s+preencher|preencher|inserir|a\s+definir)\b/gi)?.length ?? 0;
    if (n) pendencias.push(rota + " tem campos provisórios (" + n + ")");
  }
  if (rota === "/sitemap.xml") {
    const links = [...pagina.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]));
    assert.ok(links.length && links.every(link => link.origin === origem), "Mapa vazio ou com domínio inesperado");
    assert.equal(new Set(links.map(link => link.href)).size, links.length, "Mapa com links repetidos");
    for (const prefixo of ["/c/", "/loja/", "/anuncio/"]) {
      if (!links.some(link => link.pathname.startsWith(prefixo))) pendencias.push("Mapa sem links de " + prefixo);
    }
    console.log("Endereços únicos no mapa", links.length);
  }
}

for (const rota of restritas) {
  const resposta = await consultar(rota);
  await resposta.body?.cancel();
  const destino = new URL(resposta.headers.get("location") ?? "/", origem);
  assert.ok([302, 303, 307, 308].includes(resposta.status) && destino.origin === origem && destino.pathname === "/entrar",
    rota + " não redirecionou para a entrada");
}

console.log("Rotas públicas acessíveis", publicas.length);
console.log("Rotas restritas encaminhadas para a entrada", restritas.length);
for (const item of pendencias) console.warn("Pendente", item);
if (pendencias.length) process.exitCode = 2;
