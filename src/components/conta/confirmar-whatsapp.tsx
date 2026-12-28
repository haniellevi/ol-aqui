"use client";
import Script from "next/script";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { CheckCircle2 } from "lucide-react";
import { Campo } from "@/components/ui/campo";
import { Botao } from "@/components/ui/botao";
import { Alert } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { WHATSAPP_JA_VINCULADO } from "@/lib/erros";
import { useCampoTelefone } from "@/components/ui/use-campo-telefone";
import { solicitarCodigo, confirmarCodigo, type EstadoCodigo } from "@/app/confirmar-celular/actions";
import type { ContatoEquipe } from "@/lib/tipos-paginas";

type Turnstile = { render: (el: HTMLElement, options: Record<string, unknown>) => string; remove: (id: string) => void };
declare global { interface Window { turnstile?: Turnstile } }
/** Saída em toda tela de erro de entrada: o WhatsApp da equipe (vem do painel); sem ele, a Ajuda. */
export function PrecisoAjuda({ contato }: { contato: ContatoEquipe }) {
  if (contato.whatsapp) return <Botao href={`https://wa.me/${contato.whatsapp}?text=${encodeURIComponent("Olá! Preciso de ajuda para confirmar meu WhatsApp no Mercado da Região.")}`}
    target="_blank" rel="noopener noreferrer" variante="texto" tamanho="toque" className="self-center">Preciso de ajuda</Botao>;
  return <Botao href="/ajuda" variante="texto" tamanho="toque" className="self-center">Preciso de ajuda</Botao>;
}

function DesafioSeguranca({ siteKey, onToken }: { siteKey: string; onToken: (token: string) => void }) {
  const elemento = useRef<HTMLDivElement>(null), recebeu = useRef(false);
  const [pronto, setPronto] = useState(false), [falhou, setFalhou] = useState(false), [demora, setDemora] = useState(false), [rodada, setRodada] = useState(0);
  useEffect(() => {
    if (!pronto || !elemento.current || !window.turnstile) return;
    const api = window.turnstile;
    recebeu.current = false;
    // Sem resposta em 15 segundos, a tela avisa e oferece tentar de novo, sem recarregar a página.
    const espera = setTimeout(() => { if (!recebeu.current) setDemora(true); }, 15000);
    const id = api.render(elemento.current, { sitekey: siteKey, action: "confirmar-whatsapp", size: "compact", language: "pt-br",
      callback: (token: string) => { recebeu.current = true; setFalhou(false); setDemora(false); onToken(token); },
      "expired-callback": () => onToken(""), "error-callback": () => { onToken(""); setFalhou(true); } });
    return () => { clearTimeout(espera); api.remove(id); };
  }, [pronto, siteKey, onToken, rodada]);
  function tentarDeNovo() { setFalhou(false); setDemora(false); setRodada(r => r + 1); }
  return <div className="flex flex-col items-center gap-2">
    <Script key={rodada} src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" onReady={() => setPronto(true)} onError={() => setFalhou(true)} />
    {!pronto && !falhou && <Skeleton className="h-36 w-36" aria-hidden />}
    <div ref={elemento} role="group" aria-label="Verificação de segurança" className={pronto && !falhou ? "grid min-h-36 place-items-center" : "empty:hidden"} />
    {(falhou || demora) && <>
      <p role="alert" className="text-center text-sm text-perigo">
        {falhou ? "A verificação de segurança falhou." : "A verificação está demorando. Confira sua internet."}
      </p>
      <Botao type="button" variante="secundario" tamanho="toque" onClick={tentarDeNovo}>Tentar de novo</Botao>
    </>}
  </div>;
}

export function ConfirmarWhatsapp({ conta, siteKey, destino, entrar, numero = "", vinculado = false, ddd = null, contato }: { conta: string; siteKey: string; destino: string; entrar: string; numero?: string; vinculado?: boolean; ddd?: string | null; contato: ContatoEquipe }) {
  const trava = useRef(false), estavaNoCodigo = useRef(false);
  const campo = useRef<HTMLInputElement>(null), continuar = useRef<HTMLAnchorElement>(null);
  // Sem número guardado, o campo já vem com o DDD da região (ou da cidade) da pessoa.
  const fone = useCampoTelefone(numero || (ddd ?? ""), { obrigatorio: true, ddd });
  const [codigo, setCodigo] = useState(""), [desafio, setDesafio] = useState("");
  const [token, setToken] = useState(""), [captcha, setCaptcha] = useState(0), [restante, setRestante] = useState(0);
  const [estado, setEstado] = useState<EstadoCodigo>({});
  const [enviando, iniciarEnvio] = useTransition(), [conferindo, iniciarConferencia] = useTransition();
  const pendente = enviando || conferindo;
  const receberToken = useCallback((t: string) => setToken(t), []);
  useEffect(() => { if (!restante) return; const t = setTimeout(() => setRestante(r => Math.max(0, r - 1)), 1000); return () => clearTimeout(t); }, [restante]);
  useEffect(() => {
    if (pendente) return;
    if (estado.confirmado) continuar.current?.focus();
    else if (desafio || estavaNoCodigo.current) {
      campo.current?.focus();
      if (desafio) campo.current?.select();
    }
    estavaNoCodigo.current = !!desafio;
  }, [desafio, pendente, estado.confirmado]);
  function enviar() {
    if (!fone.valido) { fone.marcarVisitado(); return; }
    if (trava.current || !token || restante) return;
    trava.current = true; setEstado({});
    iniciarEnvio(async () => {
      try {
        const r = await solicitarCodigo(fone.campo.value, token, conta); setEstado(r);
        if (r.desafio || r.encerrado) { setDesafio(r.desafio ?? ""); setCodigo(""); }
        if (r.aguardar) setRestante(r.aguardar);
      } catch { setEstado({ erro: "A conexão falhou. Aguarde um minuto antes de solicitar novamente." }); setRestante(60); }
      finally { setToken(""); setCaptcha(c => c + 1); trava.current = false; }
    });
  }
  function confirmar() {
    if (trava.current || !desafio || codigo.length !== 6 || estado.encerrado) return;
    trava.current = true; setEstado({});
    iniciarConferencia(async () => {
      try {
        const resposta = await confirmarCodigo(desafio, codigo);
        if (resposta.encerrado || resposta.sessaoExpirada) { setDesafio(""); setCodigo(""); }
        setEstado(resposta);
      } catch { setEstado({ erro: "A conexão falhou. Confira o código e tente novamente." }); }
      finally { trava.current = false; }
    });
  }
  if (estado.sessaoExpirada) return <>
    <h1 className="text-titulo font-semibold text-beringela">Confirme seu WhatsApp</h1>
    <Alert variant="warning">{estado.erro}</Alert>
    <Botao href={entrar} prefetch={false} tamanho="acao" larguraTotal className="self-center">Entrar novamente</Botao>
    <PrecisoAjuda contato={contato} />
  </>;
  if (estado.confirmado) return <section className="flex flex-col gap-3" role="status">
    <h1 className="flex items-center gap-2 text-titulo font-semibold text-beringela">
      <CheckCircle2 className="size-5 shrink-0 text-verde-escuro" aria-hidden /> WhatsApp confirmado
    </h1>
    <Botao ref={continuar} href={destino} tamanho="acao" larguraTotal className="self-center">Continuar</Botao>
  </section>;

  return <>
    <h1 className="text-titulo font-semibold text-beringela">Confirme seu WhatsApp</h1>
    {vinculado && !desafio && !estado.erro && <><Alert variant="warning">{WHATSAPP_JA_VINCULADO} Use outro número ou procure o suporte.</Alert><PrecisoAjuda contato={contato} /></>}
    <Card size="sm" className="gap-2 overflow-visible px-3 max-[19rem]:px-1">
      {estado.erro && <><Alert variant="destructive">{estado.erro}</Alert><PrecisoAjuda contato={contato} /></>}
      {desafio && <>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-base font-semibold tabular-nums">+55 {fone.campo.value}</span>
          <Botao type="button" variante="texto" tamanho="toque" className="px-1 text-sm" disabled={pendente}
            onClick={() => { setDesafio(""); setCodigo(""); setEstado({}); }}>Corrigir número</Botao>
        </div>
        {estado.aviso && <p role="status" className="text-sm text-texto-suave">{estado.aviso}</p>}
        <form onSubmit={e => { e.preventDefault(); confirmar(); }} className="flex flex-col gap-2">
          <Campo ref={campo} rotulo="Código de 6 dígitos" tamanho="toque" name="codigo" autoComplete="one-time-code"
            inputMode="numeric" pattern="[0-9]{6}" required value={codigo} disabled={pendente}
            onChange={e => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
            dica="Use o código mais recente em até 5 minutos. Após três erros, peça outro." />
          <Botao type="submit" tamanho="acao" larguraTotal className="self-center" carregando={conferindo}
            textoCarregando="Conferindo..." disabled={codigo.length !== 6 || pendente}>Confirmar WhatsApp</Botao>
        </form>
      </>}
      <form onSubmit={e => { e.preventDefault(); enviar(); }} className="flex flex-col gap-2">
        {!desafio && <Campo ref={campo} rotulo="Seu WhatsApp com DDD" tamanho="toque" name="whatsapp" {...fone.campo}
          disabled={pendente} erro={fone.erro} dica={fone.erro ? undefined : "O código de 6 dígitos vale por 5 minutos."} />}
        {/* Sem um novo envio liberado, não precisamos carregar outra verificação. */}
        {!restante && <DesafioSeguranca key={captcha} siteKey={siteKey} onToken={receberToken} />}
        <Botao key={desafio ? "reenviar" : "enviar"} type="submit" tamanho={desafio ? "toque" : "acao"} larguraTotal className="self-center tabular-nums"
          variante={desafio ? "secundario" : "primario"} carregando={enviando} textoCarregando="Enviando..."
          disabled={!fone.valido || !token || restante > 0 || pendente}>
          {restante ? `Novo envio em ${restante}s` : desafio ? "Solicitar novo código" : "Enviar código no WhatsApp"}
        </Botao>
      </form>
      <p className="text-center text-sm text-texto-suave">Nunca compartilhe o código, nem com o suporte.</p>
    </Card>
  </>;
}
