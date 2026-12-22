import { dataPorExtenso } from "@/components/conta/resumo-plano";
import type { testeGratis } from "./_dados";

export function avisoTesteLoja(teste: Awaited<ReturnType<typeof testeGratis>> | null) {
  if (!teste) return null;
  const prazo = teste.dias ? ` de ${teste.dias} ${teste.dias === 1 ? "dia" : "dias"}` : "";
  const inicio = `Seu teste grátis${prazo} começa ao criar a loja.`;
  if (teste.fimCampanha) {
    return `Plano com Radar grátis até ${dataPorExtenso(teste.fimCampanha)}. Verifique a loja para enviar propostas. ${inicio} Os prazos não se somam.`;
  }
  return teste.limite == null ? inicio : `${inicio} Até ${teste.limite} ${teste.limite === 1 ? "anúncio" : "anúncios"} no ar.`;
}
