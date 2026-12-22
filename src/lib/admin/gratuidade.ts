const DIA = 86_400_000;

function dataCivil(valor: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(valor)) return NaN;
  const ms = Date.parse(valor + "T00:00:00Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === valor ? ms : NaN;
}

// O dia de início também conta. O cálculo em UTC evita depender do fuso do aparelho.
export function duracaoGratuita(inicio: string, fim: string) {
  const dias = (dataCivil(fim) - dataCivil(inicio)) / DIA + 1;
  return dias > 0 ? dias : 0;
}

export function fimEm90Dias(inicio: string) {
  const dia = dataCivil(inicio);
  return Number.isFinite(dia) ? new Date(dia + 89 * DIA).toISOString().slice(0, 10) : "";
}
