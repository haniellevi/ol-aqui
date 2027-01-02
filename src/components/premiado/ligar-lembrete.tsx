"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown } from "lucide-react";
import { desligarLembrete, lembreteLigado, ligarLembrete } from "@/app/(conta)/minha-conta/numeros/actions";
import { resumoRecolhido } from "@/components/premiado/ultimo-sorteio";
import { Botao } from "@/components/ui/botao";

type Estado = "conferindo" | "desligado" | "ligado" | "bloqueado" | "iphone" | "sem-suporte";

const PRAZO_MS = 15_000;
const PRAZO_DESFAZER_MS = 2_000;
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
 * Mac com toque. Dentro de outro aplicativo não dá para pôr: uns deixam o "Safari" de fora do nome, outros não.
 */
const DENTRO_DE_APLICATIVO = /GSA\/|Instagram|FBAN|FBAV|LinkedInApp|\bLine\/|Snapchat|BytedanceWebview|musical_ly|Pinterest/;
function podeIrParaATelaDeInicio(): boolean {
  const ua = navigator.userAgent;
  const instalado = (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia("(display-mode: standalone)").matches;
  const aparelho = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  if (instalado || !aparelho || !/Safari\//.test(ua) || DENTRO_DE_APLICATIVO.test(ua)) return false;
  const versao = ua.match(/(?:iPhone OS|CPU OS|Version\/) ?(\d+)[._](\d+)/);
  return versao !== null && Number(versao[1]) * 100 + Number(versao[2]) >= 1604;
}

/** Um relógio para várias esperas: passou de `ms`, a espera da vez desiste. */
function comPrazo(ms: number) {
  let relogio: ReturnType<typeof setTimeout> | undefined;
  const acabou = new Promise<never>((_, desistir) => { relogio = setTimeout(() => desistir(new Error("demorou")), ms); });
  return { dentro: <T,>(espera: Promise<T>) => Promise.race([espera, acabou]), parar: () => clearTimeout(relogio) };
}

/** Desfaz a inscrição no navegador, sem prender a tela se ele não responder. */
async function desfazer(inscricao: PushSubscription) {
  const prazo = comPrazo(PRAZO_DESFAZER_MS);
  await prazo.dentro(inscricao.unsubscribe()).catch(() => false);
  prazo.parar();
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
  // Cada toque é uma tentativa. Resposta atrasada só vale se ninguém tocou de novo.
  const tentativa = useRef(0);

  useEffect(() => {
    let ativo = true;
    conferir(chave).catch((): Estado => "desligado").then((e) => { if (ativo) setEstado(e); });
    return () => { ativo = false; };
  }, [chave]);
  // Bloqueado: a pessoa vai às configurações do navegador e volta. A tela confere de novo na volta.
  useEffect(() => {
    if (estado !== "bloqueado") return;
    let ativo = true;
    const aoVoltar = () => {
      if (document.visibilityState !== "visible") return;
      conferir(chave).catch((): Estado => "desligado").then((e) => {
        if (!ativo || e === "bloqueado") return;
        setRecado(null);
        setEstado(e);
      });
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { ativo = false; document.removeEventListener("visibilitychange", aoVoltar); };
  }, [estado, chave]);
  // O botão trava enquanto trabalha, ou some, e leva o foco do teclado junto: ele passa para o recado.
  useEffect(() => {
    if (recado && document.activeElement === document.body) linha.current?.focus();
  }, [recado]);

  async function ligar() {
    // Nada de espera antes desta linha: no iPhone, a pergunta só abre no próprio toque.
    const pergunta = Notification.requestPermission();
    const vez = ++tentativa.current;
    setRecado(null);
    let prazo: ReturnType<typeof comPrazo> | undefined;
    try {
      const resposta = await pergunta;
      if (resposta === "denied") {
        setEstado("bloqueado");
        setRecado({ texto: BLOQUEADO });
        return;
      }
      if (resposta !== "granted") return; // fechou a pergunta sem responder
      setOcupado(true);
      // Sem internet, o navegador ou o servidor podem nunca responder. O prazo é um só, do começo ao fim.
      prazo = comPrazo(PRAZO_MS);
      await prazo.dentro(navigator.serviceWorker.register("/sw.js"));
      const { pushManager } = await prazo.dentro(navigator.serviceWorker.ready);
      let inscricao = await prazo.dentro(pushManager.getSubscription());
      if (inscricao && !mesmaChave(inscricao, chave)) {
        await prazo.dentro(inscricao.unsubscribe());
        inscricao = null;
      }
      inscricao ??= await prazo.dentro(pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDaChave(chave) }));
      const { endpoint } = inscricao;
      const pedido = ligarLembrete(endpoint).catch(() => false);
      let desistiu = false;
      if (!await prazo.dentro(pedido).catch(() => { desistiu = true; return false; })) {
        // O servidor pode guardar depois do prazo: a tela já disse que não ligou, então o aparelho sai de lá também.
        if (desistiu) void pedido.then((guardou) => guardou && vez === tentativa.current && desligarLembrete(endpoint)).catch(() => false);
        await desfazer(inscricao);
        throw new Error("não guardou");
      }
      setEstado("ligado");
      setRecado({ texto: LIGADO });
    } catch {
      setRecado({ texto: "Não conseguimos ligar o lembrete. Tente de novo.", erro: true });
    } finally {
      prazo?.parar();
      setOcupado(false);
    }
  }

  async function desligar() {
    const vez = ++tentativa.current;
    setRecado(null);
    setOcupado(true);
    const prazo = comPrazo(PRAZO_MS);
    const desligou = () => {
      setEstado("desligado");
      setRecado({ texto: "Lembrete desligado neste aparelho." });
    };
    try {
      const inscricao = await prazo.dentro(inscricaoAtual());
      if (inscricao) {
        const pedido = desligarLembrete(inscricao.endpoint);
        const tirou = await prazo.dentro(pedido).catch((erro) => {
          // Passou do prazo: a tela continua em "ligado", porque ainda pode chegar aviso. Se o servidor tirar depois, ela diz.
          void pedido.then(async (tarde) => {
            if (!tarde || vez !== tentativa.current) return;
            await desfazer(inscricao);
            if (vez === tentativa.current) desligou();
          }).catch(() => undefined);
          throw erro;
        });
        if (!tirou) throw new Error("não tirou");
        // Fora do servidor, nada mais chega: se o navegador não desfizer, não faz diferença.
        await desfazer(inscricao);
      }
      desligou();
    } catch {
      setRecado({ texto: "Não conseguimos desligar o lembrete. Tente de novo.", erro: true });
    } finally {
      prazo.parar();
      setOcupado(false);
    }
  }

  // Enquanto confere, o convite já ocupa o lugar dele, invisível: nada pula depois, nem com a letra ampliada.
  const conferindo = estado === "conferindo";
  const escondido = conferindo ? "invisible" : "";
  const texto = !recado && TEXTO[conferindo ? "desligado" : estado];
  return (
    <div data-lembrete className="flex min-h-toque min-w-0 flex-wrap items-center gap-x-2">
      <p
        ref={linha}
        tabIndex={-1}
        role="status"
        className={recado ? `min-w-0 flex-1 basis-40 rounded-campo text-sm focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro ${recado.erro ? "text-perigo" : "text-texto"}` : "sr-only"}
      >{recado?.texto}</p>
      {texto && <p aria-hidden={conferindo || undefined} className={`min-w-0 flex-1 basis-40 text-sm text-texto-suave ${escondido}`}>{texto}</p>}
      {(conferindo || estado === "desligado" || estado === "ligado") && (
        <Botao
          aria-hidden={conferindo || undefined}
          tabIndex={conferindo ? -1 : undefined}
          className={escondido}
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
