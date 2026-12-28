import { atalhoLoja } from "@/lib/dados/navegacao-lojista";
import { redirect } from "next/navigation";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { auth } from "@clerk/nextjs/server";
import { garantirPerfil } from "@/lib/perfil";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { CabecalhoPublico } from "@/components/ui/cabecalho-publico";
import { BarraInferior } from "@/components/ui/barra-inferior";
import { BalaoAki } from "@/components/aki/balao-aki";
import { AvisoTermos } from "@/components/paginas/aviso-termos";
import { caminhoPedido } from "@/lib/caminho-pedido";

// Área da conta (anunciar, quero vender, minha conta, destacar): exige login.
// O middleware já manda para /entrar?redirect_url=...; aqui é a segunda barreira.
// Nunca guardada em cache: dado de uma pessoa não aparece para outra.
export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false } };

export default async function LayoutConta({ children }: { children: React.ReactNode }) {
  const inicio = Date.now();
  const { userId } = await auth.protect();
  if (await contaEmExclusao(userId)) redirect("/conta-em-exclusao");
  await garantirPerfil(); // 1º acesso: cria o perfil se o webhook do Clerk ainda não chegou
  const acesso = Date.now();
  const [conta, loja] = await Promise.all([meuPerfilEVitrine(true), atalhoLoja()]);
  const fim = Date.now();
  if (fim - inicio >= 700) console.info("tempo-conta", "layout", { acessoMs: acesso - inicio, dadosMs: fim - acesso });
  if (!conta?.perfil.whatsapp || !conta.perfil.whatsapp_verificado_em) {
    // Depois de confirmar o celular, a pessoa volta à página que pediu.
    const pedido = await caminhoPedido();
    redirect(pedido ? `/confirmar-celular?destino=${encodeURIComponent(pedido)}` : "/confirmar-celular");
  }
  return (
    <>
      <CabecalhoPublico destacarAtalho={false} />
      <div id="conteudo" className="pb-reserva-nav md:pb-0">
        <AvisoTermos />
        {children}
      </div>
      <BarraInferior loja={loja} destacarAtalho={false} />
      <BalaoAki />
    </>
  );
}
