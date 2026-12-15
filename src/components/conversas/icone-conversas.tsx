"use client";

import Link from "next/link";
import { useContagem } from "@/hooks/use-contagem";
import { MessageSquare } from "lucide-react";
import { LINK_CONVERSAS } from "@/lib/rotas";

/** Evento que a conversa aberta dispara depois de marcar como lida: a bolinha atualiza na hora. */
export const EVENTO_CONVERSAS = "olaki:conversas";

// Ícone "Conversas" do topo (ao lado do sino), com a bolinha de conversas não lidas.
// Mesmo comportamento do SinoAvisos: consulta a cada 60 s, ao voltar para a aba e no evento acima.
export function IconeConversas() {
  const { total, falhou } = useContagem("/api/conversas/resumo", EVENTO_CONVERSAS, LINK_CONVERSAS);
  const nome = falhou ? "Conversas. Não foi possível atualizar a contagem." : total === null || total === 0 ? "Conversas" : `Conversas: ${total} ${total === 1 ? "não lida" : "não lidas"}`;
  return <Link prefetch={false} href={LINK_CONVERSAS} aria-label={nome} title={nome} className="relative inline-flex min-h-toque min-w-toque shrink-0 items-center justify-center gap-2 rounded-card px-2.5 text-rotulo font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro">
    <MessageSquare className="size-5" aria-hidden />
    <span className="hidden sm:max-md:inline lg:inline" aria-hidden>Conversas</span>
    {!falhou && total !== null && total > 0 && <span aria-hidden className="absolute top-0 left-6 min-w-5 rounded-full bg-laranja-escuro px-1 text-center text-legenda leading-5 font-bold text-white tabular-nums">{total > 99 ? "99+" : total}</span>}
  </Link>;
}
