"use client";

import type { ReactNode } from "react";

// O Clerk ainda define este rótulo diretamente, fora do catálogo de traduções.
// Corrige só o nome em inglês, inclusive quando o formulário troca de etapa.
function traduzirCodigo(area: HTMLElement | null) {
  if (!area) return;
  const traduzir = () => {
    area.querySelectorAll('input[autocomplete="one-time-code"][aria-label="Enter verification code"]').forEach(
      campo => campo.setAttribute("aria-label", "Código de verificação")
    );
  };
  traduzir();
  const observador = new MutationObserver(traduzir);
  observador.observe(area, { childList: true, subtree: true, attributeFilter: ["aria-label"] });
  // O foco automático pode chegar antes da notificação de mudança no formulário.
  area.addEventListener("focus", traduzir, true);
  return () => {
    area.removeEventListener("focus", traduzir, true);
    observador.disconnect();
  };
}

export function AreaDeAcesso({ children }: { children: ReactNode }) {
  return (
    <main ref={traduzirCodigo} className="group/acesso mx-auto flex w-full max-w-md flex-col gap-2 px-3 py-3 sm:gap-3 sm:px-4 sm:py-8">
      {children}
    </main>
  );
}
