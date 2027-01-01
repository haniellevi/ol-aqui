import "server-only";
import { cache } from "react";
import { auth } from "@clerk/nextjs/server";
import { seguro } from "@/lib/dados/seguro";
import { ESPERA_MAXIMA_MS } from "@/lib/premiado/indicacao";
import { NOME_ACAO, SITUACOES_HOJE, type AcaoPremiada, type SituacaoHoje } from "@/lib/premiado/regras";
import { createClient } from "@/lib/supabase/server";

// Mercado Premiado: leituras do site. Quem decide é o banco (migrações 20270102*). O que chega é conferido aqui:
// formato inesperado vale como falha de leitura, nunca como "0 números".

export type ResumoPremiado = {
  ligado: boolean;
  fechaEm: string | null;
  premio: { titulo: string; texto: string | null; foto: string | null; loja: { nome: string; slug: string } | null } | null;
  /** numeroGanhador nulo: ninguém participou. vizinhos: os números mais próximos do resultado. */
  ultimo: {
    numeroLoteria: string; numeroGanhador: string | null; nome: string | null; cidade: string | null;
    foto: string | null; extracaoEm: string; vizinhos: string[];
  } | null;
  /** AAAA-MM-DD: a sexta da lista que já fechou e ainda espera o resultado. */
  esperando: string | null;
};
export type NumeroDaSorte = { numero: string; acao: AcaoPremiada; estado: "valendo" | "em_analise"; criadoEm: string };
export type MeusNumeros = {
  ligado: boolean;
  fechaEm: string | null;
  situacao: SituacaoHoje | null;
  /** AAAA-MM-DD, sempre depois de hoje. Nulo: nenhum dia marcado. */
  proximoDia: string | null;
  /** Só os que valem: em análise ainda não conta. */
  total: number;
  numeros: NumeroDaSorte[];
  /** Os números que valem na lista que já fechou e ainda não tem ganhador confirmado. */
  esperando: { fechouEm: string; numeros: string[] } | null;
};

type Objeto = Record<string, unknown>;
const objeto = (v: unknown): Objeto | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Objeto) : null);
const texto = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const foto = (v: unknown): string | null => (typeof v === "string" && v.startsWith("https://") ? v : null);
const ehData = (v: unknown): v is string => typeof v === "string" && Number.isFinite(Date.parse(v));
const ehDia = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && ehData(v);
const ehNumero = (v: unknown): v is string => typeof v === "string" && /^\d{5}$/.test(v);

const SEM_RESUMO: ResumoPremiado = { ligado: false, fechaEm: null, premio: null, ultimo: null, esperando: null };

function lerPremio(v: unknown): ResumoPremiado["premio"] {
  const p = objeto(v), titulo = texto(p?.titulo), loja = objeto(p?.loja);
  const nome = texto(loja?.nome), slug = texto(loja?.slug);
  return p && titulo ? { titulo, texto: texto(p.texto), foto: foto(p.foto_url), loja: nome && slug ? { nome, slug } : null } : null;
}

function lerUltimo(v: unknown): ResumoPremiado["ultimo"] {
  const u = objeto(v);
  if (!u || !ehNumero(u.numero_loteria) || !ehData(u.extracao_em)) return null;
  return {
    numeroLoteria: u.numero_loteria,
    numeroGanhador: ehNumero(u.numero_ganhador) ? u.numero_ganhador : null,
    nome: texto(u.nome), cidade: texto(u.cidade), foto: foto(u.foto_url), extracaoEm: u.extracao_em,
    vizinhos: Array.isArray(u.vizinhos) ? u.vizinhos.filter(ehNumero) : [],
  };
}

function lerEsperando(v: unknown): MeusNumeros["esperando"] {
  if (v === null || v === undefined) return null;
  const e = objeto(v);
  if (!e || !ehDia(e.fechou_em) || !Array.isArray(e.numeros) || !e.numeros.length || !e.numeros.every(ehNumero)) throw new Error("Números da lista fechada inválidos.");
  return { fechouEm: e.fechou_em, numeros: e.numeros };
}

/** Prêmio, fechamento e último sorteio de uma região. Nulo = falha de leitura. */
export const lerResumoPremiado = cache((regiaoId: string): Promise<ResumoPremiado | null> => seguro(async () => {
  const { data, error } = await (await createClient()).rpc("premiado_resumo", { p_regiao: regiaoId }).abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
  const r = objeto(data);
  if (error || !r || typeof r.ligado !== "boolean") throw new Error("Resumo do Mercado Premiado indisponível.");
  if (!r.ligado) return SEM_RESUMO;
  if (!ehData(r.fecha_em)) throw new Error("Resumo do Mercado Premiado inválido.");
  return { ligado: true, fechaEm: r.fecha_em, premio: lerPremio(r.premio), ultimo: lerUltimo(r.ultimo), esperando: ehDia(r.esperando) ? r.esperando : null };
}, null));

/** O mesmo, para quem só mostra algo com o programa ligado: falha de leitura = como se estivesse desligado. */
export const resumoPremiado = async (regiaoId: string): Promise<ResumoPremiado> => (await lerResumoPremiado(regiaoId)) ?? SEM_RESUMO;

/** Os números da pessoa logada no período aberto, sem os cancelados. Nulo = falha de leitura ou visitante. */
export const meusNumeros = cache(async (): Promise<MeusNumeros | null> => {
  const { userId } = await auth();
  if (!userId) return null;
  return seguro(async () => {
    const { data, error } = await (await createClient()).rpc("premiado_meus_numeros").abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
    const r = objeto(data);
    if (error || !r) throw new Error("Números indisponíveis.");
    if (r.fecha_em === null) return { ligado: false, fechaEm: null, situacao: null, proximoDia: null, total: 0, numeros: [], esperando: null };
    const situacao = SITUACOES_HOJE.find((s) => s === r.situacao_hoje);
    if (!ehData(r.fecha_em) || !situacao || !Array.isArray(r.numeros)) throw new Error("Números inválidos.");
    const numeros = r.numeros.flatMap((v): NumeroDaSorte[] => {
      const n = objeto(v);
      if (n?.estado === "cancelado") return [];
      if (!n || !ehNumero(n.numero) || typeof n.acao !== "string" || !Object.hasOwn(NOME_ACAO, n.acao) || !ehData(n.criado_em)
        || (n.estado !== "valendo" && n.estado !== "em_analise")) throw new Error("Número inválido.");
      return [{ numero: n.numero, acao: n.acao as AcaoPremiada, estado: n.estado, criadoEm: n.criado_em }];
    });
    return {
      ligado: true, fechaEm: r.fecha_em, situacao, proximoDia: ehData(r.proximo_dia) ? r.proximo_dia : null,
      total: numeros.filter((n) => n.estado === "valendo").length, numeros, esperando: lerEsperando(r.esperando),
    };
  }, null);
});

/**
 * Quantos números a pessoa ganhou e ainda não viu. Nulo = não deu para saber. O sino chama a cada minuto em cada
 * aba: por isso não anota falha no painel.
 */
export async function numerosNovos(): Promise<number | null> {
  try {
    const { data, error } = await (await createClient()).rpc("premiado_numeros_novos").abortSignal(AbortSignal.timeout(ESPERA_MAXIMA_MS));
    return !error && Number.isSafeInteger(data) && data >= 0 ? data : null;
  } catch {
    return null;
  }
}
