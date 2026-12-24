// Regras da loja verificada como pessoa física (tela, rota de envio e testes). O banco confere tudo de novo.
export const API_VERIFICACAO_LOJA_PF = "/api/verificacao-loja/pessoa-fisica";
export const IDADE_MINIMA_VERIFICACAO = 18;

export const ERRO_NOME_PF = "Escreva seu nome completo, igual ao do documento.";
export const ERRO_NASCIMENTO_PF = "Confira a data de nascimento.";
export const ERRO_IDADE_PF = `É preciso ter ${IDADE_MINIMA_VERIFICACAO} anos ou mais para verificar a loja.`;

/** Tira espaços sobrando do nome. */
export function arrumarNome(nome: string): string {
  return nome.trim().replace(/\s+/g, " ");
}

export function erroNomeCompleto(texto: string): string | null {
  const nome = arrumarNome(texto);
  const certo = nome.length >= 5 && nome.length <= 120 && /^[^ ]{2,}( [^ ]+)+$/.test(nome) && !/[0-9<>@/\\{}_=*#$%&;:"]/.test(nome);
  return certo ? null : ERRO_NOME_PF;
}

/** "10051980" -> "10/05/1980", conforme a pessoa digita. */
export function mascaraData(texto: string): string {
  const d = texto.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 2), d.slice(2, 4), d.slice(4)].filter(Boolean).join("/");
}

/** "10/05/1980" -> "1980-05-10"; data que não existe devolve null. */
export function dataIso(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const data = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === iso ? iso : null;
}

/** Dia de hoje no horário da região (o servidor roda em UTC). */
function hojeIso(agora: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);
}

/** Anos completos em `agora`. */
export function idadeEm(nascimentoIso: string, agora = new Date()): number {
  const [ano, ...diaMes] = hojeIso(agora).split("-");
  const [anoN, ...diaMesN] = nascimentoIso.split("-");
  return Number(ano) - Number(anoN) - (diaMes.join("") < diaMesN.join("") ? 1 : 0);
}

export function erroNascimento(texto: string, agora = new Date()): string | null {
  const iso = dataIso(texto);
  if (!iso || iso < "1900-01-01" || iso > hojeIso(agora)) return ERRO_NASCIMENTO_PF;
  return idadeEm(iso, agora) < IDADE_MINIMA_VERIFICACAO ? ERRO_IDADE_PF : null;
}
