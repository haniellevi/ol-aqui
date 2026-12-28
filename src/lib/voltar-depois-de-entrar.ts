import { caminhoInterno } from "@/lib/caminho-seguro";

// Depois de entrar, a pessoa volta ao mesmo endereço e a ação que ela pediu continua.
// Só estas ações podem continuar; qualquer outro valor é ignorado.
export const ACOES_VOLTA = ["salvar", "conversar", "denunciar"] as const;
export type AcaoVolta = (typeof ACOES_VOLTA)[number];

/** Ação da lista fechada ou null. */
export function acaoVolta(valor: string | string[] | null | undefined): AcaoVolta | null {
  const t = Array.isArray(valor) ? valor[0] : valor;
  return (ACOES_VOLTA as readonly string[]).includes(t ?? "") ? (t as AcaoVolta) : null;
}

/**
 * Único lugar que monta o endereço de volta: passa por caminhoInterno (nunca outro site)
 * e acrescenta a ação, se houver. Sem caminho válido, volta para o início.
 */
export function enderecoDeVolta(caminho: string | null | undefined, acao?: AcaoVolta | null): string {
  const base = caminhoInterno(caminho);
  if (!base) return "/";
  if (!acao) return base;
  const u = new URL(base, "https://olaki.invalid");
  u.searchParams.set("acao", acao);
  return caminhoInterno(u.pathname + u.search + u.hash) ?? base;
}

// Login e Entrar não voltam para si mesmos: nesses casos não há lugar para voltar.
const SEM_VOLTA = /^\/(?:entrar|confirmar-celular|completar-perfil|conta-em-exclusao)(?:[/?#]|$)/;

/** Caminho do próprio site para onde dá para voltar, ou null. */
export function lugarDeVolta(caminho: string | null | undefined): string | null {
  const c = caminhoInterno(caminho);
  return c && !SEM_VOLTA.test(c) ? c : null;
}

/** Endereço do login que volta para o caminho (ou o login simples, sem volta). */
export function enderecoEntrar(caminho: string | null | undefined): string {
  const c = lugarDeVolta(caminho);
  return c ? `/entrar?redirect_url=${encodeURIComponent(c)}` : "/entrar";
}

/** Endereço sem a ação (depois que ela rodou, recarregar não repete). */
export function semAcaoVolta(caminho: string): string {
  const u = new URL(caminho, "https://olaki.invalid");
  u.searchParams.delete("acao");
  return caminhoInterno(u.pathname + u.search + u.hash) ?? "/";
}

/** Tira a ação do endereço da página aberta, sem repetir nada. */
export function tirarAcaoDaPagina(substituir: (endereco: string) => void) {
  if (typeof window === "undefined") return;
  const atual = window.location.pathname + window.location.search + window.location.hash;
  const novo = semAcaoVolta(atual);
  if (novo !== atual) substituir(novo);
}

// A marca fica só neste aparelho: um link recebido de outra pessoa com ?acao= não age sozinho.
const CHAVE = "mr-acao-volta";
const VALIDADE_MS = 30 * 60 * 1000;

/** Guarda a ação pedida antes de ir para o login. Sem armazenamento, a ação simplesmente não roda sozinha. */
export function guardarMarcaAcao(acao: AcaoVolta, anuncioId: string) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ acao, id: anuncioId, em: Date.now() }));
  } catch {
    /* armazenamento bloqueado */
  }
}

/** A marca vale se for desta ação, deste anúncio e de até 30 minutos atrás. */
export function marcaDaAcao(acao: AcaoVolta, anuncioId: string): boolean {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null") as { acao?: unknown; id?: unknown; em?: unknown } | null;
    return !!v && v.acao === acao && v.id === anuncioId && typeof v.em === "number" && Date.now() - v.em <= VALIDADE_MS;
  } catch {
    return false;
  }
}

export function limparMarcaAcao() {
  try {
    localStorage.removeItem(CHAVE);
  } catch {
    /* nada a fazer */
  }
}
