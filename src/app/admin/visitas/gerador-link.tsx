"use client";

import coresArte from "@/lib/cores-arte.json";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import QRCode from "qrcode";
import { Copy, Download } from "lucide-react";
import { Cartao } from "@/components/admin/ui";
import { CampoBusca, type OpcaoBusca } from "@/components/admin/campo-busca";
import { Botao, classesBotao } from "@/components/ui/botao";
import { linkComOrigem } from "@/lib/metricas/links";

// Monta o link com a origem marcada (ex.: para o post do Instagram, o anúncio na rádio
// ou o QR colado no balcão da loja) e o QR code pronto para baixar.

type Destino = { valor: string; nome: string };

export function GeradorLink({ site, origens, destinos, lojas }: { site: string; origens: OpcaoBusca[]; destinos: Destino[]; lojas: OpcaoBusca[] }) {
  const [origem, setOrigem] = useState(origens[0]?.valor ?? "");
  const [destino, setDestino] = useState(destinos[0]?.valor ?? "/");
  const [loja, setLoja] = useState("");
  const [qr, setQr] = useState("");
  const [copiado, setCopiado] = useState(false);

  const caminho = destino === "loja" ? (loja ? `/loja/${loja}` : "") : destino;
  const link = useMemo(() => linkComOrigem(site, caminho, origem, origens.map(o=>o.valor)), [site, caminho, origem, origens]);

  useEffect(() => {
    let vivo = true;
    if (!link) {
      setQr("");
      return;
    }
    const { beringela: dark, branco: light } = coresArte;
    QRCode.toDataURL(link, { width: 512, margin: 2, color: { dark, light } })
      .then((u) => vivo && setQr(u))
      .catch(() => vivo && setQr(""));
    return () => {
      vivo = false;
    };
  }, [link]);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setCopiado(false);
    }
  }

  return (
    <Cartao>
      <h2 className="text-base font-semibold text-beringela md:text-xl">Criar link com origem</h2>
      <div className="mt-3 grid grid-cols-1 gap-3 @2xl/painel:grid-cols-2">
        <label className="text-sm font-medium text-beringela">
          De onde a pessoa vai clicar
          <NativeSelect value={origem} onChange={(e) => setOrigem(e.target.value)} className="mt-1">
            {origens.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
          </NativeSelect>
        </label>
        <label className="text-sm font-medium text-beringela">
          Para onde o link leva
          <NativeSelect value={destino} onChange={(e) => setDestino(e.target.value)} className="mt-1">
            {destinos.map((d) => <option key={d.valor} value={d.valor}>{d.nome}</option>)}
          </NativeSelect>
        </label>
        {destino === "loja" && (
          <div className="text-sm font-medium text-beringela">
            Qual loja
            <div className="mt-1">
              <CampoBusca opcoes={lojas} onEscolher={setLoja} rotulo="Qual loja" placeholder="Digite o nome da loja" />
            </div>
          </div>
        )}

      </div>

      <p className="mt-3 text-sm text-texto-suave">Somente origens ativas do catálogo aprovado são atribuídas. A origem é fixada no início do fluxo de pageviews e o banco confere se o código continua ativo. Abrir outro link com origem ou UTM não reatribui o fluxo vigente, que renova após 30 min sem pageview. Campanha, mídia, conteúdo e termo livres ficam sem atribuição. O QR é gerado neste navegador.</p>
      {link ? (
        <div className="mt-4 flex flex-col gap-3 @2xl/painel:flex-row @2xl/painel:items-start">
          {qr && (
            <Image unoptimized src={qr} alt="QR code do link" width={160} height={160} className="size-40 shrink-0 rounded-campo border border-borda" />
          )}
          <div className="min-w-0 flex-1">
            <p className="rounded-campo bg-fundo p-2 text-sm break-all text-beringela">{link}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Botao onClick={copiar} variante="secundario" tamanho="toque" icone={<Copy className="size-4" aria-hidden />}>
                {copiado ? "Copiado" : "Copiar link"}
              </Botao>
              {qr && (
                <a href={qr} download={`qr-${origem}.png`}
                   className={classesBotao("texto", false, "px-2 text-sm", "toque")}>
                  <Download className="size-4" aria-hidden /> Baixar QR code
                </a>
              )}
            </div>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-texto-suave">Escolha um destino e uma origem ativa do catálogo aprovado para montar o link.</p>
      )}
    </Cartao>
  );
}
