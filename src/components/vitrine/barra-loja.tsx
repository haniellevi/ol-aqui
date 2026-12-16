import { MapPin, MessageCircle } from "lucide-react";
import { classesBotao } from "@/components/ui/botao";

// Barra fixa embaixo da vitrine no celular (vitrine com IA, etapa 2): WhatsApp + Mapa.
// Substitui a navegação global apenas nesta vitrine mobile. No computador some:
// o topo da loja já tem o WhatsApp e o mapa fica ao lado dos produtos.
// Links comuns: funcionam sem JavaScript.

export function BarraLoja({ whatsappHref, mapaHref }: { whatsappHref: string | null; mapaHref: string | null }) {
  if (!whatsappHref && !mapaHref) return null;
  const externo = mapaHref?.startsWith("http");
  return (
    <div data-barra-loja className="olaki-material inset-x-0 bottom-0 z-20 mt-2 px-3 py-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] md:hidden @2xs/comprador:fixed">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 @2xs/comprador:flex-row">
        {whatsappHref && (
          <a
            href={whatsappHref}
            data-medir="whatsapp"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chamar a loja no WhatsApp (abre em nova aba)"
            className={classesBotao("whatsapp", false, "min-w-0 flex-1 px-3", "acao")}
          >
            <MessageCircle className="size-5" aria-hidden />
            WhatsApp
          </a>
        )}
        {mapaHref && (
          <a
            href={mapaHref}
            data-medir="mapa"
            {...(externo ? { target: "_blank", rel: "noopener noreferrer", "aria-label": "Ver a loja no mapa (abre em nova aba)" } : {})}
            className={classesBotao("secundario", false, whatsappHref ? "shrink-0 px-3" : "min-w-0 flex-1 px-3", "acao")}
          >
            <MapPin className="size-5" aria-hidden />
            Mapa
          </a>
        )}
      </div>
    </div>
  );
}
