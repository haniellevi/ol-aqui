"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown } from "lucide-react";
import { desligarLembrete, lembreteLigado, ligarLembrete } from "@/app/(conta)/minha-conta/numeros/actions";
import { resumoRecolhido } from "@/components/premiado/ultimo-sorteio";
import { Botao } from "@/components/ui/botao";

type Estado = "conferindo" | "desligado" | "ligado" | "bloqueado" | "iphone" | "sem-suporte";

const LIGADO = "Lembrete ligado neste aparelho.";
const BLOQUEADO = "Os avisos deste site estão bloqueados neste aparelho. Libere nas configurações do navegador e volte aqui.";
const TEXTO: Partial<Record<Estado, string>> = { desligado: "Receba um lembrete nos dias de pegar número.", ligado: LIGADO, bloqueado: BLOQUEADO };

function bytesDaChave(chave: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(chave.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
}

/** Inscrição feita com outra chave não recebe nada: conta como desligada. */
function mesmaChave(inscricao: PushSubscription, chave: string): boolean {
  const usada = inscricao.options?.applicationServerKey;
  if (!usada) return false;
  const [a, b] = [new Uint8Array(usada), bytesDaChave(chave)];
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/**
 * iPhone e iPad só recebem notificação de site posto na Tela de Início, a partir do iOS 16.4. O iPad se apresenta como
 * Mac com toque. Dentro de outro aplicativo (Instagram, Facebook) falta o "Safari" no nome, e lá não dá para pôr.
 */
function podeIrParaATelaDeInicio(): boolean {
  const ua = navigator.userAgent;
  const instalado = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  const aparelho = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (instalado || !aparelho || !/Safari\//.test(ua)) return false;
  const versao = ua.match(/(?:iPhone OS|CPU OS|Version\/) ?(\d+)[._](\d+)/);
  return versao !== null && Number(versao[1]) * 100 + Number(versao[2]) >= 1604;
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const registro = await navigator.serviceWorker.getRegistration("/");
  return (await registro?.pushManager.getSubscription()) ?? null;
}

async function conferir(chave: string): Promise<Estado> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return podeIrParaATelaDeInicio() ? "iphone" : "sem-suporte";
  }
  if (Notification.permission === "denied") return "bloqueado";
  if (Notification.permission !== "granted") return "desligado";
  const inscricao = await inscricaoAtual();
  return inscricao && mesmaChave(inscricao, chave) && await lembreteLigado(inscricao.endpoint) ? "ligado" : "desligado";
}

/** Liga e desliga, neste aparelho, a notificação dos dias de pegar número. `chave`: a pública do servidor. */
export function LigarLembrete({ chave }: { chave: string }) {
  const [estado, setEstado] = useState<Estado>("conferindo");
  const [recado, setRecado] = useState<{ texto: string; erro?: true } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const linha = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let ativo = true;
    conferir(chave).catch((): Estado => "desligado").then((e) => { if (ativo) setEstado(e); });
    return () => { ativo = false; };
  }, [chave]);
  // O botão trava enquanto trabalha, ou some, e leva o foco do teclado junto: ele passa para o recado.
  useEffect(() => {
    if (recado && document.activeElement === document.body) linha.current?.focus();
  }, [recado]);

  async function ligar() {
    // Nada de espera antes desta linha: no iPhone, a pergunta só abre no próprio toque.
    const pergunta = Notification.requestPermission();
    setRecado(null);
    try {
      const resposta = await pergunta;
      if (resposta === "denied") {
        setEstado("bloqueado");
        setRecado({ texto: BLOQUEADO });
        return;
      }
      if (resposta !== "granted") return; // fechou a pergunta sem responder
      setOcupado(true);
      await navigator.serviceWorker.register("/sw.js");
      const { pushManager } = await navigator.serviceWorker.ready;
      let inscricao = await pushManager.getSubscription();
      if (inscricao && !mesmaChave(inscricao, chave)) {
        await inscricao.unsubscribe();
        inscricao = null;
      }
      inscricao ??= await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDaChave(chave) });
      if (!await ligarLembrete(inscricao.endpoint).catch(() => false)) {
        await inscricao.unsubscribe();
        throw new Error("não guardou");
      }
      setEstado("ligado");
      setRecado({ texto: LIGADO });
    } catch {
      setRecado({ texto: "Não conseguimos ligar o lembrete. Tente de novo.", erro: true });
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    setRecado(null);
    setOcupado(true);
    try {
      const inscricao = await inscricaoAtual();
      if (inscricao) {
        if (!await desligarLembrete(inscricao.endpoint)) throw new Error("não tirou");
        // Fora do servidor, nada mais chega: se o navegador não desfizer, não faz diferença.
        await inscricao.unsubscribe().catch(() => false);
      }
      setEstado("desligado");
      setRecado({ texto: "Lembrete desligado neste aparelho." });
    } catch {
      setRecado({ texto: "Não conseguimos desligar o lembrete. Tente de novo.", erro: true });
    } finally {
      setOcupado(false);
    }
  }

  const texto = !recado && TEXTO[estado];
  // A altura fica guardada desde o começo, para nada pular quando a conferência termina.
  return (
    <div data-lembrete className="flex min-h-toque min-w-0 flex-wrap items-center gap-x-2">
      <p
        ref={linha}
        tabIndex={-1}
        role="status"
        className={recado ? `min-w-0 flex-1 basis-40 rounded-campo text-sm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro ${recado.erro ? "text-perigo" : "text-texto"}` : "sr-only"}
      >{recado?.texto}</p>
      {texto && <p className="min-w-0 flex-1 basis-40 text-sm text-texto-suave">{texto}</p>}
      {(estado === "desligado" || estado === "ligado") && (
        <Botao
          variante={estado === "ligado" ? "texto" : "secundario"}
          tamanho="toque"
          icone={estado === "ligado" ? undefined : <Bell />}
          carregando={ocupado}
          textoCarregando={estado === "ligado" ? "Desligando..." : "Ligando..."}
          onClick={() => void (estado === "ligado" ? desligar() : ligar())}
        >{estado === "ligado" ? "Desligar" : "Ligar lembrete"}</Botao>
      )}
      {estado === "iphone" && (
        <details className="group min-w-0">
          <summary className={resumoRecolhido}>
            <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
            <span>Como receber lembrete no iPhone</span>
          </summary>
          <ol className="flex list-decimal flex-col gap-1 pb-2 pl-5 text-sm">
            <li>Toque em Compartilhar, no navegador.</li>
            <li>Escolha Adicionar à Tela de Início.</li>
            <li>Abra o site pelo ícone novo na tela do aparelho.</li>
            <li>Entre na sua conta e volte a Meus números para ligar o lembrete.</li>
          </ol>
        </details>
      )}
    </div>
  );
}
