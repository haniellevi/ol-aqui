"use client";

import { useEffect, useRef, useState } from "react";
import { Botao } from "@/components/ui/botao";
import { FormVerificacaoLoja } from "./form-verificacao-loja";
import { FormVerificacaoLojaPf } from "./form-verificacao-loja-pf";

type Props = {
  /** Falso só quando temos certeza de que o e-mail principal não foi confirmado. */
  emailOk: boolean;
  /** Loja que já tem CNPJ guardado segue por ele: não oferece o caminho da pessoa física. */
  temCnpj: boolean;
  /** O último pedido (ou a volta da confirmação do e-mail) foi como pessoa física. */
  comecarSemCnpj: boolean;
  linkEmail: string;
};

/** Os dois caminhos do selo: loja com CNPJ e loja de pessoa física. A situação pode mudar com a tela aberta. */
export function VerificarLoja({ emailOk, temCnpj, comecarSemCnpj, linkEmail }: Props) {
  const [semCnpj, setSemCnpj] = useState(comecarSemCnpj);
  const [abertura] = useState({ emailOk, temCnpj });
  const [trocou, setTrocou] = useState(false);
  const escolher = (valor: boolean) => { setTrocou(true); setSemCnpj(valor); };
  // Tela trocada pela pessoa ou pela resposta do envio: o foco vai para a tela nova.
  const focar = trocou || abertura.emailOk !== emailOk || abertura.temCnpj !== temCnpj;

  if (temCnpj || !semCnpj) return <FormVerificacaoLoja focarAoAbrir={focar} aoNaoTerCnpj={temCnpj ? undefined : () => escolher(true)} />;
  if (emailOk) return <FormVerificacaoLojaPf focarAoAbrir={focar} aoTerCnpj={() => escolher(false)} />;
  return <FaltaEmail focarAoAbrir={focar} linkEmail={linkEmail} aoTerCnpj={() => escolher(false)} />;
}

function FaltaEmail({ focarAoAbrir, linkEmail, aoTerCnpj }: { focarAoAbrir: boolean; linkEmail: string; aoTerCnpj: () => void }) {
  const aviso = useRef<HTMLParagraphElement>(null);
  const focar = useRef(focarAoAbrir);
  useEffect(() => { if (focar.current) aviso.current?.focus(); }, []);
  return (
    <div className="flex flex-col gap-4">
      <p ref={aviso} tabIndex={-1} className="text-facil outline-none">Sem CNPJ, a loja é verificada com o seu documento. Para isso, primeiro confirme o seu e-mail.</p>
      <Botao href={linkEmail} tamanho="grande" larguraTotal>Confirmar meu e-mail</Botao>
      <Botao variante="texto" tamanho="grande" className="w-fit" onClick={aoTerCnpj}>Tenho CNPJ</Botao>
    </div>
  );
}
