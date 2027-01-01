import "server-only";
import { SITE } from "@/lib/formato";
import { segundosAteMeiaNoite } from "@/lib/premiado/regras";

// Lembrete no celular: avisa o serviço de notificação do navegador que há uma mensagem para aquele aparelho. O pedido vai
// vazio: o texto é buscado pelo próprio aparelho em /api/premiado/aviso. Por isso basta assinar o pedido (VAPID), sem
// cifrar nada e sem biblioteca. As chaves ficam só nas variáveis do servidor e nunca aparecem em erro ou registro.

export type ChavesPush = { publica: string; privada: string; contato: string };

const PRAZO_MS = 4000;
const VALIDADE_S = 12 * 3600;
// A mesma lista do banco (premiado_endereco_aceito, em 20270102060000): mudou aqui, muda lá. O teste confere.
const ENDERECO = /^https:\/\/(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com))\/[!-~]*$/;

/** De qual dos quatro serviços é o endereço ("push.apple.com"). Recusa de um serviço inteiro não é problema do aparelho. */
export const servicoDe = (endpoint: string) => { const m = ENDERECO.exec(endpoint); return m?.[3] ?? m?.[1] ?? ""; };

export const enderecoAceito = (endpoint: string) => endpoint.length <= 2048 && ENDERECO.test(endpoint);

const bytes = (texto: string | undefined) => (texto && /^[A-Za-z0-9_-]+$/.test(texto) ? Buffer.from(texto, "base64url") : null);
const base64url = (dado: string | ArrayBuffer) => (typeof dado === "string" ? Buffer.from(dado) : Buffer.from(dado)).toString("base64url");

/** As chaves do servidor, ou null se falta alguma ou o formato está errado: aí nada é enviado e o botão não aparece. */
export function chavesPush(): ChavesPush | null {
  const publica = process.env.PREMIADO_VAPID_PUBLICA;
  const privada = process.env.PREMIADO_VAPID_PRIVADA;
  const pontos = bytes(publica);
  if (!publica || !privada || pontos?.length !== 65 || pontos[0] !== 4 || bytes(privada)?.length !== 32) return null;
  return { publica, privada, contato: SITE };
}

async function assinar(destino: string, { publica, privada, contato }: ChavesPush): Promise<string> {
  const pontos = Buffer.from(publica, "base64url");
  const chave = await crypto.subtle.importKey(
    "jwk",
    { kty: "EC", crv: "P-256", x: pontos.subarray(1, 33).toString("base64url"), y: pontos.subarray(33).toString("base64url"), d: privada },
    { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"],
  );
  const pedido = [
    { typ: "JWT", alg: "ES256" },
    { aud: new URL(destino).origin, exp: Math.floor(Date.now() / 1000) + VALIDADE_S, sub: contato },
  ].map((parte) => base64url(JSON.stringify(parte))).join(".");
  const assinatura = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chave, new TextEncoder().encode(pedido));
  return `${pedido}.${base64url(assinatura)}`;
}

/**
 * "apagar": o serviço disse que o aparelho não existe mais. "recusado": não aceitou este pedido. "fora": o serviço está
 * cheio, com erro ou não respondeu, e isso nunca é culpa do aparelho.
 */
export type Envio = "ok" | "apagar" | "recusado" | "fora";

/** Avisa um aparelho. Nunca lança. */
export async function enviarPush(endpoint: string, chaves: ChavesPush): Promise<Envio> {
  if (!enderecoAceito(endpoint)) return "recusado";
  try {
    const resposta = await fetch(endpoint, {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(PRAZO_MS),
      headers: {
        Authorization: `vapid t=${await assinar(endpoint, chaves)},k=${chaves.publica}`,
        // Celular desligado recebe quando ligar, mas só até o fim do dia: amanhã o lembrete não serve mais.
        TTL: String(segundosAteMeiaNoite()),
        Urgency: "normal",
        // Um lembrete ainda não entregue é trocado pelo novo, em vez de chegarem os dois.
        // 16 letras do base64url: se o serviço decodificar o nome, a conta fecha certa.
        Topic: "premiado-numero1",
      },
    });
    await resposta.body?.cancel(); // solta a conexão: a Cloudflare só abre 6 por vez
    if (resposta.ok) return "ok";
    if (resposta.status === 404 || resposta.status === 410) return "apagar";
    return resposta.status === 429 || resposta.status >= 500 ? "fora" : "recusado";
  } catch {
    return "fora";
  }
}
