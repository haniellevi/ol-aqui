import { useEffect, useRef } from "react";
import type { EstadoLoja } from "@/app/(conta)/quero-vender/actions";

// O primeiro erro pode estar numa seção opcional que a pessoa já fechou.
export function useFocoErroLoja<T extends HTMLElement>(estado: EstadoLoja) {
  const formulario = useRef<T>(null);
  useEffect(() => {
    if (!estado?.erro) return;
    const campo = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
      ?? formulario.current?.querySelector<HTMLElement>('[role="alert"]');
    const secao = campo?.closest("details");
    if (secao) secao.open = true;
    campo?.focus();
  }, [estado]);
  return formulario;
}
