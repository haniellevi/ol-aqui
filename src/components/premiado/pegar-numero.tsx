"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Ticket } from "lucide-react";
import { pegarNumero } from "@/app/(conta)/minha-conta/numeros/actions";
import { Botao } from "@/components/ui/botao";
import type { SituacaoHoje } from "@/lib/premiado/regras";

const COR = { certo: "text-verde-escuro", normal: "text-texto", erro: "text-perigo" };

/** Botão do número do dia, ou por que hoje não dá. `volta`: "na sexta". `temOutro`: já pegou algum nesta lista. */
export function PegarNumero({ situacao, volta, temOutro }: { situacao: SituacaoHoje; volta: string | null; temOutro: boolean }) {
  const [recado, setRecado] = useState<{ texto: string; tom: keyof typeof COR } | null>(null);
  const [pegando, iniciar] = useTransition();
  const linha = useRef<HTMLParagraphElement>(null);
  // O botão some quando a tela atualiza e leva o foco do teclado junto: ele passa para o recado.
  useEffect(() => {
    if (recado && situacao !== "pode" && document.activeElement === document.body) linha.current?.focus();
  }, [recado, situacao]);

  function pegar() {
    setRecado(null);
    iniciar(async () => {
      try {
        const r = await pegarNumero();
        if (!r.ok) return setRecado({ texto: r.aviso, tom: r.erro ? "erro" : "normal" });
        const pegos = r.numero.split(",").length;
        setRecado({ texto: pegos > 1 ? `Seus números são ${r.numero}.` : `Seu número é ${r.numero}.`, tom: "certo" });
        window.dispatchEvent(new CustomEvent("olaki:avisos", { detail: { pegos } }));
      } catch {
        setRecado({ texto: "Não conseguimos pegar seu número agora. Tente de novo.", tom: "erro" });
      }
    });
  }

  const volte = volta && `Volte ${volta} para pegar ${temOutro || situacao === "ja_pegou" ? "outro" : "seu número"}.`;
  const explicacao = situacao === "fora_do_dia" ? volte
    : situacao === "ja_pegou" ? [!recado && "Você já pegou o número de hoje.", volte].filter(Boolean).join(" ")
      : situacao === "limite" && !recado ? "Você chegou ao máximo de números desta lista. A próxima começa do zero depois que ela fechar."
        : situacao === "sem_whatsapp" && !recado ? "Confirme seu WhatsApp para pegar número."
          : null;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {situacao === "pode" && (
        <Botao tamanho="acao" larguraTotal icone={<Ticket />} carregando={pegando} textoCarregando="Pegando..." onClick={pegar}>Pegar meu número</Botao>
      )}
      <p ref={linha} tabIndex={-1} role="status" className={recado ? `rounded-campo text-base font-semibold tabular-nums focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro ${COR[recado.tom]}` : "sr-only"}>{recado?.texto}</p>
      {explicacao && <p className="text-base">{explicacao}</p>}
    </div>
  );
}
