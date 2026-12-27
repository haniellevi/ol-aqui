"use client";

import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, Phone, Send } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Textarea } from "@/components/ui/textarea";
import { useConfirmar } from "@/components/ui/confirmar";
import { CartaoMensagem } from "@/components/conversas/cartao-mensagem";
import { juntar, reconciliar } from "@/components/conversas/juntar";
import { EVENTO_CONVERSAS } from "@/components/conversas/icone-conversas";
import { MENSAGEM_MAX, validarMensagem } from "@/components/conversas/validacao";
import { temPalavraDeCompra } from "@/components/conversas/palavras-compra";
import { enviarMensagem, marcarLida, mensagensDepois, mostrarMeuWhatsapp } from "@/app/(conta)/conversas/actions";
import type { AvisoConversa, MensagemConversa, PapelConversa } from "@/lib/tipos-conversas";

const INTERVALO_MS = 10_000;
/** Texto do aviso no lugar do envio (conversa acabou, ou loja sem plano do Radar em dia). */
const TEXTO_AVISO: Record<AvisoConversa, string> = {
  saiu: "Esta conversa acabou: a outra parte saiu.",
  plano: "Seu plano do Radar não está em dia. Você pode ler esta conversa, mas não responder agora.",
};
/** A cada quantas buscas a página inteira é recarregada (WhatsApp liberado, bloqueio, cartões retirados). */
const BUSCAS_POR_RECARGA = 6;
/** "Já comprei": a IA tem até 3 s depois do envio; recarregamos um pouco depois para a pergunta aparecer. */
const ESPERA_JA_COMPREI_MS = 4_500;

// Conversa aberta: mensagens, envio e (cliente) "Mostrar meu WhatsApp" / (loja) "Chamar no WhatsApp".
// Busca mensagens novas a cada 10 s com a aba visível e marca como lida ao abrir e ao chegar mensagem.
// Recarrega a página (dados da conversa e cartões ao vivo) quando chega mensagem nova e a cada minuto.
export function ConversaAberta({ conversaId, papel, mensagensIniciais, bloqueada, aviso, euBloqueei, whatsappLiberado, whatsappHref, nomeOutro, depoisDasMensagens }: {
  conversaId: string;
  papel: PapelConversa;
  mensagensIniciais: MensagemConversa[];
  bloqueada: boolean;
  /** 'saiu' ou 'plano': a conversa fica para ler, sem envio nem WhatsApp. */
  aviso: AvisoConversa | null;
  euBloqueei: boolean;
  whatsappLiberado: boolean;
  /** Link wa.me montado no servidor (só para a loja, depois que o cliente mostrou o número). */
  whatsappHref: string | null;
  nomeOutro: string;
  /** Logo abaixo da última mensagem, à vista depois da rolagem (a faixa do "já comprei"). */
  depoisDasMensagens?: ReactNode;
}) {
  const router = useRouter();
  const confirmar = useConfirmar();
  const [mensagens, setMensagens] = useState(mensagensIniciais);
  const [desatualizada, setDesatualizada] = useState(false);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, iniciarEnvio] = useTransition();
  const [mostrando, iniciarMostrar] = useTransition();
  const fim = useRef<HTMLDivElement>(null);
  const ultimaRef = useRef<string | null>(mensagensIniciais.at(-1)?.criado_em ?? null);
  const aberta = useRef(false);
  const recebida = mensagens.findLast((m) => m.lado !== papel && (m.tipo === "texto" || m.tipo === "proposta"))?.id;

  useEffect(() => { ultimaRef.current = mensagens.at(-1)?.criado_em ?? null; }, [mensagens]);
  // página recarregada: a lista do servidor atualiza os cartões que já estavam na tela
  useEffect(() => { setMensagens((atuais) => reconciliar(mensagensIniciais, atuais)); }, [mensagensIniciais]);

  // Só confirme uma mensagem já exibida na aba visível. Repetir o mesmo limite é seguro.
  useEffect(() => {
    if (!recebida) return;
    let ativa = true;
    let emCurso = false;
    let lida = false;
    let tentativa: number | undefined;
    async function marcar() {
      if (!recebida || !ativa || lida || emCurso || document.visibilityState !== "visible") return;
      emCurso = true;
      window.clearTimeout(tentativa);
      const r = await marcarLida(conversaId, recebida).catch(() => null);
      emCurso = false;
      if (!ativa) return;
      if (r?.ok) {
        lida = true;
        window.dispatchEvent(new Event(EVENTO_CONVERSAS));
      } else tentativa = window.setTimeout(marcar, INTERVALO_MS);
    }
    void marcar();
    document.addEventListener("visibilitychange", marcar);
    window.addEventListener("online", marcar);
    return () => {
      ativa = false;
      window.clearTimeout(tentativa);
      document.removeEventListener("visibilitychange", marcar);
      window.removeEventListener("online", marcar);
    };
  }, [conversaId, recebida]);

  const buscarNovas = useCallback(async () => {
    if (!aberta.current) return;
    const r = await mensagensDepois(conversaId, ultimaRef.current).catch(() => null);
    if (!aberta.current) return;
    setDesatualizada(!r?.ok);
    if (!r?.ok || r.dados.length === 0) return;
    setMensagens((atuais) => juntar(atuais, r.dados));
    router.refresh();
  }, [conversaId, router]);

  useEffect(() => { fim.current?.scrollIntoView({ block: "nearest" }); }, [mensagens.length]);
  useEffect(() => {
    aberta.current = true;
    let emCurso = false;
    let buscas = 0;
    const tick = async () => {
      if (document.visibilityState !== "visible" || emCurso) return;
      emCurso = true;
      try {
        await buscarNovas();
        buscas += 1;
        if (aberta.current && buscas % BUSCAS_POR_RECARGA === 0) router.refresh();
      } catch { /* tenta de novo no próximo intervalo */ } finally { emCurso = false; }
    };
    const id = window.setInterval(tick, INTERVALO_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      aberta.current = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [buscarNovas, router]);

  function enviar() {
    if (enviando) return;
    const invalida = validarMensagem(texto);
    if (invalida) { setErro(invalida.mensagem); return; }
    setErro(null);
    iniciarEnvio(async () => {
      try {
        const r = await enviarMensagem(conversaId, texto);
        if (!r.ok) { setErro(r.erro.mensagem); return; }
        if (papel === "cliente" && temPalavraDeCompra(texto)) window.setTimeout(() => { if (aberta.current) router.refresh(); }, ESPERA_JA_COMPREI_MS);
        setTexto((atual) => atual === texto ? "" : atual);
        await buscarNovas();
      } catch { setErro("Não foi possível enviar. Tente novamente."); }
    });
  }

  async function mostrarWhatsapp() {
    const ok = await confirmar({ titulo: `Mostrar seu WhatsApp para ${nomeOutro}?`, texto: "A loja vai ver seu número. Não dá para esconder depois.", acao: "Mostrar meu WhatsApp" });
    if (!ok) return;
    iniciarMostrar(async () => {
      try {
        const r = await mostrarMeuWhatsapp(conversaId);
        if (!r.ok) { setErro(r.erro.mensagem); return; }
        await buscarNovas();
        if (aberta.current) router.refresh();
      } catch { setErro("Não foi possível mostrar seu WhatsApp. Tente novamente."); }
    });
  }

  return <div className="@container flex min-w-0 flex-col gap-2">
    <ol className="flex flex-col gap-2 empty:hidden" aria-label="Mensagens" aria-live="polite">
      {mensagens.map((m) => <CartaoMensagem key={m.id} m={m} meuLado={papel} conversaId={conversaId} />)}
    </ol>
    {desatualizada && <p role="status" className="text-sm text-texto-suave">Sem atualização das mensagens. Vamos tentar de novo.</p>}
    {depoisDasMensagens}

    <div ref={fim} className="flex scroll-mb-reserva-nav flex-col gap-2 md:scroll-mb-0">
      {bloqueada ? <p className="text-base text-texto-suave">
        {euBloqueei ? "Você bloqueou esta conversa." : "Conversa bloqueada."}
      </p> : aviso ? <Alert role="note" className="text-sm text-texto-suave">
        <p>{TEXTO_AVISO[aviso]}</p>
      </Alert> : <>
        <div className="flex flex-col gap-2 @2xs:flex-row @2xs:items-end">
          <label htmlFor="mensagem-conversa" className="sr-only">Sua mensagem</label>
          <Textarea id="mensagem-conversa" value={texto} maxLength={MENSAGEM_MAX} rows={2}
            placeholder="Sua mensagem" className="field-sizing-content max-h-32 min-h-acao @2xs:flex-1"
            aria-invalid={erro ? true : undefined} aria-describedby={erro ? "erro-conversa" : undefined}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); enviar(); } }} />
          <Botao type="button" tamanho="acao" className="px-3" onClick={enviar} carregando={enviando} textoCarregando="Enviando..." icone={<Send />}>Enviar</Botao>
        </div>
        {erro && <p id="erro-conversa" role="alert" className="text-sm font-semibold text-perigo">{erro}</p>}
        {papel === "cliente" && !whatsappLiberado && <Botao type="button" variante="secundario" tamanho="toque" larguraTotal onClick={() => void mostrarWhatsapp()} carregando={mostrando} textoCarregando="Mostrando..." icone={<Phone />}>Mostrar meu WhatsApp</Botao>}
        {papel === "cliente" && whatsappLiberado && <p className="text-sm text-texto-suave">Você mostrou seu WhatsApp para esta loja.</p>}
        {papel === "loja" && whatsappHref && <a href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label="Chamar o cliente no WhatsApp (abre em nova aba)"
          className={classesBotao("whatsapp", true, "", "acao")}>
          <MessageCircle className="size-5" aria-hidden /> Chamar no WhatsApp
        </a>}
        {papel === "loja" && !whatsappHref && <p className="text-sm text-texto-suave">O WhatsApp aparece se o cliente compartilhar o número.</p>}
      </>}
    </div>
  </div>;
}
