"use server";

import { headers } from "next/headers";
import { registrarFalha } from "@/lib/falhas";

// Tela de erro não tem login. Mesmo limite por endereço que o site usa nas ações públicas (busca com IA):
// cada endereço anota poucos erros por minuto, e o resto é descartado sem gravar nada.
const POR_MINUTO = 10;
const MINUTO_MS = 60_000;
const MAX_ENDERECOS = 5000;
const chamadas = new Map<string, number[]>();

function dentroDoLimite(endereco: string, agora = Date.now()): boolean {
  const recentes = (chamadas.get(endereco) ?? []).filter((t) => agora - t < MINUTO_MS);
  const cabe = recentes.length < POR_MINUTO;
  if (cabe) recentes.push(agora);
  chamadas.delete(endereco);
  chamadas.set(endereco, recentes);
  for (const [quem] of chamadas) {
    if (chamadas.size <= MAX_ENDERECOS) break;
    chamadas.delete(quem);
  }
  return cabe;
}

async function enderecoDeQuem(): Promise<string> {
  try {
    const h = await headers();
    return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "anonimo").trim().slice(0, 64);
  } catch {
    return "anonimo";
  }
}

/**
 * Chamada pela tela de erro (sem login). Só aceita os dois tipos de tela, para que nenhum
 * visitante consiga anotar outro tipo de falha, e só anota uns poucos por minuto de cada endereço.
 */
export async function registrarErroTela(tipo: "erro_tela" | "erro_pagina_global"): Promise<void> {
  if (tipo !== "erro_tela" && tipo !== "erro_pagina_global") return;
  if (!dentroDoLimite(await enderecoDeQuem())) return;
  await registrarFalha(tipo);
}
