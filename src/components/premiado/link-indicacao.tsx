/* eslint-disable @next/next/no-img-element -- QR local em data URL, sem recurso de rede. */
"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Copy, Share2 } from "lucide-react";
import { linkDeIndicacao } from "@/app/(conta)/minha-conta/numeros/actions";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Skeleton } from "@/components/ui/skeleton";
import { quantosNumeros } from "@/lib/premiado/regras";

type Estado = Awaited<ReturnType<typeof linkDeIndicacao>> | null;

/**
 * Convite de amigos. `indicou` e `indicado`: quantos números cada um ganha; `exigeAcao`: o amigo também precisa usar
 * o site. Tudo do painel; nulo = não deu para ler, e aí o texto não promete nada.
 */
export function LinkIndicacao({ indicou, indicado, exigeAcao }: { indicou: number | null; indicado: number | null; exigeAcao: boolean | null }) {
  const [link, setLink] = useState<Estado>(null);
  const [tentativa, setTentativa] = useState(0);
  // O link chega antes do toque: no iPhone, o compartilhar não abre se esperar o servidor depois dele.
  useEffect(() => {
    let ativo = true;
    linkDeIndicacao()
      .catch((): Estado => ({ ok: false, motivo: "tentar" }))
      .then((r) => { if (ativo) setLink(r); });
    return () => { ativo = false; };
  }, [tentativa]);

  return (
    <section aria-labelledby="titulo-indicar" className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 md:p-4">
      <div>
        <h2 id="titulo-indicar" className="text-lg font-semibold text-beringela">Indique um amigo</h2>
        <p className="text-sm text-texto-suave">
          {indicou && indicado && exigeAcao !== null
            ? `Você ganha ${quantosNumeros(indicou)} e seu amigo ganha ${indicado.toLocaleString("pt-BR")} quando ele confirmar o WhatsApp${exigeAcao ? " e anunciar, pedir no Radar ou favoritar um anúncio" : ""}.`
            : "Mande seu link e convide um amigo para o Mercado Premiado."}
        </p>
      </div>
      {link === null ? (
        <div role="status" aria-label="Preparando seu link" className="flex flex-col gap-2">
          <Skeleton className="h-toque w-full" />
          <Skeleton className="h-toque w-40 max-w-full" />
        </div>
      ) : link.ok ? <Convite url={link.url} /> : link.motivo === "whatsapp" ? (
        <p role="status" className="text-base">Confirme seu WhatsApp para indicar amigos.</p>
      ) : (
        <div role="status" className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-40 text-base">Não conseguimos preparar seu link agora.</p>
          <Botao variante="secundario" tamanho="toque" onClick={() => { setLink(null); setTentativa((n) => n + 1); }}>Tentar de novo</Botao>
        </div>
      )}
    </section>
  );
}

function Convite({ url }: { url: string }) {
  const [aviso, setAviso] = useState("");
  const [manual, setManual] = useState(false);

  async function enviar(copiar: boolean) {
    setAviso("");
    setManual(false);
    try {
      if (!copiar && navigator.share) {
        await navigator.share({ title: "Mercado Premiado", text: "Entre no Mercado da Região pelo meu link e participe do Mercado Premiado.", url });
      } else {
        await navigator.clipboard.writeText(url);
        setAviso("Link copiado.");
      }
    } catch (erro) {
      // Fechar a janela de compartilhar não é erro.
      if (erro instanceof Error && erro.name === "AbortError") return;
      setManual(true);
      setAviso("Copie o link abaixo para compartilhar.");
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap gap-2">
        <Botao variante="secundario" tamanho="toque" className="flex-auto px-2" icone={<Share2 />} onClick={() => void enviar(false)}>Compartilhar</Botao>
        <Botao variante="secundario" tamanho="toque" className="flex-auto px-2" icone={<Copy />} onClick={() => void enviar(true)}>Copiar link</Botao>
      </div>
      <p role="status" className={aviso ? "text-sm text-texto-suave" : "sr-only"}>{aviso}</p>
      {manual && <Campo name="link-indicacao" rotulo="Seu link" tamanho="toque" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />}
      <QrDoLink url={url} />
    </div>
  );
}

function QrDoLink({ url }: { url: string }) {
  const [aberto, setAberto] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    if (!aberto) return;
    let ativo = true;
    setFalhou(false);
    import("qrcode")
      .then((qrCode) => qrCode.toDataURL(url, { width: 512, margin: 4, errorCorrectionLevel: "M" }))
      .then((imagem) => { if (ativo) setQr(imagem); })
      .catch(() => { if (ativo) setFalhou(true); });
    return () => { ativo = false; };
  }, [aberto, url, tentativa]);
  return (
    <details className="group" onToggle={(e) => setAberto(e.currentTarget.open)}>
      <summary className="flex min-h-toque w-fit max-w-full cursor-pointer items-center gap-1 text-sm font-semibold text-laranja-escuro hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro">
        <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
        <span>Mostrar QR Code</span>
      </summary>
      {qr ? (
        <img src={qr} alt="QR Code do seu link de convite" width={160} height={160} className="h-auto w-40 max-w-full" />
      ) : falhou ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <p className="text-sm text-perigo">Não foi possível gerar o QR Code.</p>
          <Botao variante="texto" tamanho="toque" onClick={() => setTentativa((n) => n + 1)}>Gerar de novo</Botao>
        </div>
      ) : <Skeleton className="size-40 max-w-full" aria-label="Preparando QR Code" />}
    </details>
  );
}
