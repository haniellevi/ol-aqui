"use client";

import { useEffect, useState } from "react";

type Campo = string | boolean | null | Record<string, string>;

function compativel(valor: unknown, inicial: Campo) {
  if (typeof inicial === "boolean") return typeof valor === "boolean";
  if (inicial === null || typeof inicial === "string") return typeof valor === "string" || (inicial === null && valor === null);
  return !!valor && typeof valor === "object" && !Array.isArray(valor) &&
    Object.values(valor).every((v) => typeof v === "string");
}

// Só a aba que está editando guarda a diferença em relação à última leitura do servidor.
export function useCampoRascunho<T extends Campo>(id: string, etapa: string, campo: string, inicial: T) {
  const chave = `mdr:rascunho:${id}:${etapa}:${campo}`;
  const base = JSON.stringify(inicial);
  const [valor, definir] = useState<T>(inicial);
  useEffect(() => {
    const original = JSON.parse(base);
    try {
      const salvo = JSON.parse(sessionStorage.getItem(chave) || "null");
      if (salvo?.base === base && compativel(salvo.valor, original)) {
        definir(salvo.valor);
        return;
      }
      if (salvo) sessionStorage.removeItem(chave);
    } catch { /* Armazenamento indisponível: manter o formulário em memória. */ }
    definir(original);
  }, [chave, base]);

  function alterar(novo: T) {
    definir(novo);
    try {
      if (JSON.stringify(novo) === base) sessionStorage.removeItem(chave);
      else sessionStorage.setItem(chave, JSON.stringify({ base, valor: novo }));
    } catch { /* O envio ao servidor continua disponível. */ }
  }
  return [valor, alterar] as const;
}

export function limparEtapa(id: string, etapa: string) {
  try {
    const prefixo = `mdr:rascunho:${id}:${etapa}:`;
    for (const chave of Object.keys(sessionStorage)) {
      if (chave.startsWith(prefixo)) sessionStorage.removeItem(chave);
    }
  } catch { /* O servidor já confirmou o salvamento. */ }
}
