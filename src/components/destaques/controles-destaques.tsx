"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Botao } from "@/components/ui/botao";

// O trilho mantém a rolagem nativa. Os botões também permitem avançar sem arrastar.
export function ControlesDestaques({ vistos = false }: { vistos?: boolean } = {}) {
  const id = vistos ? "trilho-vistos" : "trilho-destaques";
  const [antes, setAntes] = useState(false);
  const [depois, setDepois] = useState(false);

  useEffect(() => {
    const lista = document.getElementById(id);
    if (!lista) return;
    function medir() {
      if (!lista) return;
      setAntes(lista.scrollLeft > 1);
      setDepois(lista.scrollLeft + lista.clientWidth < lista.scrollWidth - 1);
    }
    const tamanho = new ResizeObserver(medir);
    tamanho.observe(lista);
    lista.addEventListener("scroll", medir, { passive: true });
    return () => {
      tamanho.disconnect();
      lista.removeEventListener("scroll", medir);
    };
  }, [id]);

  function andar(sentido: number) {
    const lista = document.getElementById(id);
    if (lista) lista.scrollBy({ left: sentido * lista.clientWidth * 0.8 });
  }

  if (!antes && !depois) return null;
  return (
    <div className="flex shrink-0 gap-2">
      <Botao variante="texto" tamanho="toque" className="px-0" aria-label={vistos ? "Voltar aos anúncios vistos" : "Voltar aos destaques anteriores"} aria-controls={id} disabled={!antes} onClick={() => andar(-1)}>
        <ArrowLeft aria-hidden />
      </Botao>
      <Botao variante="texto" tamanho="toque" className="px-1" aria-label={vistos ? "Mais anúncios vistos" : "Mais destaques"} aria-controls={id} disabled={!depois} onClick={() => andar(1)}>
        Mais <ArrowRight aria-hidden />
      </Botao>
    </div>
  );
}
