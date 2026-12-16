import "server-only";

// A origem é fixa, nunca extraída de cabeçalhos ou do token recebido.
const emissor = "clerk.mercadodaregiao.com.br";
let cache: { ate: number; chaves: string[] } | undefined;

function instanciaDeProducao() {
  const publica = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  return publica === "pk_live_" + btoa(emissor + "$").replace(/=+$/, "");
}

export function chavesConfiguradas(): string[] | undefined {
  const valor = process.env.CLERK_JWT_KEY;
  if (!valor || !instanciaDeProducao()) return;
  return valor.split(",");
}

export async function chavesDaInstancia(): Promise<string[] | undefined> {
  if (!instanciaDeProducao()) return;
  if (cache && cache.ate > Date.now()) return cache.chaves;

  try {
    const resposta = await fetch(`https://${emissor}/.well-known/jwks.json`, {
      redirect: "error", credentials: "omit", signal: AbortSignal.timeout(2000),
    });
    if (!resposta.ok) return;
    const { keys } = await resposta.json();
    if (!Array.isArray(keys)) return;
    const assinaturas = keys.filter((k) => k?.kty === "RSA" && k.alg === "RS256" && k.use === "sig");
    if (!assinaturas.length) return;
    const chaves = await Promise.all(assinaturas.map(async (jwk) => {
      const chave = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["verify"]);
      const bytes = await crypto.subtle.exportKey("spki", chave);
      return btoa(String.fromCharCode(...new Uint8Array(bytes)));
    }));
    // Só chaves públicas concluídas. Uma promessa de rede não pode atravessar requisições do Worker.
    cache = { ate: Date.now() + 60_000, chaves };
    return chaves;
  } catch {
    // Sem chaves, permanece a recusa original do Clerk.
    return;
  }
}
