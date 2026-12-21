"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { EVENTO_RESUMO_CONVERSAS } from "@/hooks/use-contagem";

/** Compara o resumo do cabeçalho com a lista exibida, inclusive na primeira resposta. */
export function AtualizarListaConversas({ novas, vazia }: { novas: number; vazia: boolean }) {
  const router = useRouter();
  useEffect(() => {
    let ultima = Date.now();
    function conferir(evento: Event) {
      const total = (evento as CustomEvent<number>).detail;
      // Outra mensagem na mesma conversa muda a prévia sem mudar a contagem.
      if (total !== Math.min(novas, 99) || (!vazia && Date.now() - ultima >= 60000)) {
        ultima = Date.now();
        router.refresh();
      }
    }
    window.addEventListener(EVENTO_RESUMO_CONVERSAS, conferir);
    return () => window.removeEventListener(EVENTO_RESUMO_CONVERSAS, conferir);
  }, [novas, vazia, router]);
  return null;
}
