"use client";

import { Loader2 } from "lucide-react";
import { useLinkStatus } from "next/link";

export function RotuloPeriodo({ dias }: { dias: number }) {
  const { pending } = useLinkStatus();
  return <span className="relative inline-flex items-center justify-center">
    <span className={pending ? "opacity-0" : undefined}>{dias} dias</span>
    {pending && <Loader2 aria-hidden className="absolute size-4 animate-spin motion-reduce:animate-none" />}
    <span role="status" className="sr-only">{pending ? "Atualizando resultados" : ""}</span>
  </span>;
}
