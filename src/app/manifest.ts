import type { MetadataRoute } from "next";
import { marca } from "@/lib/marca";
import cores from "@/lib/cores-arte.json";

// Ícone do app (PWA): toldo branco com o pin laranja no quadrado beringela (docs/MARCA.md).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mercado da Região",
    short_name: "Mercado da Região",
    description: "Aqui o seu anúncio aparece",
    start_url: "/",
    display: "standalone",
    background_color: cores.fundo,
    theme_color: cores.beringela,
    icons: [
      { src: marca.pequena, sizes: "192x192", type: "image/png" },
      { src: marca.grande, sizes: "512x512", type: "image/png" },
      { src: marca.adaptavel, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
