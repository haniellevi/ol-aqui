import { CheckCircle2, Store } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { telefone } from "@/lib/formato";

export function FormWhatsapp({ numero, confirmado, ehLoja }: { numero: string | null; confirmado: boolean; ehLoja: boolean }) {
  return (
    <Card size="sm" role="region" aria-labelledby="titulo-whatsapp" className="min-w-0 items-start gap-2 px-3 [overflow-wrap:anywhere] md:p-4">
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-whatsapp" className="text-lg font-semibold text-beringela">WhatsApp pessoal</h2>
        {confirmado && (
          <span className="flex items-center gap-1 text-rotulo font-semibold text-verde-escuro">
            <CheckCircle2 className="size-4 shrink-0" aria-hidden />Confirmado
          </span>
        )}
      </div>
      <div className="flex w-full flex-wrap items-center justify-between gap-2">
        <p className="text-lg font-semibold tabular-nums">{numero ? telefone(numero) : "Não informado"}</p>
        <Botao href="/confirmar-celular" tamanho="toque" variante="secundario" className="max-w-full px-3">
          {confirmado ? "Trocar número" : "Confirmar número"}
        </Botao>
      </div>
      <p className="text-sm text-texto-suave">
        {confirmado ? "A troca só vale após confirmar o novo número." : "Confirme o número para negociar e fazer pedidos no Radar."}
      </p>
      {ehLoja && (
        <Botao href="/minha-conta/loja" tamanho="toque" variante="texto" icone={<Store />} className="max-w-full px-1">
          Foto e WhatsApp da loja
        </Botao>
      )}
    </Card>
  );
}
