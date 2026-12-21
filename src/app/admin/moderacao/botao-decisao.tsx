"use client";

import { Loader2 } from "lucide-react";
import { createContext, useContext, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

type Decidir = (decisao: string, form: FormData) => Promise<void>;
const Fila = createContext<{ action: Decidir; salvando: string | null } | null>(null);

// Sem JS, o botão envia a ação vinculada e o servidor redireciona. Com JS, só navegamos
// após a resposta da gravação, sem esperar a transição da página no roteador.
export function FormularioDecisao({ action, salvarAction, className, children }: {
  action: Decidir; salvarAction: (decisao: string, form: FormData) => Promise<string>; className: string; children: ReactNode;
}) {
  const trava = useRef(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [incerto, setIncerto] = useState(false);

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const decisao = (evento.nativeEvent as SubmitEvent).submitter?.dataset.decisao;
    if (!decisao || trava.current) return;
    trava.current = true;
    setSalvando(decisao);
    try {
      const destino = await salvarAction(decisao, new FormData(evento.currentTarget));
      window.location.replace(destino);
    } catch {
      // A alteração pode ter sido gravada. Não libere outra decisão sobre a versão antiga.
      setIncerto(true);
    }
  }

  return (
    <form action={action.bind(null, "")} onSubmit={salvar} className={className}>
      <Fila.Provider value={{ action, salvando: incerto ? "" : salvando }}>{children}</Fila.Provider>
      {incerto && <p role="alert" className="col-span-full text-sm text-perigo">
        Não foi possível confirmar a decisão. <a href="/admin/moderacao" className="inline-flex min-h-toque items-center font-semibold underline">Atualizar a fila</a>
      </p>}
    </form>
  );
}

export function BotaoFila({ decisao, ...props }: { decisao: string; className: string; children: ReactNode; formNoValidate?: boolean }) {
  const fila = useContext(Fila)!;
  return <BotaoDecisao {...props} decisao={decisao} salvando={fila.salvando} action={fila.action.bind(null, decisao)} />;
}

// A decisão vai vinculada à ação, sem depender do name/value do botão no FormData.
export function BotaoDecisao({ action, className, children, formNoValidate, decisao, salvando = null }: {
  action: (form: FormData) => Promise<void>; className: string; children: React.ReactNode; formNoValidate?: boolean;
  decisao?: string; salvando?: string | null;
}) {
  const { pending, action: acaoPendente } = useFormStatus();
  const este = (pending && acaoPendente === action) || salvando === decisao;
  return (
    <button
      type="submit"
      data-decisao={decisao}
      formAction={action}
      formNoValidate={formNoValidate}
      disabled={pending || salvando !== null}
      aria-busy={este || undefined}
      className={`${className} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      {este && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
      {este ? "Salvando..." : children}
    </button>
  );
}
