import { Fragment } from "react";

// Permite quebrar chaves nos separadores sem inserir caracteres no texto copiado.
export function TextoConfiguracao({ texto }: { texto: string }) {
  const partes = texto.replace(/R\$ (?=\d)/g, "R$\u00a0").split(/(?<=[\p{L}\d][._/])(?=\p{L})/u);
  return partes.map((parte, i) => (
    <Fragment key={i}>{i > 0 && <wbr />}{parte}</Fragment>
  ));
}
