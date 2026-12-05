import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { dadosDemo, ehCenario } from "@/components/demo/design/dados";
import { acharVariante } from "@/components/demo/design/variantes";

export const metadata: Metadata = { title: "Variante de design", robots: { index: false, follow: false } };

// Uma variante sozinha, em tela cheia, com os dados de exemplo. É esta página que a bancada
// (/demo/design) carrega dentro de cada moldura. ?cenario=cheio (padrão) ou ?cenario=vazio.
export default async function VarianteDesignPage({
  params,
  searchParams,
}: {
  params: Promise<{ variante: string }>;
  searchParams: Promise<{ cenario?: string }>;
}) {
  const [{ variante: slug }, { cenario }] = await Promise.all([params, searchParams]);
  const variante = acharVariante(slug);
  if (!variante) notFound();
  if (variante.tipo === "externa") redirect(variante.url);
  return <>{variante.render(dadosDemo(ehCenario(cenario) ? cenario : "cheio"))}</>;
}
