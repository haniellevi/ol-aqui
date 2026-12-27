"use client";

import { useActionState } from "react";
import { Clock } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { desfazerFeitas, marcarFeito } from "./actions";
import { resolverFalha } from "./acoes-falhas";

export function BotaoFeito({ tipo, alvo }: { tipo: string; alvo: string }) {
  const [estado, acao, pendente] = useActionState(marcarFeito, null);
  return (
    <form action={acao}>
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="alvo" value={alvo} />
      <Botao type="submit" variante="texto" tamanho="toque" className="max-w-full px-1 text-sm" carregando={pendente} icone={<Clock className="size-4" aria-hidden />}>
        Adiar até amanhã
      </Botao>
      {estado?.erro && <p role="alert" className="mt-1 text-legenda text-perigo">{estado.erro}</p>}
    </form>
  );
}

export function BotaoDesfazer({ dia }: { dia: string }) {
  const [estado, acao, pendente] = useActionState(desfazerFeitas, null);
  return (
    <form action={acao} className="inline-flex flex-wrap items-center gap-2">
      <input type="hidden" name="dia" value={dia} />
      <Botao type="submit" variante="texto" tamanho="toque" className="max-w-full px-1 text-sm" carregando={pendente}>
        Mostrar de novo
      </Botao>
      {estado?.erro && <span role="alert" className="ml-2 text-legenda text-perigo">{estado.erro}</span>}
    </form>
  );
}

export function BotaoResolverFalha({ tipo, dia, situacao = false }: { tipo: string; dia: string; situacao?: boolean }) {
  const [estado, acao, pendente] = useActionState(resolverFalha, null);
  return (
    <form action={acao} className="flex flex-col items-start gap-1">
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="dia" value={dia} />
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full text-sm" carregando={pendente}>
        Marcar como resolvida
      </Botao>
      {situacao && <p className="text-legenda text-texto-suave">Ela volta sozinha enquanto o problema existir.</p>}
      {estado?.erro && <p role="alert" className="text-legenda text-perigo">{estado.erro}</p>}
      {estado?.ok && <p role="status" className="text-legenda text-texto-suave">{estado.ok}</p>}
    </form>
  );
}
