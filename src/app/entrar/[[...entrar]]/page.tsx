import Image from "next/image";
import { marca } from "@/lib/marca";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { classesBotao } from "@/components/ui/botao";
import { SignIn } from "@clerk/nextjs";
import { LINK_ENTRAR_PERFIL, LINK_PRIVACIDADE, LINK_TERMOS } from "@/lib/rotas";
import { objetivoAssistente, tentativaAssistente } from "@/lib/assistente";
import { caminhoInterno } from "@/lib/caminho-seguro";

export const metadata = { title: "Entrar" };

// Tela de login do Clerk: Google ou celular com código (configurados no painel do Clerk).
// withSignUp junta "entrar" e "criar conta" no mesmo lugar. Conta nova passa por /completar-perfil
// (aceite dos termos e da privacidade na versão que está no ar) e depois volta para onde estava.
// "Force" porque quase toda entrada chega com redirect_url (auth.protect, anúncio, planos, Merc), e
// com redirect_url o Clerk ignoraria o "Fallback".

// A marca já aparece acima do cartão: sem logo repetido dentro dele, sem subtítulo que só repete
// os botões, sem sombra e com títulos menores. Os valores de cor e fonte vêm do ClerkProvider.
const APARENCIA_LOGIN = {
  elements: {
    rootBox: { width: "100%", "& :focus-visible": { outline: "3px solid var(--color-laranja-escuro)", outlineOffset: "2px" } },
    cardBox: { width: "100%", boxShadow: "none", border: "1px solid var(--color-borda)" },
    card: { boxShadow: "none", padding: "1rem", gap: "1rem" },
    logoBox: { display: "none" },
    headerSubtitle: { display: "none" },
    headerTitle: { fontSize: "1.125rem", fontWeight: 600 },
    socialButtonsBlockButton: { minHeight: "2.75rem" },
    socialButtonsBlockButtonText: { fontSize: "0.875rem", fontWeight: 600 },
    dividerText: { fontSize: "0.8125rem" },
    formFieldRow: { flexDirection: "column", alignItems: "stretch" },
    formFieldLabel: { fontSize: "0.875rem", fontWeight: 600 },
    formFieldInput: { minHeight: "2.75rem", fontSize: "1rem" },
    formButtonPrimary: { minHeight: "3rem", fontSize: "0.875rem", background: "var(--color-laranja)", color: "var(--color-beringela)", boxShadow: "none", borderRadius: "var(--radius-campo)", "&::after": { backgroundImage: "none", boxShadow: "none" } },
    formFieldInputShowPasswordButton: { minWidth: "2.75rem", minHeight: "2.75rem" },
    formFieldAction: { display: "inline-flex", alignItems: "center", minHeight: "2.75rem" },
    footerActionLink: { display: "inline-flex", alignItems: "center", minHeight: "2.75rem" },
    footer: { background: "transparent", fontSize: "0.8125rem" },
  },
};

/** redirect_url pode vir como endereço completo (auth.protect manda assim): fica só o caminho. */
function voltarPara(v: string | string[] | undefined): string {
  const t = Array.isArray(v) ? v[0] : v;
  if (!t) return "/";
  let caminho: string | null = null;
  try {
    const u = new URL(t, "https://olaki.invalid");
    caminho = caminhoInterno(u.pathname + u.search + u.hash);
  } catch {
    caminho = null;
  }
  return caminho && !caminho.startsWith("/entrar") && !caminho.startsWith(LINK_ENTRAR_PERFIL) ? caminho : "/";
}

export default async function EntrarPage({ searchParams }: { searchParams: Promise<{ redirect_url?: string | string[] }> }) {
  const destino = voltarPara((await searchParams).redirect_url);
  const retorno = new URL(destino, "https://olaki.invalid");
  // O assistente vincula a tentativa à conta antes de pedir as etapas pendentes do perfil.
  const assistido = retorno.pathname === "/assistente" &&
    objetivoAssistente(retorno.searchParams.get("objetivo")) &&
    tentativaAssistente(retorno.searchParams.get("tentativa"));
  const depoisDeCriar = (assistido || retorno.pathname === "/confirmar-celular") ? destino
    : destino === "/" ? LINK_ENTRAR_PERFIL : `${LINK_ENTRAR_PERFIL}?redirect_url=${encodeURIComponent(destino)}`;
  return (
    <main className="entrada-local mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center gap-3 px-4 py-4 sm:gap-4 sm:py-8">
      <Link href="/" className={`${classesBotao("texto", false, "", "toque")} self-start`}>
        <ArrowLeft aria-hidden className="size-4" /> Voltar ao início
      </Link>
      <Image src={marca.comFrase} alt="Mercado da Região, aqui a sua cidade aparece" width={200} height={52} priority />
      <SignIn
        path="/entrar"
        routing="path"
        withSignUp
        forceRedirectUrl={depoisDeCriar}
        signUpForceRedirectUrl={depoisDeCriar}
        appearance={APARENCIA_LOGIN}
      />
      <p className="max-w-xs text-center text-legenda leading-relaxed text-texto-suave">
        Ao criar sua conta, você vai ler e aceitar os{" "}
        <Link href={LINK_TERMOS} className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4">
          Termos de uso
        </Link>{" "}
        e a{" "}
        <Link href={LINK_PRIVACIDADE} className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4">
          Política de privacidade
        </Link>
        .
      </p>
    </main>
  );
}
