"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, ChevronRight, Loader2, MessageCircle, Star, Tags } from "lucide-react";
import { abrirAviso, marcarTodasLidas, salvarPreferenciaAviso } from "@/app/(conta)/minha-conta/notificacoes/actions";
import { Botao } from "@/components/ui/botao";
import { Button } from "@/components/ui/button";
import { tempoRelativo } from "@/lib/formato";
import { dataHoraCurta } from "@/components/radar/util";
import type { Notificacao, PreferenciaAviso } from "@/lib/tipos-radar";

type Resposta = Awaited<ReturnType<typeof abrirAviso>>;
function useAcaoAviso(aoNavegar?: () => void) {
  const router = useRouter();
  const trava = useRef(false);
  const [pendente, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  function executar(acao: () => Promise<Resposta>) {
    if (trava.current) return;
    trava.current = true;
    setErro(null);
    setMensagem(null);
    iniciar(async () => {
      try {
        const r = await acao();
        if (!r.ok) { setErro(r.erro); return; }
        setMensagem(r.mensagem);
        window.dispatchEvent(new Event("olaki:avisos"));
        if (r.destino) {
          aoNavegar?.();
          router.push(r.destino);
        } else router.refresh();
      } catch { setErro("Não conseguimos confirmar a alteração. Tente novamente."); }
      finally { trava.current = false; }
    });
  }
  return { executar, pendente, erro, mensagem };
}

export function MarcarAvisos({ desabilitado }: { desabilitado: boolean }) {
  const { executar, pendente, erro, mensagem } = useAcaoAviso();
  return <div className="flex min-w-0 flex-col">
    {!desabilitado && <Botao variante="texto" tamanho="toque" carregando={pendente} textoCarregando="Marcando..."
      className="max-w-28 px-1 text-sm leading-4 text-balance md:max-w-none"
      onClick={() => executar(marcarTodasLidas)}>Marcar todas como lidas</Botao>}
    {erro && <p role="alert" className="max-w-56 text-legenda font-semibold text-perigo">{erro}</p>}
    {mensagem && <p role="status" className="sr-only">{mensagem}</p>}
  </div>;
}

export function LinhaAviso({ aviso: a, compacto = false, aoNavegar }: {
  aviso: Notificacao;
  compacto?: boolean;
  aoNavegar?: () => void;
}) {
  const { executar, pendente, erro, mensagem } = useAcaoAviso(aoNavegar);
  const lido = !!a.lida_em;
  const Icone = a.tipo === "proposta_nova" ? MessageCircle : a.tipo === "proposta_escolhida" ? Star : a.tipo === "categoria_sugerida" ? Tags : Bell;
  return <>
    <Button type="button" variant="ghost" size="toque" disabled={pendente} aria-busy={pendente} onClick={() => executar(() => abrirAviso(a.id))}
      className={`@container flex w-full gap-x-2 rounded-none border-0 px-3 py-1 md:py-2 text-left font-normal focus-visible:-outline-offset-3 disabled:cursor-wait ${lido ? "" : "bg-selecao/40"}`}>
      <Icone className="size-4 text-beringela @max-3xs:hidden" aria-hidden />
      <span className="grid min-w-0 flex-1 gap-x-2 [overflow-wrap:anywhere] @max-3xs:contents @3xs:grid-cols-[minmax(0,1fr)_auto]">
        <span className={`min-w-0 text-rotulo @max-3xs:flex-1 ${compacto ? "@3xs:line-clamp-1" : ""} ${lido ? "text-texto" : "font-semibold text-beringela"}`}>{a.titulo}</span>
        <time className="text-legenda text-texto-suave @max-3xs:order-1 @max-3xs:basis-full" dateTime={a.criado_em} title={dataHoraCurta(a.criado_em)} suppressHydrationWarning>{tempoRelativo(a.criado_em)}</time>
        <span className={`min-w-0 text-legenda text-texto-suave @max-3xs:order-1 @max-3xs:basis-full @3xs:col-span-2 ${compacto || a.link ? "@3xs:line-clamp-1" : ""}`}>{a.texto}</span>
        <span className="sr-only">{lido ? "Lido." : "Não lido."} {pendente ? "Abrindo..." : a.link ? "Abrir aviso." : lido ? "" : "Marcar como lido."}</span>
      </span>
      <span className="flex w-4 shrink-0 flex-col items-center gap-2" aria-hidden>
        {pendente ? <Loader2 className="size-4 animate-spin text-texto-suave motion-reduce:animate-none" /> : <>
          {!lido && <span className="size-1.5 rounded-full bg-beringela" />}
          {a.link && <ChevronRight className="size-4 text-texto-suave" />}
        </>}
      </span>
    </Button>
    {erro && <p role="alert" className="px-4 pb-3 text-sm font-semibold text-perigo">{erro}</p>}
    {mensagem && !a.link && <p role="status" className="sr-only">{mensagem}</p>}
  </>;
}

export function PreferenciaAvisoBotao({ preferencia: p }: { preferencia: PreferenciaAviso }) {
  const { executar, pendente, erro, mensagem } = useAcaoAviso();
  return <div className="flex h-full min-w-0 flex-col gap-1">
    <Button type="button" variant="ghost" size="toque" disabled={pendente} aria-label={p.nome} aria-pressed={p.ligado} aria-busy={pendente}
      onClick={() => executar(() => salvarPreferenciaAviso(p.tipo, !p.ligado))}
      className="flex w-full min-w-0 flex-1 flex-col items-start justify-between gap-1 border-borda bg-cartao px-3 py-1 text-left font-normal hover:bg-selecao disabled:cursor-wait">
      <span className="max-w-full text-rotulo [overflow-wrap:anywhere] text-texto">{p.nome}</span>
      <span className={`inline-flex shrink-0 items-center gap-1 text-legenda ${p.ligado ? "font-semibold text-beringela" : "text-texto-suave"}`}>
        {pendente ? "Salvando..." : p.ligado ? <><Check className="size-3.5" aria-hidden />Ligado</> : "Desligado"}
      </span>
    </Button>
    {erro && <p role="alert" className="px-1 text-legenda font-semibold text-perigo">{erro}</p>}
    {mensagem && <p role="status" className="sr-only">{mensagem}</p>}
  </div>;
}
