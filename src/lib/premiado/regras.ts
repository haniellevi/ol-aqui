// Mercado Premiado: regras que o site e o navegador usam. Quem decide é o banco (migrações 20270102*);
// aqui ficam só os formatos, os nomes e a conta do ganhador para mostrar na tela.

/** Código do link de indicação: 7 letras ou números, sem I, O, 0 e 1. Igual ao do banco (premiado_codigos). */
export const CODIGO_INDICACAO = /^[A-HJ-NP-Z2-9]{7}$/;

export type AcaoPremiada = "captura" | "indicou" | "indicado" | "anuncio" | "loja" | "radar" | "vendido";

/** O que a pessoa fez para ganhar o número. */
export const NOME_ACAO: Record<AcaoPremiada, string> = {
  captura: "Pegou o número do dia",
  indicou: "Indicou um amigo",
  indicado: "Entrou pelo link de um amigo",
  anuncio: "Publicou um anúncio",
  loja: "Criou uma loja",
  radar: "Fez um pedido no Radar",
  vendido: "Marcou um anúncio como vendido",
};

/**
 * O número mais próximo do resultado, para cima ou para baixo. Empate: o maior.
 * 99999 e 00000 não são vizinhos. Sem números → null.
 */
export function maisProximo(numeros: string[], resultado: string): string | null {
  const alvo = Number(resultado);
  let melhor: string | null = null;
  for (const n of numeros) {
    const diferenca = melhor === null ? -1 : Math.abs(Number(n) - alvo) - Math.abs(Number(melhor) - alvo);
    if (diferenca < 0 || (diferenca === 0 && Number(n) > Number(melhor))) melhor = n;
  }
  return melhor;
}

/** Por que dá ou não para pegar o número agora (premiado_meus_numeros, campo situacao_hoje). */
export const SITUACOES_HOJE = ["pode", "ja_pegou", "fora_do_dia", "limite", "sem_captura", "sem_whatsapp", "nao_participa"] as const;
export type SituacaoHoje = (typeof SITUACOES_HOJE)[number];

const DIA_MS = 86_400_000;
const diaFortaleza = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" });
// Dias puros (AAAA-MM-DD) viram meia-noite em UTC: a conta entre dois dias não depende de fuso.
const diaDe = (quando: Date) => Date.parse(diaFortaleza.format(quando));
const semanaDe = (dia: number) => new Intl.DateTimeFormat("pt-BR", { weekday: "long", timeZone: "UTC" }).format(dia).replace("-feira", "");
const diaEMes = (dia: number) => new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", timeZone: "UTC" }).format(dia);
/** A lista fecha quando o sábado começa: para a pessoa, o último dia é a sexta. */
const ultimoDia = (fechaEm: string) => diaDe(new Date(Date.parse(fechaEm) - 1));

/** "sexta, 5 de fevereiro" */
export const ultimoDiaDaLista = (fechaEm: string) => `${semanaDe(ultimoDia(fechaEm))}, ${diaEMes(ultimoDia(fechaEm))}`;

/** "fecha hoje", "fecha amanhã", "fecha em 5 dias", em dias do calendário de Fortaleza. */
export function quandoFecha(fechaEm: string, agora = new Date()): string {
  const dias = Math.round((ultimoDia(fechaEm) - diaDe(agora)) / DIA_MS);
  return dias <= 0 ? "fecha hoje" : dias === 1 ? "fecha amanhã" : `fecha em ${dias} dias`;
}

/** A lista fecha quando o primeiro sábado do mês começa: hoje é a sexta, véspera dele? Mesma conta de premiado_calendario. */
export function ehUltimoDiaDaLista(agora = new Date()): boolean {
  const amanha = new Date(diaDe(agora) + DIA_MS);
  return amanha.getUTCDay() === 6 && amanha.getUTCDate() <= 7;
}

/** Segundos que faltam para o dia acabar em Fortaleza (3 horas atrás do horário universal, sem horário de verão). */
export const segundosAteMeiaNoite = (agora = new Date()) => Math.ceil((diaDe(agora) + DIA_MS + 3 * 3_600_000 - agora.getTime()) / 1000);

/** Quando dá para pegar outro número: "amanhã", "na sexta", "no próximo sábado". Recebe AAAA-MM-DD. */
export function voltaEm(proximoDia: string, agora = new Date()): string {
  const dia = Date.parse(proximoDia);
  const dias = Math.round((dia - diaDe(agora)) / DIA_MS);
  if (dias === 1) return "amanhã";
  const semana = semanaDe(dia);
  const masculino = semana === "sábado" || semana === "domingo";
  return `${masculino ? "no" : "na"} ${dias >= 7 ? (masculino ? "próximo " : "próxima ") : ""}${semana}`;
}

/** "6 de janeiro", de AAAA-MM-DD. */
export const diaDoMes = (dia: string) => diaEMes(Date.parse(dia));

/** Assunto da Ajuda com as dúvidas do programa (ajuda_categorias.slug). Aparece na página dele e em /ajuda. */
export const ASSUNTO_PREMIADO = "premiado";

// ---------------------------------------------------------------------------
// Painel (/admin/premiado)
// ---------------------------------------------------------------------------

/** A página pública /mercado-premiado existe: os convites e os links do site podem levar a ela. */
export const PAGINA_PUBLICA_PRONTA: boolean = true;

/** Lista fechada há tantos dias e ainda sem resultado: a equipe deve digitar. A Loteria Federal corre duas vezes por semana. */
export const DIAS_SEM_RESULTADO = 3;

/** Cada período tem os números de 00000 a 99999. Perto do fim, o painel avisa. */
export const NUMEROS_DO_PERIODO = 100_000;
export const NUMEROS_PERTO_DO_FIM = 90_000;

/** "1 número", "1.540 números". */
export const quantosNumeros = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "número" : "números"}`;

/** "o número mais próximo", "os 10 números mais próximos". */
export const osMaisProximos = (n: number) => (n === 1 ? "o número mais próximo" : `os ${n} números mais próximos`);

/** Situação hoje do anúncio que deu o número vencedor. */
export const SITUACAO_ANUNCIO: Record<string, string> = {
  no_ar: "anúncio no ar",
  vendido: "anúncio vendido",
  fora_do_ar: "anúncio fora do ar",
  bloqueado: "anúncio bloqueado",
  apagado: "anúncio apagado",
};

/** Pergunta do botão de ligar e desligar uma região. */
export function perguntaDoBotao(regiao: string, ligar: boolean): { titulo: string; texto: string; acao: string; perigo?: boolean } {
  return ligar
    ? { titulo: `Ligar o Mercado Premiado em ${regiao}?`, texto: "Os números começam a valer agora e aparecem no site.", acao: "Ligar" }
    : { titulo: `Desligar o Mercado Premiado em ${regiao}?`, texto: "Os números já entregues continuam guardados. Ninguém ganha número novo e o site para de mostrar o programa.", acao: "Desligar", perigo: true };
}

/** Por que a indicação foi para análise (premiado_indicacoes.suspeitas). */
export const NOME_SUSPEITA: Record<string, string> = {
  mesmo_aparelho: "Os dois usaram o mesmo aparelho",
  mesma_internet: "Os dois usaram a mesma internet",
  muitas_no_dia: "Quem indicou trouxe muitos amigos no mesmo dia",
};

/** Motivos que o banco escreve em premiado_indicacoes.motivo. Texto fora desta lista foi escrito no painel. */
export const MOTIVO_INDICACAO: Record<string, string> = {
  falha_no_credito: "Não deu certo na hora; aprovar dá os números.",
  numeros_acabaram: "Os números do período tinham acabado. Aprove quando abrir o próximo período.",
  whatsapp_repetido: "O WhatsApp do amigo já tinha sido usado em outra conta.",
  programa_desligado: "O Mercado Premiado estava desligado quando o amigo confirmou o WhatsApp.",
  amigo_nao_participa: "O amigo não pode participar: é da equipe, está bloqueado ou a conta está na lixeira.",
  recusada_no_painel: "Recusada no painel, sem motivo escrito.",
};

/** Situações de uma indicação, na ordem do filtro. A primeira é a que abre. */
export const SITUACAO_INDICACAO: { id: string; nome: string }[] = [
  { id: "para_decidir", nome: "Esperando decisão" },
  { id: "em_analise", nome: "Em análise" },
  { id: "aguardando_whatsapp", nome: "Falta o amigo confirmar o WhatsApp" },
  { id: "aguardando_acao", nome: "Falta o amigo usar o site" },
  { id: "valendo", nome: "Valendo" },
  { id: "recusada", nome: "Recusadas" },
  { id: "todas", nome: "Todas" },
];
export const ESTADO_INDICACAO: Record<string, string> = {
  em_analise: "Em análise",
  aguardando_whatsapp: "Falta o WhatsApp",
  aguardando_acao: "Falta usar o site",
  valendo: "Valendo",
  recusada: "Recusada",
};

/** O que a pessoa perdeu em cada falha (premiado_falhas.acao). */
export const NOME_FALHA_PREMIADO: Record<string, string> = {
  anuncio: "Não recebeu os números do anúncio.",
  vendido: "Não recebeu os números do anúncio vendido.",
  loja: "Não recebeu os números da loja.",
  radar: "Não recebeu os números do pedido no Radar.",
  tirar: "O anúncio saiu do ar, mas os números dele não foram retirados.",
  devolver: "O anúncio voltou ao ar, mas os números dele não voltaram.",
  indicacao: "A indicação não deu os números na hora. Veja se ela está na lista de indicações.",
  telefone: "O WhatsApp confirmado não entrou na conferência de números repetidos.",
};
