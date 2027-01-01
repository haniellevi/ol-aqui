import "server-only";

// Mercado Premiado: leitura da Loteria Federal na Caixa. Só a rotina usa (/api/interno/premiado).
// Aqui nada é adivinhado: resposta diferente da conhecida, buraco entre dois concursos ou data fora de ordem valem
// como falha, e o painel deixa digitar o resultado. O banco confere a data de novo antes de guardar.

const ENDERECO = "https://servicebus2.caixa.gov.br/portaldeloterias/api/federal";
const PRAZO_PEDIDO_MS = 8_000;
/** Prazo da busca inteira: a rotina do banco espera um minuto pela resposta do site. */
const PRAZO_BUSCA_MS = 25_000;
/** Quantos concursos dá para voltar a partir do mais novo. São dois por semana: cobre mais de um mês. */
const VOLTAS = 12;
const PREMIOS = 5;
const ZERADO = "00000";

export type Extracao = { concurso: number; data: string /* AAAA-MM-DD */; numero: string /* 5 dígitos */ };
/** "ainda_nao": a Caixa respondeu certo e não houve extração depois do fechamento. "falhou": precisa de alguém. */
export type Busca = { situacao: "achou"; extracao: Extracao } | { situacao: "ainda_nao" } | { situacao: "falhou" };

const FALHOU: Busca = { situacao: "falhou" };
const diaFortaleza = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" });

/** AAAA-MM-DD que existe no calendário. */
function diaQueExiste(dia: unknown): dia is string {
  if (typeof dia !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dia)) return false;
  const d = new Date(`${dia}T00:00:00Z`);
  return Number.isFinite(d.getTime()) && d.toISOString().startsWith(dia);
}

/** O 1º prêmio de uma extração, com os 5 últimos dígitos. Qualquer coisa fora do formato conhecido → null. */
export function lerExtracao(json: unknown, agora = new Date()): Extracao | null {
  if (!json || typeof json !== "object") return null;
  const { numero: concurso, dataApuracao, listaDezenas } = json as Record<string, unknown>;
  if (typeof concurso !== "number" || !Number.isSafeInteger(concurso) || concurso <= 0) return null;

  const partes = typeof dataApuracao === "string" ? dataApuracao.match(/^(\d{2})\/(\d{2})\/(\d{4})$/) : null;
  const data = partes ? `${partes[3]}-${partes[2]}-${partes[1]}` : null;
  if (!diaQueExiste(data) || data > diaFortaleza.format(agora)) return null;

  // A Caixa publica 6 dígitos com zero na frente.
  if (!Array.isArray(listaDezenas) || listaDezenas.length !== PREMIOS) return null;
  if (!listaDezenas.every((d): d is string => typeof d === "string" && /^0?\d{5}$/.test(d))) return null;
  // Lista ainda não preenchida: prêmios todos iguais, zeros repetidos ou o 1º prêmio zerado. Se um dia o 1º prêmio for
  // mesmo 00000, alguém digita no painel.
  const premios = listaDezenas.map((d) => d.slice(-5));
  if (new Set(premios).size === 1 || premios[0] === ZERADO || premios.filter((d) => d === ZERADO).length > 1) return null;
  return { concurso, data, numero: premios[0] };
}

/**
 * A primeira extração depois da sexta em que a lista fechou. Parte da mais nova e volta de uma em uma até achar
 * uma de antes do fechamento (ou do próprio dia): a seguinte a ela é a que vale. Sem ver essa de antes, não há
 * prova de que não faltou nenhuma no caminho.
 */
export async function primeiraExtracaoDepois(fechamento: string, buscar: typeof fetch = fetch, agora = new Date()): Promise<Busca> {
  if (!diaQueExiste(fechamento)) return FALHOU;
  const fim = AbortSignal.timeout(PRAZO_BUSCA_MS);
  const abrir = async (concurso?: number): Promise<Extracao | null> => {
    const r = await buscar(concurso === undefined ? ENDERECO : `${ENDERECO}/${concurso}`, {
      cache: "no-store", headers: { accept: "application/json" }, signal: AbortSignal.any([AbortSignal.timeout(PRAZO_PEDIDO_MS), fim]),
    });
    const e = r.ok ? lerExtracao(await r.json(), agora) : null;
    return e && (concurso === undefined || e.concurso === concurso) ? e : null;
  };
  try {
    let depois = await abrir();
    if (!depois) return FALHOU;
    if (depois.data <= fechamento) return { situacao: "ainda_nao" };
    for (let volta = 0; volta < VOLTAS && depois.concurso > 1; volta++) {
      const antes = await abrir(depois.concurso - 1);
      if (!antes || antes.data >= depois.data) return FALHOU;
      if (antes.data <= fechamento) return { situacao: "achou", extracao: depois };
      depois = antes;
    }
    return FALHOU;
  } catch {
    return FALHOU; // rede, prazo ou resposta que não é JSON
  }
}
