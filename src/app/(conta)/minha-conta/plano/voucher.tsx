"use client";

import { useActionState } from "react";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Aviso } from "@/components/conta/aviso";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { diaDoCupom } from "@/lib/cupons";
import { resgatarVoucher } from "./voucher-actions";

type Cupom = { codigo: string; valido_ate: string | null; reservado_em: string | null; duracao_dias: number };

export function Voucher({ codigos, codigoInicial, campanha }: { codigos: Cupom[]; codigoInicial?: string | null; campanha?: boolean }) {
  const [estado, acao, pendente] = useActionState(resgatarVoucher, null);
  const sugestao = codigoInicial ?? (codigos.length === 1 ? codigos[0].codigo : "");
  return (
    <Card id="cupom" role="region" aria-labelledby="titulo-cupom" className="scroll-mt-24 py-0">
      <details open={!!codigoInicial || !!estado}>
      <summary id="titulo-cupom" className="min-h-toque cursor-pointer px-4 py-3 font-semibold text-beringela">{codigos.length === 1 ? `Cupom disponível · ${codigos[0].duracao_dias} ${codigos[0].duracao_dias === 1 ? "dia grátis" : "dias grátis"}` : codigos.length ? "Cupons disponíveis" : "Usar cupom"}</summary>
      <CardHeader>
        <p className="text-sm text-texto-suave">Abrir o link não ativa o benefício.</p>
      </CardHeader>
      <CardContent className="flex flex-col gap-2 pt-2 pb-3">
        {codigos.map((v) => <p key={v.codigo} className="text-base [overflow-wrap:anywhere]">
          Seu cupom <strong>{v.codigo}</strong> dá {v.duracao_dias} {v.duracao_dias === 1 ? "dia" : "dias"} de acesso.
          {v.valido_ate && !v.reservado_em && ` Ative até ${diaDoCupom.format(new Date(Date.parse(v.valido_ate) - 1)).split("-").reverse().join("/")}.`}
        </p>)}
        <p className="text-sm text-texto-suave">{campanha ? "O prazo do cupom começa quando você o ativa e não prolonga a campanha." : "Já paga um plano? Ative depois do vencimento. Cobranças pendentes continuam abertas."}</p>
        <form action={acao} className="flex flex-col gap-3">
          <Campo id="codigo-cupom" rotulo="Código do cupom" name="codigo" key={sugestao} defaultValue={sugestao} autoComplete="off" autoCapitalize="characters" spellCheck={false} minLength={4} maxLength={32} tamanho="toque" required erro={estado?.erro} />
          <Botao type="submit" variante="secundario" tamanho="toque" className="self-start" carregando={pendente}>Ativar cupom</Botao>
          {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
        </form>
      </CardContent>
      </details>
    </Card>
  );
}
