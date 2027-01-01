import type { Metadata } from "next";
import { PaginaDocumento, versaoPedida } from "@/components/paginas/pagina-documento";
import { documentoAtivo } from "@/lib/dados/paginas";
import { programaPremiado } from "@/lib/dados/programa-premiado";
import { LINK_REGULAMENTO } from "@/lib/rotas";

// Abre com o programa ligado ou não: a equipe confere o texto pelo "Ver no site" antes de ligar.

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Regulamento do Mercado Premiado",
    description: "As regras do Mercado Premiado: quem participa, o que dá números da sorte e como sai o ganhador.",
    alternates: { canonical: LINK_REGULAMENTO },
    // Nulo: nenhuma versão publicada. Falha passageira (indefinido) não tira a página da busca.
    ...((await documentoAtivo("premiado")) === null ? { robots: { index: false } } : {}),
  };
}

export default async function PaginaRegulamento({ searchParams }: { searchParams: Promise<{ versao?: string | string[] }> }) {
  const [{ versao }, { situacao }] = await Promise.all([searchParams, programaPremiado()]);
  return <PaginaDocumento tipo="premiado" versao={versaoPedida(versao)} programaLigado={situacao === "ligado"} />;
}
