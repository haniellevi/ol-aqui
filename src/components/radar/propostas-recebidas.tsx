"use client";

import { formatarNome } from "@/lib/formatar-nome";
import { useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BadgeCheck, Inbox, MessageCircle, Star, Store } from "lucide-react";
import { Chip } from "@/components/ui/chip";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { escolherProposta } from "@/app/radar/actions";
import { linkAnuncio, linkLoja, preco, tempoRelativo } from "@/lib/formato";
import type { PropostaRecebida } from "@/lib/tipos-radar";
import { FOCO_LINK } from "./util";
import { AtualizarRadar } from "./atualizar-radar";
import { Badge } from "@/components/ui/badge";

type Ordem = "preco" | "novas";

// Propostas que o comprador recebeu: compara preço, foto e loja; o WhatsApp só sai do servidor ao escolher.
export function PropostasRecebidas({
  propostas,
  podeEscolher,
  modoPrazo,
  aberto = true,
}: {
  propostas: PropostaRecebida[];
  podeEscolher: boolean;
  modoPrazo: boolean;
  aberto?: boolean;
}) {
  const [ordem, setOrdem] = useState<Ordem>("preco");
  const lista = useMemo(() => {
    const l = [...propostas];
    if (ordem === "novas") l.sort((a, b) => b.criado_em.localeCompare(a.criado_em));
    else l.sort((a, b) => (a.preco_centavos ?? Number.MAX_SAFE_INTEGER) - (b.preco_centavos ?? Number.MAX_SAFE_INTEGER));
    return l;
  }, [propostas, ordem]);

  return (
    <section className="@container flex min-w-0 flex-col gap-2" aria-labelledby="titulo-propostas">
      <header className="flex flex-wrap items-center justify-between gap-2 @2xs:flex-nowrap">
        <h2 id="titulo-propostas" className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-lg font-semibold text-beringela">
          Ofertas recebidas
          <span className="text-sm font-normal text-texto-suave">
            {propostas.length === 1 ? "1 proposta" : `${propostas.length} propostas`}
          </span>
        </h2>
        {aberto && <AtualizarRadar tamanho="toque" className="max-w-full px-2" />}
      </header>
      {lista.length === 0 ? (
        <Vazio
          className="gap-2 p-3 [&_[data-slot=empty-icon]]:hidden"
          icone={<Inbox />}
          titulo={aberto ? "Nenhuma proposta ainda" : "Nenhuma proposta recebida"}
          texto={!aberto ? undefined : modoPrazo ? "Você recebe um aviso quando chegar uma oferta." : "As lojas que se interessarem vão te chamar no WhatsApp."}
        >
          <Botao href="/busca" variante="secundario" tamanho="toque" className="max-w-full">
            Procurar nos anúncios
          </Botao>
        </Vazio>
      ) : (
        <>
          {lista.length > 1 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Ordenar propostas">
              <Chip tamanho="toque" ativo={ordem === "preco"} onClick={() => setOrdem("preco")}>
                Menor preço
              </Chip>
              <Chip tamanho="toque" ativo={ordem === "novas"} onClick={() => setOrdem("novas")}>
                Mais novas
              </Chip>
            </div>
          )}
          {lista.length > 1 && podeEscolher && <p className="text-sm text-texto-suave">Ao escolher uma oferta, você abre o WhatsApp da loja.</p>}
          <ul className="flex flex-col gap-2">
            {lista.map((p) => (
              <li key={p.id}>
                <CartaoProposta p={p} podeEscolher={podeEscolher} unica={lista.length === 1} />
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function CartaoProposta({ p, podeEscolher, unica }: { p: PropostaRecebida; podeEscolher: boolean; unica: boolean }) {
  const router = useRouter();
  const trava = useRef(false);
  const [linkContato, setLinkContato] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [abrindo, iniciar] = useTransition();
  const foto = p.foto_url ?? p.anuncio_capa;
  const vendedor = (
    <>
      <span className="font-semibold text-beringela">{formatarNome(p.loja_nome)}</span>
      <span className="flex flex-wrap items-center gap-x-2 text-legenda text-texto-suave">
        {p.loja_selo && (
          <span className="inline-flex items-center gap-1 font-semibold text-verde-escuro">
            <BadgeCheck className="size-4 shrink-0" aria-hidden />
            Loja verificada
          </span>
        )}
        <span>{tempoRelativo(p.criado_em)}</span>
      </span>
    </>
  );

  function chamar() {
    if (trava.current) return;
    trava.current = true;
    setErro(null);
    // Abre a aba já no toque (o Safari do iPhone bloqueia janelas abertas depois de esperar o servidor).
    const aba = window.open("", "_blank");
    if (aba) aba.opener = null;
    iniciar(async () => {
      try {
        const r = await escolherProposta(p.id);
        if (!r.ok) {
          aba?.close();
          setErro(r.erro);
          return;
        }
        setLinkContato(r.linkWhatsapp);
        if (aba) {
          aba.location.href = r.linkWhatsapp;
          router.refresh(); // mostra "Você escolheu" nesta proposta
        } else router.refresh();
      } catch {
        aba?.close();
        setErro("Não foi possível abrir o contato. Tente novamente.");
      } finally { trava.current = false; }
    });
  }

  return (
    <article className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] sm:p-4 @max-3xs:px-1.5">
      <header className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 @max-3xs:flex-col @max-3xs:items-stretch">
        {p.loja_logo ? (
          // eslint-disable-next-line @next/next/no-img-element -- logo da loja no Storage
          <img src={p.loja_logo} alt="" width={32} height={32} className="size-8 shrink-0 rounded-full bg-borda object-cover" />
        ) : (
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-selecao text-beringela" aria-hidden>
            <Store className="size-4" />
          </span>
        )}
        {p.loja_slug ? (
          <Link prefetch={false} href={linkLoja(p.loja_slug)} className={`flex min-h-toque min-w-toque flex-1 flex-col justify-center underline-offset-4 hover:underline ${FOCO_LINK}`}>
            {vendedor}
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 flex-col">{vendedor}</div>
        )}
        {p.escolhida && (
          <Badge variant="success">
            <Star className="size-3.5" aria-hidden />
            Você escolheu
          </Badge>
        )}
      </header>

      <div className="flex items-start gap-3 @max-3xs:flex-col @max-3xs:items-stretch @max-3xs:gap-2">
        {foto && (
          // eslint-disable-next-line @next/next/no-img-element -- foto da proposta no Storage
          <img src={foto} alt={formatarNome(p.anuncio_titulo) || "Foto da oferta"} width={64} height={64} className="size-16 shrink-0 rounded-campo bg-borda object-cover" />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className="text-lg font-bold [overflow-wrap:anywhere] text-beringela tabular-nums">{p.preco_centavos != null ? preco(p.preco_centavos) : "Preço a combinar"}</p>
          {p.mensagem && <p className="text-base [overflow-wrap:anywhere] whitespace-pre-line text-texto">{p.mensagem}</p>}
        </div>
      </div>

      {(podeEscolher || (p.anuncio_id && p.anuncio_titulo)) && (
        <div className="flex flex-wrap gap-2">
          {podeEscolher && !linkContato && (
            <Botao variante={unica ? "whatsapp" : "secundario"} tamanho="acao" className="max-w-full grow px-2 sm:grow-0" icone={<MessageCircle />} onClick={chamar} carregando={abrindo} textoCarregando="Abrindo o WhatsApp...">
              {unica ? "Chamar no WhatsApp" : p.escolhida ? "Conversar de novo" : "Escolher oferta"}
            </Botao>
          )}
          {p.anuncio_id && p.anuncio_titulo && (
            <Botao href={linkAnuncio(p.anuncio_id, p.anuncio_titulo, p.anuncio_slug)} aria-label={`Ver anúncio: ${formatarNome(p.anuncio_titulo)}`} variante="secundario" tamanho="toque" className="max-w-full grow px-2 sm:grow-0">
              Ver anúncio
            </Botao>
          )}
          {podeEscolher && linkContato && (
            <Botao href={linkContato} target="_blank" rel="noopener noreferrer" variante="texto" tamanho="toque" className="max-w-full">Continuar no WhatsApp</Botao>
          )}
        </div>
      )}
      {erro && <p role="alert" className="text-base font-semibold text-perigo">{erro}</p>}
    </article>
  );
}
