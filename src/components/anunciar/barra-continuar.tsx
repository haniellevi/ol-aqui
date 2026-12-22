import type { ReactNode } from "react";
import { Botao } from "@/components/ui/botao";

// Com texto ampliado a barra pode ocupar metade da tela. Nesse caso ela acompanha o formulário.
export function BarraContinuar({ children, aviso }: { children: ReactNode; aviso?: ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-borda bg-cartao px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:px-6 @max-3xs/anunciar:static @max-3xs/anunciar:bg-transparent @max-3xs/anunciar:px-0">
      <div className="mx-auto flex w-full max-w-[33rem] flex-col gap-1 sm:flex-row-reverse sm:items-center sm:justify-between sm:gap-3">
        {children}
        {aviso && <p className="text-legenda text-texto-suave">{aviso}</p>}
      </div>
    </div>
  );
}

export function BotaoPasso({ editar, daRevisao, salvando, disabled, enviandoFotos }: {
  editar: boolean;
  daRevisao?: boolean;
  salvando: boolean;
  disabled?: boolean;
  enviandoFotos?: boolean;
}) {
  const acao = daRevisao ? "salvar-revisao" : editar ? "salvar" : "seguir";
  return (
    <Botao type="submit" name="acao" value={acao} tamanho="acao" className="w-full sm:w-auto sm:min-w-48" carregando={salvando} textoCarregando="Salvando..." disabled={disabled}>
      {enviandoFotos ? "Enviando fotos..." : acao === "seguir" ? "Continuar" : "Salvar alterações"}
    </Botao>
  );
}

/** Reserva o fim da página quando a barra está fixa. */
export function CorpoPasso({ children }: { children: ReactNode }) {
  return <main data-passo-anuncio className="@container/anunciar mx-auto flex w-full max-w-xl min-w-0 flex-col gap-3 px-4 pt-1 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:px-6 md:gap-4 md:pt-4 @max-3xs/comprador:pb-2">{children}</main>;
}
