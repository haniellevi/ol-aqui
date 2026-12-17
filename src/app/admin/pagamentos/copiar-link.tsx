"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Input } from "@/components/ui/input";

// "Copiar link": copia o link da fatura (para quando o vendedor não tem WhatsApp na conta
// ou a equipe quer mandar por outro meio). O botão "Reenviar no WhatsApp" fica ao lado.
export function CopiarLink({ link }: { link: string }) {
  const [estado, mudar] = useState<"pronto" | "copiado" | "manual">("pronto");
  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      mudar("copiado");
      setTimeout(() => mudar("pronto"), 3000);
    } catch {
      mudar("manual");
    }
  }
  if (estado === "manual") return (
    <label className="w-full min-w-0 text-sm text-beringela">
      Selecione e copie o link da fatura
      <Input className="mt-1" value={link} readOnly autoFocus onFocus={e => e.currentTarget.select()} />
    </label>
  );
  const copiado = estado === "copiado";
  return (
    <Botao type="button" variante="texto" tamanho="toque" className="max-w-full px-2 text-sm" icone={copiado ? <Check /> : <Copy />} onClick={copiar} aria-live="polite">
      {copiado ? "Link copiado" : "Copiar link"}
    </Botao>
  );
}
