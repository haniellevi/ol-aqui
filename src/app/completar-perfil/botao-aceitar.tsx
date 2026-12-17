"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Botao } from "@/components/ui/botao";
import { aceitarTermos } from "@/app/(publico)/termos/actions";
import { Alert } from "@/components/ui/alert";

// "Aceitar e continuar" (um botão laranja na tela) + "Agora não" (a faixa lembra depois).
export function BotaoAceitarTermos({ ids, destino, adiarHref }: { ids: string[]; destino: string; adiarHref: string }) {
  const router = useRouter();
  const trava = useRef(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function aceitar() {
    if (trava.current) return;
    trava.current = true;
    setEnviando(true);
    setErro(null);
    const r = await aceitarTermos(ids).catch(() => ({ ok: false as const, erro: navigator.onLine ? "Não foi possível confirmar o aceite. Atualize a página." : "Você está sem conexão. Tente novamente quando voltar.", mudou: false }));
    if (r.ok) {
      router.replace(destino);
      return; // Mantém os controles bloqueados até a próxima tela abrir.
    }
    trava.current = false;
    setEnviando(false);
    setErro(r.mudou ? "O conteúdo mudou. Confira a nova versão antes de aceitar." : r.erro);
    if (r.mudou) router.refresh();
  }

  return (
    <div className="flex flex-col items-center gap-2 [overflow-wrap:anywhere]">
      {erro && (
        <Alert variant="destructive" className="flex flex-col items-center gap-2 text-center">
          <p>{erro}</p>
          <Botao tamanho="toque" variante="texto" className="max-w-full px-1" onClick={() => window.location.reload()}>Atualizar página</Botao>
        </Alert>
      )}
      <Botao tamanho="acao" larguraTotal carregando={enviando} textoCarregando="Confirmando..." onClick={() => void aceitar()}>
        Aceitar e continuar
      </Botao>
      <Botao {...(enviando ? { disabled: true } : { href: adiarHref })} variante="texto" tamanho="toque">
        Agora não
      </Botao>
    </div>
  );
}
