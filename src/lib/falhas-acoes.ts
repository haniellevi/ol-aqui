"use server";

import { registrarFalha } from "@/lib/falhas";

/**
 * Chamada pela tela de erro (sem login). Só aceita os dois tipos de tela, para que nenhum
 * visitante consiga anotar outro tipo de falha.
 */
export async function registrarErroTela(tipo: "erro_tela" | "erro_pagina_global"): Promise<void> {
  if (tipo !== "erro_tela" && tipo !== "erro_pagina_global") return;
  await registrarFalha(tipo);
}
