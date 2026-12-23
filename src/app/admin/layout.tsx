import { cookies } from "next/headers";
import { filaModeracao } from "@/lib/admin/hoje";
import { exigirEquipe } from "@/lib/admin/equipe";
import { podeVerTela, primeiraTela } from "@/lib/tipos-equipe";
import { NavAdmin } from "@/components/admin/nav-admin";
import { SecoesAdmin } from "@/components/admin/secoes-admin";
import { JanelaConfirmar } from "@/components/ui/confirmar";
import "./painel.css";

export const metadata = { title: { default: "Painel", template: "%s · Painel Mercado da Região" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  // Qualquer pessoa ativa da equipe entra; o menu mostra só as telas do papel dela (tela 14).
  const { supabase, papel } = await exigirEquipe();
  let pendencias = 0;
  if (podeVerTela(papel, "moderacao")) {
    const [anuncios, pedidos, denuncias] = await filaModeracao(supabase);
    pendencias = (anuncios.count ?? 0) + (pedidos.count ?? 0) + (denuncias.count ?? 0);
  }

  // A barra lateral lembra se ficou recolhida (cookie gravado pela peça Sidebar).
  const aberta = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <div className="painel-admin @container/admin min-h-dvh bg-fundo md:flex">
      <a href="#painel-conteudo" className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-campo focus:bg-laranja focus:p-3 focus:text-beringela">Pular para o conteúdo</a>
      <NavAdmin pendencias={pendencias} papel={papel} inicio={primeiraTela(papel)} aberta={aberta} />
      <main id="painel-conteudo" className="@container/area mx-auto w-full max-w-6xl min-w-0 flex-1 px-3 pt-3 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:px-6 md:pt-5 md:pb-10 lg:px-8 @max-3xs/admin:px-1 @max-3xs/admin:[&_input[type=date]]:px-1">{papel === "administrador" && <SecoesAdmin />}{children}</main>
      <JanelaConfirmar />
    </div>
  );
}
