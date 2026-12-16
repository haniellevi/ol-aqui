"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Heart, Loader2 } from "lucide-react";
import { definirFavorito } from "@/app/(conta)/minha-conta/favoritos/actions";
import { guardarPendente } from "@/lib/salvar-pendente";

// Coração no canto da foto do card. Logado: salva/tira na hora (volta se der erro).
// Sem conta: volta à vitrine filtrada ou, no Início, conclui o pedido de salvar.
const ALVO = "grid size-toque place-items-center rounded-full focus-visible:outline-3 focus-visible:outline-laranja-escuro disabled:opacity-60";
const BOLA = "grid size-9 place-items-center rounded-full bg-cartao/95 text-beringela shadow-1";

/** Bloqueia também as cópias do mesmo anúncio em destaques e seções durante a gravação. */
const EVENTO = "favorito-mudou";
type Mudanca = { id: string; favorito: boolean; pendente: boolean };
export function avisarFavorito(id: string, favorito: boolean, pendente = false) {
  window.dispatchEvent(new CustomEvent<Mudanca>(EVENTO, { detail: { id, favorito, pendente } }));
}

export function CoracaoCard({ anuncioId, titulo, logado, inicial, entrarHref }: {
  anuncioId: string; titulo: string; logado: boolean; inicial: boolean | null; entrarHref?: string;
}) {
  const [favorito, setFavorito] = useState(inicial);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, setPendente] = useState(false);
  const trava = useRef(false);

  // Nova leitura do servidor (ex.: depois de entrar e salvar na volta) vence o valor antigo.
  useEffect(() => setFavorito(inicial), [anuncioId, inicial]);
  useEffect(() => {
    const ouvir = (e: Event) => {
      const mudanca = (e as CustomEvent<Mudanca>).detail;
      if (mudanca.id !== anuncioId) return;
      trava.current = mudanca.pendente;
      setPendente(mudanca.pendente);
      setFavorito(mudanca.favorito);
      setErro(null);
    };
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, [anuncioId]);

  if (!logado) {
    const volta = `/?salvar=${anuncioId}`;
    return (
      <Link prefetch={false} href={entrarHref ?? `/entrar?redirect_url=${encodeURIComponent(volta)}`} onClick={entrarHref ? undefined : () => guardarPendente(anuncioId)} aria-label={`Entre para salvar "${titulo}" nos favoritos`} className={ALVO}>
        <span className={BOLA}><Heart className="size-5" aria-hidden /></span>
      </Link>
    );
  }

  async function alternar() {
    if (trava.current || favorito === null) return;
    const novo = !favorito;
    avisarFavorito(anuncioId, novo, true);
    try {
      const r = await definirFavorito(anuncioId, novo);
      if (r.ok && r.dados.favorito === novo) return avisarFavorito(anuncioId, novo);
      avisarFavorito(anuncioId, favorito);
      if (!r.ok && r.erro.codigo === "28000" && entrarHref) window.location.assign(entrarHref);
      else setErro(!r.ok ? r.erro.mensagem : "Não conseguimos confirmar. Atualize a página.");
    } catch {
      avisarFavorito(anuncioId, favorito);
      setErro("A conexão falhou. Tente novamente.");
    }
  }

  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        onClick={alternar}
        disabled={pendente || favorito === null}
        aria-pressed={favorito ?? undefined}
        aria-busy={pendente || undefined}
        aria-label={favorito === null ? "Favorito indisponível" : favorito ? `Tirar "${titulo}" dos favoritos` : `Salvar "${titulo}" nos favoritos`}
        className={ALVO}
      >
        <span className={BOLA}>
          {pendente ? (
            <Loader2 className="size-5 animate-spin text-texto-suave motion-reduce:animate-none" aria-hidden />
          ) : (
            <Heart className={`size-5 ${favorito ? "fill-coracao text-coracao" : ""}`} aria-hidden />
          )}
        </span>
      </button>
      {erro && <p role="alert" className="mr-1 max-w-32 rounded-campo bg-perigo-fundo px-2 py-1 text-legenda font-semibold [overflow-wrap:anywhere] text-perigo">{erro}</p>}
    </div>
  );
}
