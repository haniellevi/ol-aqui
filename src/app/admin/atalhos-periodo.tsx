"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { classesChip } from "@/components/ui/chip";

// Use o mesmo GET direto do formulário de datas, inclusive sem JavaScript.
export function AtalhosPeriodo({ opcoes, ativo }: { opcoes: number[]; ativo?: number }) {
  const [pendente, mudar] = useState<number>();
  useEffect(() => {
    if (!pendente) return;
    const limpar = () => mudar(undefined);
    window.addEventListener("pageshow", limpar);
    const prazo = window.setTimeout(limpar, 10000);
    return () => {
      window.removeEventListener("pageshow", limpar);
      window.clearTimeout(prazo);
    };
  }, [pendente]);

  return opcoes.map(dias => {
    const atual = ativo === dias;
    const esperando = pendente === dias;
    return <a key={dias} href={`/admin?dias=${dias}`}
      aria-current={atual ? "true" : undefined}
      className={classesChip(atual, "justify-center max-md:px-1 max-[22rem]:px-0", "toque")}
      onClick={e => {
        if (!e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) mudar(dias);
      }}>
      {atual && <Check aria-hidden className="size-4 shrink-0" />}
      <span className="relative inline-flex min-w-0 items-center justify-center [overflow-wrap:anywhere]">
        <span className={esperando ? "opacity-0" : undefined}>{dias} dias</span>
        {esperando && <Loader2 aria-hidden className="absolute size-4 animate-spin motion-reduce:animate-none" />}
        <span role="status" className="sr-only">{esperando ? "Atualizando resultados" : ""}</span>
      </span>
    </a>;
  });
}
