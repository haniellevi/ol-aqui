"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Botao, type TamanhoBotao, type VarianteBotao } from "@/components/ui/botao";
import { MascoteAki } from "./mascote";
import { abrirAki, akiLigado, EVENTO_ESTADO_AKI, type PedidoAbrirAki } from "./abrir";

// Com espaço reservado na página, o atalho não cobre ações ou números da loja.
export function AtalhoLiaMovel() {
  return (
    <div data-lia-integrada className="empty:hidden md:hidden">
      <BotaoAbrirAki variante="texto" tamanho="toque" larguraTotal={false}>
        <span><span className="sr-only">Abrir conversa com a </span>Lia</span>
      </BotaoAbrirAki>
    </div>
  );
}

// O botão só aparece quando a Lia está ligada.
export function BotaoAbrirAki({
  children,
  pedido,
  variante = "secundario",
  larguraTotal = true,
  tamanho,
}: {
  children: ReactNode;
  pedido?: PedidoAbrirAki;
  variante?: VarianteBotao;
  larguraTotal?: boolean;
  tamanho?: TamanhoBotao;
}) {
  const [ligado, setLigado] = useState(false);
  useEffect(() => {
    setLigado(akiLigado());
    const ouvir = () => setLigado(akiLigado());
    window.addEventListener(EVENTO_ESTADO_AKI, ouvir);
    return () => window.removeEventListener(EVENTO_ESTADO_AKI, ouvir);
  }, []);
  if (!ligado) return null;
  return (
    <Botao aria-haspopup="dialog" variante={variante} tamanho={tamanho} larguraTotal={larguraTotal} icone={<MascoteAki tamanho={20} />} onClick={() => abrirAki(pedido)}>
      {children}
    </Botao>
  );
}
