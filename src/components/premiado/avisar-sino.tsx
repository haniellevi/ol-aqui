"use client";

import { useEffect } from "react";

/** Nas telas de sucesso de quem pode ter ganhado número: o sino confere na hora, sem esperar um minuto. */
export function AvisarSino() {
  useEffect(() => { window.dispatchEvent(new Event("olaki:avisos")); }, []);
  return null;
}
