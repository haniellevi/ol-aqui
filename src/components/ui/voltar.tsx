"use client";

import { ChevronLeft } from "lucide-react";

export function Voltar({ compacto = false }: { compacto?: boolean }) {
  function voltar() {
    if (window.history.length > 1) window.history.back();
    else window.location.assign("/");
  }

  return <button type="button" onClick={voltar} className={`olaki-controle ${compacto ? "min-w-toque justify-center md:-ml-2" : "-ml-2"} inline-flex min-h-controle w-fit items-center gap-1 rounded-campo px-2 text-rotulo font-semibold text-texto-suave hover:text-texto focus-visible:outline-3 focus-visible:outline-laranja-escuro`}>
    <ChevronLeft className="size-5" aria-hidden /> <span className={compacto ? "sr-only md:not-sr-only" : undefined}>Voltar</span>
  </button>;
}
