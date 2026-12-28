"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MessageSquare } from "lucide-react";
import { classesBotao } from "@/components/ui/botao";
import { abrirConversaAnuncio } from "@/app/(conta)/conversas/actions";
import { linkConversa } from "@/lib/rotas";
import { enderecoDeVolta, guardarMarcaAcao, limparMarcaAcao, marcaDaAcao, tirarAcaoDaPagina } from "@/lib/voltar-depois-de-entrar";

// Botão "Conversar" da barra do anúncio: abre (ou reabre) a conversa com quem anunciou.
// Depois do login, "iniciarSozinho" abre a conversa uma vez, só se a marca estiver neste aparelho.
export function BotaoConversar({ anuncioId, logado, entrarHref, caminhoComVolta, iniciarSozinho = false, onErro }: {
  anuncioId: string;
  logado: boolean;
  entrarHref: string;
  caminhoComVolta: string;
  /** Volta do login com "conversar" pedido: abre a conversa sozinho. */
  iniciarSozinho?: boolean;
  /** Mostra o erro no aviso que a barra já tem. */
  onErro: (mensagem: string) => void;
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [abrindo, setAbrindo] = useState(false);
  const pediuSozinho = useRef(false);
  const classe = classesBotao("secundario", false, "min-w-0 flex-1", "toque");

  function abrir(sozinho = false) {
    return iniciar(async () => {
      try {
        const r = await abrirConversaAnuncio(anuncioId);
        if (r.ok) { setAbrindo(true); router.push(linkConversa(r.dados.id)); return; }
        // na volta do login não manda entrar de novo: sem sessão, só avisa
        if (r.erro.codigo === "28000" && !sozinho) {
          guardarMarcaAcao("conversar", anuncioId);
          router.push(entrarHref);
        } else if (r.erro.campo === "whatsapp") {
          guardarMarcaAcao("conversar", anuncioId);
          router.push(`/confirmar-celular?destino=${encodeURIComponent(enderecoDeVolta(caminhoComVolta, "conversar"))}`);
        } else onErro(r.erro.mensagem);
      } catch { onErro("Não foi possível abrir a conversa. Tente novamente."); }
    });
  }

  useEffect(() => {
    if (!iniciarSozinho || !logado || pediuSozinho.current) return;
    pediuSozinho.current = true;
    if (!marcaDaAcao("conversar", anuncioId)) return;
    limparMarcaAcao();
    tirarAcaoDaPagina((endereco) => router.replace(endereco, { scroll: false }));
    abrir(true);
  });

  if (!logado) {
    return <Link href={entrarHref} onClick={() => guardarMarcaAcao("conversar", anuncioId)} className={classe}><MessageSquare className="size-5" aria-hidden /> Conversar</Link>;
  }
  return <button type="button" className={classe} disabled={pendente || abrindo} aria-busy={pendente || abrindo} onClick={() => abrir()}>
    <MessageSquare className="size-5" aria-hidden /> {pendente || abrindo ? "Abrindo..." : "Conversar"}
  </button>;
}
