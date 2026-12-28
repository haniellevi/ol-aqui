"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

// Oferta da busca que entende. A busca comum já está na tela; quando a IA responde, aparece o link para
// usar os filtros (categoria, estado, preço). Sem resposta, nada muda: a pessoa continua com a busca comum.
export function IaDaBusca({ termo, cidade, ordem, visualizacao }: { termo: string; cidade?: string; ordem?: string; visualizacao?: string }) {
  const [destino, setDestino] = useState<string | null>(null);

  useEffect(() => {
    const parar = new AbortController();
    const sp = new URLSearchParams({ q: termo });
    if (cidade) sp.set("cidade", cidade);
    if (ordem) sp.set("ordem", ordem);
    if (visualizacao) sp.set("visualizacao", visualizacao);
    fetch(`/api/busca/entender?${sp.toString()}`, { signal: parar.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((dados: { destino?: string | null } | null) => {
        if (!parar.signal.aborted) setDestino(dados?.destino ?? null);
      })
      .catch(() => {
        // sem a IA a busca comum segue na tela
      });
    return () => parar.abort();
  }, [termo, cidade, ordem, visualizacao]);

  if (!destino) return null;
  return (
    <p className="flex flex-wrap items-center justify-between gap-x-2 text-sm text-texto-suave">
      Quer filtrar por categoria ou preço?
      <Link
        href={destino}
        className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-laranja-escuro"
      >
        Usar esses filtros
      </Link>
    </p>
  );
}
