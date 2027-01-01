"use client";

import { useState, useTransition } from "react";
import { Ticket } from "lucide-react";
import { pegarNumero } from "@/app/(conta)/minha-conta/numeros/actions";
import { Botao } from "@/components/ui/botao";
import type { SituacaoHoje } from "@/lib/premiado/regras";

/** Botão do número do dia, ou por que hoje não dá. `volta`: "na sexta". `temOutro`: já pegou algum nesta lista. */
export function PegarNumero({ situacao, volta, temOutro }: { situacao: SituacaoHoje; volta: string | null; temOutro: boolean }) {
  const [recado, setRecado] = useState<{ texto: string; erro: boolean } | null>(null);
  const [pegando, iniciar] = useTransition();

  function pegar() {
    setRecado(null);
    iniciar(async () => {
      try {
        const r = await pegarNumero();
        if (!r.ok) return setRecado({ texto: r.aviso, erro: true });
        setRecado({ texto: r.numero.includes(",") ? `Seus números são ${r.numero}.` : `Seu número é ${r.numero}.`, erro: false });
        window.dispatchEvent(new Event("olaki:avisos"));
      } catch {
        setRecado({ texto: "Não conseguimos pegar seu número agora. Tente de novo.", erro: true });
      }
    });
  }

  const volte = volta && `Volte ${volta} para pegar ${temOutro || situacao === "ja_pegou" ? "outro" : "seu número"}.`;
  const explicacao = situacao === "fora_do_dia" ? volte
    : situacao === "ja_pegou" ? [!recado && "Você já pegou o número de hoje.", volte].filter(Boolean).join(" ")
      : situacao === "limite" && !recado ? "Você chegou ao máximo de números desta lista. A próxima começa do zero depois que ela fechar."
        : null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {situacao === "pode" && (
        <Botao tamanho="acao" larguraTotal icone={<Ticket />} carregando={pegando} textoCarregando="Pegando..." onClick={pegar}>Pegar meu número</Botao>
      )}
      <p role="status" className={recado ? `text-base font-semibold tabular-nums ${recado.erro ? "text-perigo" : "text-verde-escuro"}` : "sr-only"}>{recado?.texto}</p>
      {explicacao && <p className="text-base">{explicacao}</p>}
    </div>
  );
}
