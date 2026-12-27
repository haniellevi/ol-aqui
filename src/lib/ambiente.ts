/**
 * Uma só regra para dizer se as travas de cobrança valem.
 * Padrão fechado: sem variável nenhuma, as travas ligam.
 * Só MDR_AMBIENTE=desenvolvimento as desliga (uso local, com cobrança de teste).
 * Enquanto a variável não existe, vale o VERCEL_ENV antigo: production liga, os outros desligam.
 */
type Env = Record<string, string | undefined>;

export function travasDeCobrancaLigadas(env: Env = process.env): boolean {
  const ambiente = env.MDR_AMBIENTE?.trim();
  if (ambiente) return ambiente !== "desenvolvimento";
  const legado = env.VERCEL_ENV?.trim();
  if (legado) return legado === "production";
  return true;
}
