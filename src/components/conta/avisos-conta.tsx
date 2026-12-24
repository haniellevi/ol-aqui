"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";

// O cabeçalho público também aparece para visitantes. Só quem tem sessão
// precisa baixar os controles de notificações e conversas.
const SinoAvisos = dynamic(() => import("./sino-avisos").then((m) => m.SinoAvisos));
const IconeConversas = dynamic(() => import("@/components/conversas/icone-conversas").then((m) => m.IconeConversas));

// A página pode chegar como visitante antes que o navegador recupere a sessão.
export function SessaoCabecalho({ usuario, visitante, children }: {
  usuario: string | null;
  visitante: ReactNode;
  children: ReactNode;
}) {
  const { isLoaded, userId } = useAuth();
  const router = useRouter();
  const atual = isLoaded ? userId : usuario;
  useEffect(() => {
    if (atual !== usuario) router.refresh();
  }, [atual, usuario, router]);
  return atual ? children : visitante;
}

/** Uma conta diferente não deve herdar a lista, a conversa aberta ou o texto em edição. */
export function SessaoMensagens({ usuario, children }: { usuario: string; children: ReactNode }) {
  const { isLoaded, userId } = useAuth();
  const router = useRouter();
  const mudou = isLoaded && userId !== usuario;
  useEffect(() => {
    if (!mudou) return;
    const atualizar = () => router.refresh();
    atualizar();
    window.addEventListener("online", atualizar);
    return () => window.removeEventListener("online", atualizar);
  }, [mudou, router]);
  return mudou ? null : <Fragment key={usuario}>{children}</Fragment>;
}

export function AvisosConta({ comConversas }: { comConversas: boolean }) {
  const { sessionId } = useAuth();
  if (!sessionId) return null;
  // Trocar a sessão fecha a prévia e descarta contagens e consultas da conta anterior.
  return (
    <Fragment key={sessionId}>
      {comConversas && <IconeConversas />}
      <SinoAvisos />
    </Fragment>
  );
}
