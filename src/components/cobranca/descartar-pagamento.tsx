"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { descartarPagamento } from "@/app/(conta)/pagar/actions";
import { Botao } from "@/components/ui/botao";
import { useConfirmar } from "@/components/ui/confirmar";
import { preco } from "@/lib/formato";

export function DescartarPagamento({ id, valor, aberto }: { id: string; valor: number; aberto: boolean }) {
  const confirmar = useConfirmar();
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function descartar() {
    if (ocupado || !await confirmar({
      titulo: `Descartar pedido de ${preco(valor)}?`,
      texto: "A cobrança deixará de valer. Seu plano atual continua igual. Se você já pagou, aguarde a confirmação.",
      acao: "Descartar pedido",
      perigo: true,
    })) return;
    setOcupado(true);
    setErro("");
    try {
      const r = await descartarPagamento(id);
      if (!r.ok) setErro(r.erro.mensagem);
      else if (aberto) router.replace("/minha-conta/plano#pagamentos");
      else router.refresh();
    } catch {
      setErro("Não foi possível confirmar o descarte. Atualize o histórico.");
    } finally {
      setOcupado(false);
    }
  }

  return <div>
    <Botao variante="texto" tamanho="toque" className="px-0 text-perigo" carregando={ocupado} onClick={descartar}>Descartar pedido</Botao>
    {erro && <p role="alert" className="text-sm text-perigo">{erro}</p>}
  </div>;
}
