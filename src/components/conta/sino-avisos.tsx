"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { lerResumo, useContagem } from "@/hooks/use-contagem";
import { Popover } from "@base-ui/react/popover";
import { Bell, X } from "lucide-react";
import { LINK_AVISOS } from "@/lib/rotas";
import type { Notificacao } from "@/lib/tipos-radar";
import { AvisoNumeros } from "@/components/premiado/aviso-numeros";
import { Skeleton } from "@/components/ui/skeleton";
import { LinhaAviso } from "./botoes-aviso";

export function SinoAvisos() {
  const caminho = usePathname();
  const { total, falhou, numerosNovos } = useContagem("/api/notificacoes/resumo", "olaki:avisos", LINK_AVISOS);
  const nome = falhou ? "Notificações. Não foi possível atualizar a contagem." : total === null ? "Notificações" : `Notificações: ${total} ${total === 1 ? "não lida" : "não lidas"}`;
  return <>
    <PreviaAvisos key={caminho} nome={nome} total={falhou ? null : total} />
    <AvisoNumeros novos={numerosNovos} />
  </>;
}

function PreviaAvisos({ nome, total }: { nome: string; total: number | null }) {
  const [aberto, setAberto] = useState(false);
  const titulo = useRef<HTMLHeadingElement>(null);
  return (
    <Popover.Root open={aberto} onOpenChange={setAberto}>
      <Popover.Trigger aria-label={nome} className="relative grid size-toque shrink-0 place-items-center rounded-card text-texto hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro">
        <Bell className="size-5" aria-hidden />
        {total !== null && total > 0 && <span aria-hidden className="absolute top-0 right-0 min-w-5 rounded-full bg-laranja-escuro px-1 text-center text-legenda leading-5 font-bold text-white tabular-nums">{total > 99 ? "99+" : total}</span>}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner align="end" sideOffset={6} collisionPadding={8} className="z-50">
          <Popover.Popup initialFocus={titulo} className="flex max-h-[var(--available-height)] w-80 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-card border border-borda bg-cartao shadow-2">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-borda pl-3">
              <Popover.Title ref={titulo} tabIndex={-1} className="min-w-0 text-sm font-semibold [overflow-wrap:anywhere] text-beringela">Notificações recentes</Popover.Title>
              <Popover.Close aria-label="Fechar notificações" className="grid size-toque shrink-0 place-items-center rounded-card text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro">
                <X aria-hidden className="size-4" />
              </Popover.Close>
            </div>
            <ListaPrevia fechar={() => setAberto(false)} />
            <Link
              href={LINK_AVISOS}
              prefetch={false}
              onClick={() => setAberto(false)}
              className="flex min-h-toque shrink-0 items-center justify-center border-t border-borda px-3 text-sm font-semibold text-beringela hover:bg-fundo hover:underline focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro"
            >
              Ver todas
            </Link>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

function ListaPrevia({ fechar }: { fechar: () => void }) {
  const clerk = useClerk();
  const [avisos, setAvisos] = useState<Notificacao[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let atual: AbortController | undefined;
    async function carregar() {
      if (document.visibilityState !== "visible") return;
      atual?.abort();
      const pedido = new AbortController();
      atual = pedido;
      const prazo = window.setTimeout(() => pedido.abort(), 15000);
      try {
        const resposta = await lerResumo("/api/notificacoes/resumo?previa=1", pedido.signal, clerk);
        if (!resposta.ok) throw new Error("Avisos indisponíveis");
        const dados = await resposta.json();
        if (!Array.isArray(dados.avisos)) throw new Error("Avisos inválidos");
        if (atual === pedido) {
          setAvisos(dados.avisos);
          setFalhou(false);
        }
      } catch {
        if (atual === pedido) setFalhou(true);
      } finally {
        window.clearTimeout(prazo);
      }
    }
    void carregar();
    const intervalo = window.setInterval(carregar, 60000);
    document.addEventListener("visibilitychange", carregar);
    window.addEventListener("online", carregar);
    window.addEventListener("olaki:avisos", carregar);
    return () => {
      atual?.abort();
      atual = undefined;
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", carregar);
      window.removeEventListener("online", carregar);
      window.removeEventListener("olaki:avisos", carregar);
    };
  }, [clerk]);

  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain">
      {falhou ? (
        <p role="status" className="px-3 py-3 text-sm text-texto-suave">Não foi possível carregar as notificações.</p>
      ) : avisos === null ? (
        <div role="status" aria-label="Carregando notificações" className="flex flex-col gap-3 px-3 py-3">
          {[0, 1, 2].map((i) => <div key={i} className="flex items-center gap-3"><Skeleton className="size-8 shrink-0 rounded-full" /><div className="flex flex-1 flex-col gap-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/3" /></div></div>)}
        </div>
      ) : avisos.length === 0 ? (
        <p className="px-3 py-3 text-sm text-texto-suave">Você ainda não tem notificações.</p>
      ) : (
        <ul className="divide-y divide-borda">
          {avisos.map((aviso) => <li key={aviso.id}><LinhaAviso aviso={aviso} compacto aoNavegar={fechar} /></li>)}
        </ul>
      )}
    </div>
  );
}
