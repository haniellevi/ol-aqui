import type { Metadata } from "next";
import OlakiRadar from "@/components/demo/radar/radar-demo";
import { Badge } from "@/components/ui/badge";

// Fora do ar para busca: é ilustração de produto, com nomes, preços e números de exemplo.
export const metadata: Metadata = {
  title: "Demonstração do Radar de Negócios",
  description: "Exemplo ilustrado de como o Radar de Negócios mostra os pedidos dos compradores e as propostas da loja.",
  robots: { index: false, follow: false },
};

// Página de conferência da demo animada do Radar (ilustração de produto, sem dados reais).
export default function DemoRadarPage() {
  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "16px 0", background: "var(--color-fundo)" }}>
      <h1 className="sr-only">Demonstração do Radar de Negócios</h1>
      <div style={{ width: "100%", maxWidth: 440, display: "grid", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, paddingInline: 16 }}>
          <Badge variant="outline">Exemplo</Badge>
          <p className="text-rotulo text-texto-suave">Nomes, preços e números são de exemplo.</p>
        </div>
        <OlakiRadar />
      </div>
    </main>
  );
}
