"use client";

import dynamic from "next/dynamic";

// O cabeçalho público também aparece para visitantes. Só quem tem sessão
// precisa baixar os controles de notificações e conversas.
const SinoAvisos = dynamic(() => import("./sino-avisos").then((m) => m.SinoAvisos));
const IconeConversas = dynamic(() => import("@/components/conversas/icone-conversas").then((m) => m.IconeConversas));

export function AvisosConta({ comConversas }: { comConversas: boolean }) {
  return (
    <>
      {comConversas && <IconeConversas />}
      <SinoAvisos />
    </>
  );
}
