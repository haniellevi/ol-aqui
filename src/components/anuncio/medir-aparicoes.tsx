"use client";

import { podeMedir } from "@/lib/metricas/cliente";
import { useEffect, useRef } from "react";
import { registrarAparicoes } from "@/lib/metricas/acoes";
import { lotesDeAparicoes, type PaginaAparicao } from "@/lib/metricas/aparicoes";

// Conta as aparições da lista uma vez por visita à página, só com a aba visível.
// Não renderiza nada, não atrasa a tela e ignora erros.
// `desde`: quantos cards já vieram antes desta lista na mesma tela, para a posição continuar a contagem.
export function MedirAparicoes({ pagina, ids, desde = 0 }: { pagina: PaginaAparicao; ids: string[]; desde?: number }) {
  const enviado = useRef<string | null>(null);
  const chave = ids.join(",");
  useEffect(() => {
    if (!chave || enviado.current === chave) return;
    const lista = chave.split(",");
    const enviar = () => {
      if (!podeMedir() || enviado.current === chave) return;
      enviado.current = chave;
      // Lista com mais de 60 cards (ex.: loja com 120) vai em partes, cada uma com sua posição inicial.
      for (const lote of lotesDeAparicoes(lista, desde)) void registrarAparicoes(pagina, lote.ids, lote.inicio).catch(() => undefined);
    };
    if (document.visibilityState === "visible") {
      enviar();
      return;
    }
    const aoMudar = () => {
      if (document.visibilityState !== "visible") return;
      document.removeEventListener("visibilitychange", aoMudar);
      enviar();
    };
    document.addEventListener("visibilitychange", aoMudar);
    return () => document.removeEventListener("visibilitychange", aoMudar);
  }, [pagina, chave, desde]);
  return null;
}
