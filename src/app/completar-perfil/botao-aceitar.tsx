"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Botao } from "@/components/ui/botao";
import { aceitarTermos, type RespostaAceite } from "@/app/(publico)/termos/actions";
import { Alert } from "@/components/ui/alert";

// "Aceitar e continuar" (um botão laranja na tela) + "Agora não" (a faixa lembra depois).
export function BotaoAceitarTermos({ conta, ids, destino, adiarHref }: { conta: string; ids: string[]; destino: string; adiarHref: string }) {
  const router = useRouter();
  const trava = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<Extract<RespostaAceite, { ok: false }> | null>(null);

  async function aceitar() {
    if (trava.current) return;
    trava.current = true;
    setEnviando(true);
    setErro(null);
    const r = await aceitarTermos(ids, conta).catch((): RespostaAceite => ({ ok: false, erro: navigator.onLine ? "Não foi possível confirmar o aceite. Atualize a página." : "Você está sem conexão. Tente novamente quando voltar." }));
    if (r.ok) {
      router.replace(destino);
      return; // Mantém os controles bloqueados até a próxima tela abrir.
    }
    trava.current = false;
    setEnviando(false);
    setErro(r);
    if (r.mudou) router.refresh();
  }

  return (
    <div className="flex flex-col items-center gap-2 [overflow-wrap:anywhere]">
      {erro && (
        <Alert variant="destructive" className="flex flex-col items-center gap-2 text-center">
          <p>{erro.mudou ? "O conteúdo mudou. Confira a nova versão antes de aceitar." : erro.erro}</p>
          {!erro.sessaoExpirada && <Botao tamanho="toque" variante="texto" className="max-w-full px-1" onClick={() => window.location.reload()}>Atualizar página</Botao>}
        </Alert>
      )}
      {erro?.sessaoExpirada ? (
        <Botao href={`/entrar?redirect_url=${encodeURIComponent(destino)}`} prefetch={false} tamanho="acao" larguraTotal>Entrar novamente</Botao>
      ) : (
        <Botao tamanho="acao" larguraTotal carregando={enviando} textoCarregando="Confirmando..." onClick={() => void aceitar()}>
          Aceitar e continuar
        </Botao>
      )}
      <Botao {...(enviando ? { disabled: true } : { href: adiarHref })} variante="texto" tamanho="toque">
        Agora não
      </Botao>
    </div>
  );
}
