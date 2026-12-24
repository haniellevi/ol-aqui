"use client";

import { useEffect } from "react";
import { useAuth } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { pendentes } from "./fila-local";

export function RetomarFotos() {
  const { userId } = useAuth();
  const caminho = usePathname();
  useEffect(() => {
    if (!userId) return;
    let ativo = true;
    let ocupado = false;
    async function retomar() {
      if (!userId || ocupado || document.hidden || navigator.onLine === false) return;
      ocupado = true;
      try {
        if (!(await pendentes(userId)).length || !ativo) return;
        const { retomarFila } = await import("./processar-fotos");
        await retomarFila(userId, () => ativo);
      } catch { /* A cópia permanece no aparelho para a próxima abertura. */ }
      finally { ocupado = false; }
    }
    void retomar();
    window.addEventListener("online", retomar);
    window.addEventListener("pageshow", retomar);
    document.addEventListener("visibilitychange", retomar);
    return () => {
      ativo = false;
      window.removeEventListener("online", retomar);
      window.removeEventListener("pageshow", retomar);
      document.removeEventListener("visibilitychange", retomar);
    };
  }, [userId, caminho]);
  return null;
}
