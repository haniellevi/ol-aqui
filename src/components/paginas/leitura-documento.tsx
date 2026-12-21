"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookOpen, ChevronsUp } from "lucide-react";
import { Botao } from "@/components/ui/botao";

export function LeituraDocumento({ nome, porSecao, historico, children }: {
  nome: string; porSecao: boolean; historico: ReactNode; children: ReactNode;
}) {
  const artigo = useRef<HTMLElement>(null);
  const [abertas, setAbertas] = useState(false);

  useEffect(() => {
    const raiz = artigo.current;
    if (!raiz) return;
    // Links compartilhados continuam abrindo a seção certa nas versões antigas e na atual.
    function irAoTrecho() {
      const alvo = document.getElementById(window.location.hash.slice(1));
      if (!alvo || (!raiz?.contains(alvo) && alvo.id !== "versoes-documento")) return;
      const secao = alvo.closest("details");
      if (secao) secao.open = true;
      alvo.scrollIntoView();
    }
    const atualizar = () => setAbertas(!raiz.querySelector("details:not([open])"));
    let fechadas: HTMLDetailsElement[] = [];
    const imprimir = () => {
      fechadas = Array.from(raiz.querySelectorAll<HTMLDetailsElement>("details:not([open])"));
      fechadas.forEach((s) => { s.open = true; });
    };
    function restaurar() {
      fechadas.forEach((s) => { s.open = false; });
      fechadas = [];
    }
    irAoTrecho();
    raiz.addEventListener("toggle", atualizar, true);
    window.addEventListener("hashchange", irAoTrecho);
    window.addEventListener("beforeprint", imprimir);
    window.addEventListener("afterprint", restaurar);
    return () => {
      raiz.removeEventListener("toggle", atualizar, true);
      window.removeEventListener("hashchange", irAoTrecho);
      window.removeEventListener("beforeprint", imprimir);
      window.removeEventListener("afterprint", restaurar);
    };
  }, []);

  function alternar() {
    artigo.current?.querySelectorAll<HTMLDetailsElement>("details").forEach((s) => { s.open = !abertas; });
    setAbertas(!abertas);
  }

  return <>
    {(porSecao || historico) && (
      <nav aria-label="Navegação do documento" className="grid items-start gap-2 @3xs/documento:grid-cols-2 print:hidden">
        {porSecao && <Botao variante="secundario" tamanho="toque" className="relative col-start-1 row-start-1 max-w-full px-2 @3xs/documento:mr-1"
          onClick={alternar} aria-expanded={abertas} aria-controls="texto-documento" icone={abertas ? <ChevronsUp /> : <BookOpen />}>
          {abertas ? "Recolher tudo" : "Ler tudo"}
        </Botao>}
        {historico}
      </nav>
    )}
    <article ref={artigo} aria-label={nome} id="texto-documento" className="flex flex-col gap-3 print:block">
      {children}
    </article>
  </>;
}
