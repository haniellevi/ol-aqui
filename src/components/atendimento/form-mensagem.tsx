"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Botao } from "@/components/ui/botao";
import { enviarMensagemAtendimento } from "@/app/(conta)/minha-conta/atendimento/actions";
import { Textarea } from "@/components/ui/textarea";

export function FormMensagemAtendimento({ id, ofereceAki, indisponivel = false }: { id: string; ofereceAki: boolean; indisponivel?: boolean }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [destino, setDestino] = useState<"aki" | "equipe">("equipe");
  const [pendente, iniciar] = useTransition();
  const formulario = useRef<HTMLFormElement>(null);
  const chave = useRef<string | null>(null);
  const router = useRouter();
  function enviar(aoAki: boolean) {
    if (pendente || indisponivel) return;
    if (!texto.trim()) {
      setErro("Escreva uma mensagem antes de enviar.");
      return;
    }
    setErro(null);
    setAviso(null);
    setDestino(aoAki ? "aki" : "equipe");
    iniciar(async () => {
      try {
        chave.current ??= crypto.randomUUID();
        const r = await enviarMensagemAtendimento(id, chave.current, texto, ofereceAki && aoAki);
        if (!r.ok) {
          setErro(r.erro.mensagem);
          return;
        }
        setTexto("");
        setAviso(r.dados.mensagem);
        chave.current = null;
        window.dispatchEvent(new Event("olaki:avisos"));
        router.refresh();
      } catch {
        setErro("Não foi possível confirmar o envio. Tente novamente.");
      }
    });
  }
  const descricao = [ofereceAki && "aviso-ia-atendimento", erro && "erro-atendimento"].filter(Boolean).join(" ");
  return <form ref={formulario} onSubmit={(evento) => { evento.preventDefault(); enviar(ofereceAki); }} className="@container flex flex-col gap-2 border-t border-borda pt-2" aria-busy={pendente}>
    <label htmlFor="mensagem-atendimento" className="sr-only">Mensagem</label>
    <Textarea id="mensagem-atendimento" rows={2} maxLength={2000} required value={texto} disabled={pendente}
      placeholder="Escreva sua mensagem" aria-describedby={descricao || undefined} aria-invalid={erro ? true : undefined}
      onChange={(e) => { chave.current = null; setAviso(null); setErro(null); setTexto(e.target.value); }}
      className="field-sizing-content max-h-32 min-h-acao" />
    {erro && <p id="erro-atendimento" role="alert" className="text-sm text-perigo">{erro}</p>}
    <p role="status" className="text-sm text-texto-suave empty:hidden">{pendente ? destino === "aki" ? "A Lia está respondendo..." : "Enviando mensagem..." : aviso}</p>
    {ofereceAki && <p id="aviso-ia-atendimento" className="text-legenda text-texto-suave">A Lia usa IA para tirar dúvidas rápidas.</p>}
    <div className="flex flex-col gap-2 @3xs:flex-row @3xs:justify-end">
      {ofereceAki && <Botao type="button" variante="secundario" tamanho="toque" className="px-2 @3xs:flex-1 @sm:flex-none @sm:px-4" disabled={pendente || indisponivel} carregando={pendente && destino === "equipe"} textoCarregando="Enviando..."
        onClick={() => { if (formulario.current?.reportValidity()) enviar(false); }}>Falar com a equipe</Botao>}
      <Botao type="submit" tamanho="acao" className="px-3 @3xs:flex-1 @sm:flex-none @sm:px-5" disabled={pendente || indisponivel} carregando={pendente && destino === (ofereceAki ? "aki" : "equipe")} textoCarregando={ofereceAki ? "Aguarde..." : "Enviando..."}>
        {ofereceAki ? "Enviar à Lia" : "Enviar mensagem"}
      </Botao>
    </div>
  </form>;
}
