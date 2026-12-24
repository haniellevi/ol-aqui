import type { Metadata } from "next";
import { LINK_CONFIGURACOES, LINK_LOJA_VERIFICAR_SEM_CNPJ } from "@/lib/rotas";
import { ConcluirDadosClerk } from "@/components/conta/concluir-dados-clerk";
import { UserProfile } from "@clerk/nextjs";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { CarregandoLista } from "@/components/ui/carregando";

export const metadata: Metadata = { title: "Dados de acesso" };

const VOLTAS = {
  configuracoes: { href: LINK_CONFIGURACOES, texto: "Configurações", concluir: "Concluir e voltar às configurações" },
  verificacao: { href: LINK_LOJA_VERIFICAR_SEM_CNPJ, texto: "Verificar minha loja", concluir: "Concluir e voltar à verificação" },
  dados: { href: "/minha-conta/dados", texto: "Meus dados", concluir: "Concluir e voltar ao perfil" },
};

// Preferências da conta e formas de acesso continuam disponíveis no Clerk.
export default async function PaginaFotoCelular({ searchParams }: { searchParams: Promise<{ origem?: string }> }) {
  const { origem } = await searchParams;
  const volta = VOLTAS[origem === "configuracoes" || origem === "verificacao" ? origem : "dados"];
  return (
    <PaginaConta larga compacta>
      <TopoConta compacto titulo="Dados de acesso" voltar={volta.href} textoVoltar={volta.texto} />
      {origem === "verificacao" && <p className="text-base">Em Endereços de e-mail, confirme o seu e-mail principal. Depois volte à verificação.</p>}
      <div className="flex min-w-0 justify-center [overflow-wrap:anywhere]">
        <UserProfile routing="path" path="/minha-conta/dados/foto" fallback={<CarregandoLista rotulo="Carregando os dados de acesso" linhas={3} />}
          // Sem o "Excluir conta" do Clerk: ele apagaria na hora, pulando a lixeira de 30 dias (fica o de Privacidade).
          appearance={{ elements: {
            // No celular, o conteúdo define a altura. Evita duas áreas de rolagem.
            rootBox: "w-full! min-w-0",
            cardBox: "w-full! max-w-none! border border-borda shadow-none! max-md:h-auto! [&_button]:min-h-toque! [&_button]:min-w-toque! [&_a]:min-h-toque! [&_a]:min-w-toque!",
            scrollBox: "max-md:flex-auto!",
            pageScrollBox: "max-md:overflow-visible!",
            navbarMobileMenuRow: "max-md:m-0! max-md:px-3! max-md:py-1!",
            navbarMobileMenuButton: "max-md:text-base! max-md:font-semibold!",
            headerTitle: "max-md:text-titulo! max-md:font-semibold!",
            profilePageContent: "max-md:p-3!",
            profileSection: "max-md:py-2!",
            profileSectionItemList: "max-md:gap-2!",
            profileSectionItem: "min-w-0 max-md:px-1! max-md:py-0!",
            profileSectionPrimaryButton: "max-w-full! whitespace-normal!",
            menuButton: "shrink-0!",
            footerItem: "max-md:px-3! max-md:py-1! [&_a]:inline-flex! [&_a]:items-center!",
            formButtonPrimary: "min-h-acao!",
            formFieldInput: "min-h-toque! text-base",
            profileSection__danger: "hidden!",
          } }} />
      </div>
      <ConcluirDadosClerk destino={volta.href} texto={volta.concluir} />
    </PaginaConta>
  );
}
