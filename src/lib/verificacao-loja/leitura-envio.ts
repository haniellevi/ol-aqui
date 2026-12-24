import { MAX_ARQUIVO_VERIFICACAO_LOJA } from "./constantes";

// Leitura segura do formulário de documentos, igual para a loja com CNPJ e para a pessoa física.
const MAX_PEDIDO = 2 * MAX_ARQUIVO_VERIFICACAO_LOJA + 64 * 1024;

export function respostaEnvio(status: number, mensagem: string) {
  return Response.json({ ok: status === 200, mensagem }, { status, headers: { "Cache-Control": "no-store" } });
}

async function lerCorpo(req: Request, tipo: string) {
  const leitor = req.body?.getReader();
  if (!leitor) return null;
  const partes: Uint8Array[] = [];
  let tamanho = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    tamanho += value.length;
    if (tamanho > MAX_PEDIDO) {
      await leitor.cancel();
      return null;
    }
    partes.push(value);
  }
  return new Response(new Uint8Array(Buffer.concat(partes)), { headers: { "Content-Type": tipo } }).formData();
}

/** O formulário enviado pela própria página, ou a resposta de recusa. */
export async function lerFormularioEnvio(req: Request): Promise<FormData | Response> {
  if (req.headers.get("origin") !== new URL(req.url).origin) return respostaEnvio(403, "Abra a página de verificação no Mercado da Região.");
  const tipo = req.headers.get("content-type") ?? "";
  if (!tipo.startsWith("multipart/form-data;")) return respostaEnvio(400, "Envie os documentos pelo formulário.");
  if (Number(req.headers.get("content-length")) > MAX_PEDIDO) return respostaEnvio(413, "Cada arquivo pode ter até 2 MB.");
  try {
    return (await lerCorpo(req, tipo)) ?? respostaEnvio(413, "Cada arquivo pode ter até 2 MB.");
  } catch {
    return respostaEnvio(400, "Não foi possível ler o envio. Selecione os arquivos novamente.");
  }
}

type Leitura = { ok: true; base64: string | null } | { ok: false };

/** Arquivo ausente vale null (quando opcional); arquivo vazio ou grande demais é recusado. */
export async function lerArquivoEnvio(arquivo: FormDataEntryValue | null): Promise<Leitura> {
  if (arquivo === null) return { ok: true, base64: null };
  if (typeof arquivo === "string") return arquivo === "" ? { ok: true, base64: null } : { ok: false };
  if (arquivo.size === 0) return { ok: true, base64: null };
  if (arquivo.size > MAX_ARQUIVO_VERIFICACAO_LOJA) return { ok: false };
  return { ok: true, base64: Buffer.from(await arquivo.arrayBuffer()).toString("base64") };
}
