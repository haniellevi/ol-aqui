"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Heart, MessageCircle } from "lucide-react";
import { classesBotao } from "@/components/ui/botao";
import { alternarFavorito, registrarEvento } from "./actions";
import { BotaoConversar } from "@/components/conversas/botao-conversar";
import { enderecoDeVolta, guardarMarcaAcao, limparMarcaAcao, marcaDaAcao, tirarAcaoDaPagina, type AcaoVolta } from "@/lib/voltar-depois-de-entrar";

// No celular, a barra fixa tem apenas o WhatsApp: um botão de 48px sobre fundo translúcido (`olaki-material`),
// como o cabeçalho e a barra de baixo (DESIGN.md, seções 4, 5 e 9).
// No computador vira uma caixa normal ao lado das fotos.
// O WhatsApp é um link comum: funciona sem JavaScript; com JavaScript também conta o clique.

const CORACAO =
  "grid size-toque shrink-0 place-items-center rounded-campo border border-borda bg-cartao text-beringela hover:bg-fundo active:brightness-90 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro disabled:opacity-60";

export function BarraContato({
  anuncioId,
  whatsappHref,
  podeFavoritar,
  favoritoInicial,
  logado,
  caminhoComVolta,
  acaoPedida = null,
  conversar = false,
  vendedor,
}: {
  anuncioId: string;
  /** Link wa.me com a mensagem pronta (null = vendedor sem WhatsApp). */
  whatsappHref: string | null;
  podeFavoritar: boolean;
  favoritoInicial: boolean | null;
  logado: boolean;
  /** Anúncio com a origem, para voltar após o login ou a confirmação do celular. */
  caminhoComVolta: string;
  /** Ação que a pessoa pediu antes de entrar; só continua se a marca estiver neste aparelho. */
  acaoPedida?: AcaoVolta | null;
  /** Botão "Conversar" (conversas ligadas e a barra só aparece para quem não é o dono). */
  conversar?: boolean;
  vendedor: ReactNode;
}) {
  const router = useRouter();
  // Entrar volta a este anúncio e leva a ação pedida (salvar ou conversar) na lista fechada.
  const entrarPara = (acao: AcaoVolta) => `/entrar?redirect_url=${encodeURIComponent(enderecoDeVolta(caminhoComVolta, acao))}`;
  const [favorito, setFavorito] = useState(favoritoInicial);
  const [aviso, setAviso] = useState<{ texto: string; erro: boolean } | null>(null);
  const [pendente, iniciar] = useTransition();
  const trava = useRef(false);
  useEffect(() => { setFavorito(favoritoInicial); }, [favoritoInicial]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  function mostrar(texto: string, erro = false) {
    setAviso({ texto, erro });
    clearTimeout(timer.current);
    if (!erro) timer.current = setTimeout(() => setAviso(null), 6000);
  }

  function alternar(sozinho = false) {
    if (trava.current || favorito === null) return;
    trava.current = true;
    const novo = !favorito;
    setFavorito(novo); // mostra na hora; volta se der erro
    iniciar(async () => {
      try {
        const r = await alternarFavorito(anuncioId, novo);
        if (r.ok && r.dados.favorito === novo) {
          mostrar(novo ? "Salvo nos seus favoritos." : "Tirado dos favoritos.");
          return;
        }
        setFavorito(!novo);
        // na volta do login não manda entrar de novo: sem sessão, só avisa
        if (!r.ok && r.erro.codigo === "28000" && !sozinho) {
          guardarMarcaAcao("salvar", anuncioId);
          router.push(entrarPara("salvar"));
        }
        else mostrar(!r.ok ? r.erro.mensagem : "Não conseguimos confirmar a alteração. Atualize a página.", true);
      } catch {
        setFavorito(!novo);
        mostrar("Não foi possível atualizar o favorito. Tente novamente.", true);
      } finally { trava.current = false; }
    });
  }

  // Volta do login com "salvar" pedido: salva uma vez, se a marca estiver neste aparelho, e tira a ação do endereço.
  // Recarregar não repete: a marca some e o endereço já não tem a ação.
  const salvouAoVoltar = useRef(false);
  useEffect(() => {
    if (acaoPedida !== "salvar" || salvouAoVoltar.current) return;
    salvouAoVoltar.current = true;
    tirarAcaoDaPagina((endereco) => router.replace(endereco, { scroll: false }));
    if (!logado || !podeFavoritar || favorito !== false || !marcaDaAcao("salvar", anuncioId)) return;
    limparMarcaAcao();
    alternar(true);
  });

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-52">{vendedor}</div>
        {podeFavoritar &&
          (logado ? (
            <button
              type="button"
              onClick={() => alternar()}
              disabled={pendente || favorito === null}
              aria-busy={pendente}
              aria-pressed={favorito ?? undefined}
              aria-label={favorito === null ? "Favorito indisponível" : favorito ? "Tirar dos favoritos" : "Salvar nos favoritos"}
              className={CORACAO}
            >
              <Heart className={`size-5 ${favorito ? "fill-coracao text-coracao" : ""}`} aria-hidden />
            </button>
          ) : (
            <Link prefetch={false} href={entrarPara("salvar")} onClick={() => guardarMarcaAcao("salvar", anuncioId)} aria-label="Entre para salvar nos favoritos" className={CORACAO}>
              <Heart className="size-5" aria-hidden />
            </Link>
          ))}
      </div>
      {whatsappHref ? (
        <div role="region" aria-label="Contato com o vendedor" className="olaki-material fixed inset-x-0 bottom-0 z-30 border-t border-borda px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:static md:border-0 md:bg-transparent md:p-0 md:shadow-none md:backdrop-blur-none">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => void registrarEvento(anuncioId, "clique_whatsapp").catch(() => undefined)}
            aria-label="Chamar o vendedor no WhatsApp (abre em nova aba)"
            className={classesBotao("whatsapp", false, "w-full text-center @max-2xs/comprador:flex-nowrap @max-2xs/comprador:px-2", "acao")}
          >
            <MessageCircle className="size-5" aria-hidden />
            Chamar no WhatsApp
          </a>
        </div>
      ) : (
        !conversar && <p className="flex min-h-controle min-w-0 flex-1 items-center text-sm text-texto-suave">Contato por WhatsApp indisponível neste anúncio.</p>
      )}
      {conversar && <BotaoConversar anuncioId={anuncioId} logado={logado} entrarHref={entrarPara("conversar")} caminhoComVolta={caminhoComVolta}
        iniciarSozinho={acaoPedida === "conversar"} onErro={(m) => mostrar(m, true)} />}
      {podeFavoritar && logado && <div className={`mx-auto max-w-6xl flex-wrap items-center gap-x-3 text-sm ${favorito === null ? "flex" : "hidden md:flex"}`}>
        {favorito === null && <><span role="alert" className="text-perigo">Não conseguimos consultar seu favorito.</span><button type="button" onClick={() => router.refresh()} className="min-h-controle rounded-campo font-semibold text-laranja-escuro underline focus-visible:outline-3 focus-visible:outline-laranja-escuro">Tentar novamente</button></>}
        <Link href="/minha-conta/favoritos" className="hidden min-h-toque items-center rounded-campo font-semibold text-laranja-escuro underline focus-visible:outline-3 focus-visible:outline-laranja-escuro md:inline-flex">Ver meus favoritos</Link>
      </div>}
      <p
        role={aviso?.erro ? "alert" : "status"}
        className={aviso ? `mx-auto max-w-6xl pt-1 text-sm font-semibold ${aviso.erro ? "text-perigo" : "text-verde-escuro"}` : "sr-only"}
      >
        {aviso?.texto}
      </p>
    </div>
  );
}
