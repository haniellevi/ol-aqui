import type { Metadata } from "next";
import { LINK_CONFIGURACOES } from "@/lib/rotas";
import { ConcluirDadosClerk } from "@/components/conta/concluir-dados-clerk";
import { UserProfile } from "@clerk/nextjs";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { CarregandoLista } from "@/components/ui/carregando";

export const metadata: Metadata = { title: "Dados de acesso" };

// Preferências da conta e formas de acesso continuam disponíveis no Clerk.
export default async function PaginaFotoCelular({ searchParams }: { searchParams: Promise<{ origem?: string }> }) {
  const configuracoes = (await searchParams).origem === "configuracoes";
  return (
    <PaginaConta larga compacta>
      <TopoConta compacto titulo="Dados de acesso" voltar={configuracoes ? LINK_CONFIGURACOES : "/minha-conta/dados"}
        textoVoltar={configuracoes ? "Configurações" : "Meus dados"} />
      <div className="flex min-w-0 justify-center [overflow-wrap:anywhere] [&_.cl-cardBox]:w-full [&_.cl-cardBox]:max-w-none [&_.cl-rootBox]:w-full">
        <UserProfile routing="path" path="/minha-conta/dados/foto" fallback={<CarregandoLista rotulo="Carregando os dados de acesso" linhas={3} />}
          // Sem o "Excluir conta" do Clerk: ele apagaria na hora, pulando a lixeira de 30 dias (fica o de Privacidade).
          appearance={{ elements: {
            cardBox: "shadow-none border border-borda",
            formButtonPrimary: "min-h-toque",
            formFieldInput: "min-h-toque text-base",
            profileSection__danger: "hidden",
          } }} />
      </div>
      <ConcluirDadosClerk configuracoes={configuracoes} />
    </PaginaConta>
  );
}
