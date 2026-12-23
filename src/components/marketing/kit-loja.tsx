/* eslint-disable @next/next/no-img-element -- QR local em data URL, sem recurso de rede. */
"use client";

import { Fragment, useEffect, useState } from "react";
import type { BannerModelo } from "@/lib/tipos-vitrine";
import { Download, Printer, Share2 } from "lucide-react";
import { Botao, classesBotao } from "@/components/ui/botao";
import { CopiarLinkLoja } from "@/components/vitrine/copiar-link-loja";
import { AvatarVitrine } from "@/components/vitrine/avatar-vitrine";
import { BannerLoja } from "@/components/vitrine/banner-loja";
import { Skeleton } from "@/components/ui/skeleton";
import { linkLoja, SITE, urlAbsoluta } from "@/lib/formato";
import { LINK_LOJA_MARKETING } from "@/lib/rotas";

export function KitLoja({ nome, slug, cidade, logo, capa, modelo = "liso", cor = "" }: {
  modelo?: BannerModelo; cor?: string;
  nome: string; slug: string; cidade: string; logo: string | null; capa: string | null;
}) {
  const caminho = linkLoja(slug);
  const url = urlAbsoluta(caminho);
  const titulo = nome.trim() || "Minha loja";
  const [qr, setQr] = useState("");
  const [aviso, setAviso] = useState("");
  const [erroQr, setErroQr] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  useEffect(() => {
    let ativo = true;
    setErroQr(false);
    import("qrcode")
      .then((qrCode) => qrCode.toDataURL(url, { width: 512, margin: 4, errorCorrectionLevel: "M" }))
      .then((imagem) => { if (ativo) setQr(imagem); })
      .catch(() => { if (ativo) setErroQr(true); });
    return () => { ativo = false; };
  }, [url, tentativa]);
  async function compartilhar() {
    try {
      if (!navigator.share) { setAviso("Copie o link e escolha onde enviar."); return; }
      await navigator.share({ title: titulo, text: `Conheça ${titulo} no Mercado da Região`, url });
      setAviso("Compartilhamento encerrado. O envio depende da sua escolha.");
    } catch { setAviso("Compartilhamento cancelado ou indisponível. Você pode copiar o link."); }
  }
  return <section aria-labelledby="titulo-kit" className="grid min-w-0 items-center gap-3 md:grid-cols-2 md:gap-4">
    <div data-kit-preview className="min-w-0 overflow-hidden rounded-card border border-borda bg-cartao @max-3xs/conta:-mx-3 print:border-0">
      <div className="hidden print:block">
        <BannerLoja tipo={capa ? "foto" : "modelo"} url={capa} modelo={modelo} cor={cor} nome={titulo} logo={logo} compacto />
      </div>
      <div className="flex items-center gap-2 p-2 @max-2xs/conta:flex-col print:flex-col print:gap-4 print:p-4">
        <div className="hidden print:block"><AvatarVitrine nome={titulo} logo={logo} tamanho="md" /></div>
        <div className="min-w-0 flex-1 pl-1 [overflow-wrap:anywhere] @max-2xs/conta:w-full @max-3xs/conta:pl-0 print:text-center">
          <h2 id="titulo-kit" className="text-lg font-semibold text-beringela print:text-titulo">{titulo}</h2>
          <p className="text-sm text-texto-suave">{cidade}</p>
          <p className="hidden text-lg font-semibold text-beringela print:block">Conheça nossa vitrine</p>
          <p className="mt-1 text-legenda text-texto-suave print:text-base">
            {SITE.split(/(https?:\/\/|\.)/).map((parte, i) => <Fragment key={i}>{parte}<wbr /></Fragment>)}{caminho}
          </p>
        </div>
        {qr ? (
          <img src={qr} alt={`QR Code da vitrine ${titulo}`} width={160} height={160} className="size-24 shrink-0 print:size-40" />
        ) : erroQr ? (
          <p role="alert" className="w-24 text-sm text-perigo">Não foi possível gerar o QR Code.</p>
        ) : <Skeleton className="size-24 shrink-0" aria-label="Preparando QR Code" />}
        <p className="hidden text-base font-semibold text-beringela print:block">Mercado da Região</p>
      </div>
    </div>
    <div className="grid min-w-0 items-start gap-2 @2xs/conta:grid-cols-2 print:hidden">
      <CopiarLinkLoja url={url} tamanho="toque" />
      <Botao variante="secundario" tamanho="toque" className="px-2" icone={<Share2 />} onClick={() => void compartilhar()}>Compartilhar</Botao>
      <a className={classesBotao("secundario", false, "col-span-full px-2 text-center", "toque")} href={`${LINK_LOJA_MARKETING}/criativo/loja?formato=feed`} download>
        <Download aria-hidden />Baixar arte da loja
      </a>
      {qr ? (
        <a href={qr} download="qr-minha-loja.png" className={classesBotao("texto", false, "px-2", "toque")}>Baixar QR Code</a>
      ) : erroQr ? (
        <Botao variante="texto" tamanho="toque" onClick={() => setTentativa((v) => v + 1)}>Gerar QR novamente</Botao>
      ) : <Botao variante="texto" tamanho="toque" disabled>Baixar QR Code</Botao>}
      <Botao variante="texto" tamanho="toque" icone={<Printer />} disabled={!qr} onClick={() => window.print()}>Imprimir kit</Botao>
      <p role="status" className="col-span-full text-sm text-texto-suave empty:sr-only">{aviso}</p>
    </div>
  </section>;
}
