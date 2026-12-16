"use client";

import { Toast } from "@base-ui/react/toast";
import type { ReactNode } from "react";
import { classesBotao } from "@/components/ui/botao";
import { JanelaConfirmar } from "@/components/ui/confirmar";

// O aviso fica no layout para sobreviver à troca de página ao remover o último item.
export default function LayoutFavoritos({ children }: { children: ReactNode }) {
  return <Toast.Provider limit={2} timeout={9000}>
    {children}
    <JanelaConfirmar />
    <AvisosFavoritos />
  </Toast.Provider>;
}

function AvisosFavoritos() {
  const { toasts } = Toast.useToastManager();
  return <Toast.Portal>
    <Toast.Viewport className="fixed inset-x-4 bottom-reserva-nav z-50 mx-auto flex max-w-sm flex-col gap-2 md:bottom-4">
      {toasts.map((aviso) => (
        <Toast.Root key={aviso.id} toast={aviso} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-borda bg-cartao px-3 py-2 text-sm data-limited:hidden">
          <Toast.Title className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]" />
          <Toast.Action className={classesBotao("texto", false, "max-w-full px-1 [overflow-wrap:anywhere]", "toque")} />
        </Toast.Root>
      ))}
    </Toast.Viewport>
  </Toast.Portal>;
}
