"use client";

import { useFormStatus } from "react-dom";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { Textarea } from "@/components/ui/textarea";

export function FormTirarBanner({ id, loja, action }: { id: string; loja: string; action: (form: FormData) => Promise<void> }) {
  const confirmar = useConfirmar();
  return (
    <details className="mt-2">
      <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-perigo">Retirar foto</summary>
      <form action={action} className="space-y-2" onSubmit={confirmarAntes(confirmar, {
        titulo: `Retirar a foto de ${loja}?`,
        texto: "O banner volta ao modelo padrão. A loja não poderá usar essa foto de novo.",
        acao: "Retirar foto",
        perigo: true,
      })}>
        <input type="hidden" name="id" value={id} />
        <label className="block text-sm">Motivo que o dono da loja verá
          <Textarea name="motivo" maxLength={300} rows={2} className="mt-1 min-h-toque" />
        </label>
        <BotaoTirarBanner />
      </form>
    </details>
  );
}

function BotaoTirarBanner() {
  const { pending } = useFormStatus();
  return (
    <Botao type="submit" variante="perigo" tamanho="toque" className="max-w-full px-2" carregando={pending} textoCarregando="Retirando...">
      Retirar foto do banner
    </Botao>
  );
}
