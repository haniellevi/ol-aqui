"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Chip } from "@/components/ui/chip";

// O mesmo link também deve reabrir o painel depois que o visitante o fecha.
export function StoreInfoLink() {
  return (
    <Chip href="#informacoes-loja" tamanho="toque" className="whitespace-nowrap"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const painel = document.getElementById("informacoes-loja");
        if (painel instanceof HTMLDetailsElement) painel.open = true;
      }}>
      Informações
    </Chip>
  );
}

/** Detalhes nativos: continuam acessíveis sem JavaScript; hash abre o painel. */
export function StoreDetails({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const abrir = () => {
      if (ref.current && (window.location.hash === "#informacoes-loja" || window.location.hash === "#mapa-loja" || window.matchMedia("(min-width: 1024px)").matches)) ref.current.open = true;
    };
    abrir();
    window.addEventListener("hashchange", abrir);
    return () => window.removeEventListener("hashchange", abrir);
  }, []);
  return <details ref={ref} id="informacoes-loja" className="scroll-mt-32 rounded-card bg-cartao px-3 py-1 md:p-4">
    <summary className="min-h-toque cursor-pointer py-3 text-base font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">Informações da loja</summary>
    {children}
  </details>;
}
