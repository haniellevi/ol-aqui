import Image from "next/image";
import { marca } from "@/lib/marca";
import Link from "next/link";
import { ChevronDown, ChevronLeft } from "lucide-react";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Skeleton } from "@/components/ui/skeleton";
import { Vazio } from "@/components/ui/vazio";
import { ClerkFailed, ClerkLoading, SignIn } from "@clerk/nextjs";
import { LINK_AJUDA, LINK_ENTRAR_PERFIL, LINK_PRIVACIDADE, LINK_TERMOS } from "@/lib/rotas";
import { objetivoAssistente, tentativaAssistente } from "@/lib/assistente";
import { caminhoInterno } from "@/lib/caminho-seguro";
import { AreaDeAcesso } from "./area-de-acesso";

export const metadata = { title: "Entrar ou criar conta", robots: { index: false } };

// O Clerk controla a identificação, o cadastro, o código e a nova senha.
// Só o início repete a orientação dos botões. As demais etapas precisam do subtítulo.
const toque = { minHeight: "var(--spacing-toque)", minWidth: "var(--spacing-toque)" };
const link = {
  ...toque, display: "inline-flex", alignItems: "center", justifyContent: "center",
  color: "var(--color-laranja-escuro)", fontSize: "var(--text-sm)", fontWeight: 600,
};
const APARENCIA_LOGIN = {
  elements: {
    rootBox: {
      width: "100%",
      "& :focus-visible": { outline: "3px solid var(--color-laranja-escuro)", outlineOffset: "2px" },
      "& .cl-footerItem, & .cl-footerAction": { padding: "0 var(--spacing) !important", margin: 0 },
      "& .cl-signIn-start .cl-headerSubtitle": { display: "none" },
    },
    cardBox: { width: "100%", maxWidth: "100%", boxShadow: "none", border: "1px solid var(--color-borda)", borderRadius: "var(--radius-card)" },
    card: {
      boxShadow: "none", padding: "calc(4 * var(--spacing))", paddingInline: "min(calc(4 * var(--spacing)), 5vw)",
      gap: "calc(3 * var(--spacing))", borderRadius: "var(--radius-card)",
    },
    logoBox: { display: "none" },
    header: { gap: "calc(2 * var(--spacing))" },
    headerTitle: { fontSize: "var(--text-titulo)", fontWeight: 600 },
    headerSubtitle: { fontSize: "var(--text-sm)", color: "var(--color-texto-suave)" },
    main: { gap: "calc(2 * var(--spacing))", minWidth: 0 },
    socialButtonsBlockButton: { ...toque, paddingInline: "calc(2 * var(--spacing))", boxShadow: "none", border: "1px solid var(--color-borda-campo)", borderRadius: "var(--radius-campo)" },
    socialButtonsBlockButtonText: { fontSize: "var(--text-base)", color: "var(--color-beringela)", fontWeight: 600, whiteSpace: "normal" },
    dividerText: { fontSize: "var(--text-sm)" },
    form: { gap: "calc(3 * var(--spacing))", "& > div:first-of-type": { gap: "calc(3 * var(--spacing))" } },
    formFieldRow: { flexDirection: "column", alignItems: "stretch", gap: "calc(3 * var(--spacing))" },
    formField: {
      minWidth: 0,
      "& > div:first-of-type": { gap: "var(--spacing)" },
      "&:has(input:placeholder-shown) .cl-formFieldSuccessText": { display: "none" },
    },
    formFieldLabel: { fontSize: "var(--text-sm)", fontWeight: 600 },
    formFieldInput: {
      "&:not([type=checkbox])": {
        minHeight: "var(--spacing-toque)", fontSize: "var(--text-lg)", borderRadius: "var(--radius-campo)",
        "&:not(:focus):not([aria-invalid=true])": { boxShadow: "inset 0 0 0 1px var(--color-borda-campo)" },
        "&::placeholder": { color: "var(--color-texto-suave)" },
      },
    },
    formFieldRadioLabel: { ...toque, display: "flex", alignItems: "center", cursor: "pointer" },
    formFieldRadioLabelTitle: { fontSize: "var(--text-sm)", textAlign: "left" },
    formFieldSuccessText: { fontSize: "var(--text-sm)" },
    formFieldErrorText: { fontSize: "var(--text-sm)" },
    formFieldInputShowPasswordButton: { ...toque, top: 0, padding: 0, color: "var(--color-beringela)" },
    formButtonPrimary: {
      minHeight: "var(--spacing-acao)", fontSize: "var(--text-base)", fontWeight: 600,
      background: "var(--color-laranja)", color: "var(--color-beringela)", boxShadow: "none",
      borderRadius: "var(--radius-campo)", "&::after": { backgroundImage: "none", boxShadow: "none" },
    },
    identityPreview: { maxWidth: "100%" },
    identityPreviewText: { minWidth: 0, overflowWrap: "anywhere", whiteSpace: "normal", fontSize: "var(--text-base)" },
    identityPreviewEditButton: link,
    alternativeMethodsBlockButton: { ...toque, minHeight: "var(--spacing-acao)", fontSize: "var(--text-base)" },
    backLink: link,
    formResendCodeLink: { ...link, "&:disabled": { opacity: 1, color: "var(--color-texto-suave)" } },
    formButtonReset: { ...link, "&:empty": { display: "none" } },
    otpCodeField: { maxWidth: "100%" },
    otpCodeFieldInputContainer: { maxWidth: "100%", minHeight: "var(--spacing-toque)", "& input": { minHeight: "var(--spacing-toque)", maxWidth: "100%" } },
    otpCodeFieldInput: { minHeight: "var(--spacing-toque)", minWidth: 0 },
    formFieldAction: link,
    footerActionLink: link,
    footerActionText: { fontSize: "var(--text-sm)" },
    footerAction: { alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: "calc(2 * var(--spacing))" },
    footer: { background: "transparent", fontSize: "var(--text-sm)" },
    footerItem: { "& a": { ...toque, display: "inline-flex", alignItems: "center" } },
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

export default async function EntrarPage({ params, searchParams }: {
  params: Promise<{ entrar?: string[] }>;
  searchParams: Promise<{ redirect_url?: string | string[] }>;
}) {
  const destino = voltarPara((await searchParams).redirect_url);
  const retorno = new URL(destino, "https://olaki.invalid");
  // O assistente vincula a tentativa à conta antes de pedir as etapas pendentes do perfil.
  const assistido = retorno.pathname === "/assistente" &&
    objetivoAssistente(retorno.searchParams.get("objetivo")) &&
    tentativaAssistente(retorno.searchParams.get("tentativa"));
  const depoisDeCriar = (assistido || retorno.pathname === "/confirmar-celular") ? destino
    : destino === "/" ? LINK_ENTRAR_PERFIL : `${LINK_ENTRAR_PERFIL}?redirect_url=${encodeURIComponent(destino)}`;
  const consulta = destino === "/" ? "" : `?${new URLSearchParams({ redirect_url: destino })}`;
  // Uma falha pode ocorrer no cadastro. Não repita callbacks nem etapas de código.
  const cadastro = (await params)?.entrar?.[0] === "create";
  return (
    <AreaDeAcesso>
      <header className="flex flex-wrap items-center justify-between gap-2">
        <Botao href="/" variante="texto" tamanho="toque" className="gap-0 px-2" icone={<ChevronLeft />}>
          <span className="sr-only">Voltar ao início</span>
        </Botao>
        <Image src={marca.comFrase} alt="Mercado da Região, aqui o seu anúncio aparece" width={200} height={52} priority unoptimized className="h-auto w-44 max-w-full min-w-0 object-contain max-[19rem]:order-first max-[19rem]:mx-auto max-[19rem]:w-full" />
        <Botao href={LINK_AJUDA} variante="texto" tamanho="toque" className="px-1 text-sm" prefetch={false} target="_blank" rel="noopener">
          Ajuda<span className="sr-only"> (nova aba)</span>
        </Botao>
      </header>
      <ClerkLoading>
        <div role="status" aria-label="Abrindo acesso" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4">
          <Skeleton className="h-6 w-2/3 self-center" />
          <Skeleton className="h-toque" />
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-toque" />
          <Skeleton className="h-acao" />
        </div>
      </ClerkLoading>
      <ClerkFailed>
        <Vazio titulo="Não foi possível abrir o acesso" texto="Confira a conexão e tente outra vez.">
          <a href={`${cadastro ? "/entrar/create" : "/entrar"}${consulta}`} className={classesBotao("secundario", false, "", "toque")}>Tentar novamente</a>
        </Vazio>
      </ClerkFailed>
      <SignIn
        path="/entrar"
        routing="path"
        withSignUp
        forceRedirectUrl={depoisDeCriar}
        signUpForceRedirectUrl={depoisDeCriar}
        appearance={APARENCIA_LOGIN}
      />
      <div className="hidden flex-wrap items-center gap-2 group-has-[.cl-signIn-start_input[name=identifier]]/acesso:flex">
        <Botao href={`/entrar/create${consulta}`} prefetch={false} variante="texto" tamanho="toque" className="px-1 text-sm">Criar conta</Botao>
        <details className="group/senha contents">
          <summary className={classesBotao("texto", false, "ml-auto max-w-full cursor-pointer list-none px-1 text-sm [&::-webkit-details-marker]:hidden", "toque")}>
            Esqueci a senha
            <ChevronDown className="group-open/senha:rotate-180" aria-hidden />
          </summary>
          <p className="basis-full px-1 text-sm text-texto-suave">
            Digite seu e-mail e toque em <strong>Continuar</strong>. Escolha <strong>Esqueceu a senha?</strong> e depois <strong>Redefinir senha</strong>. Confira o código no e-mail e crie uma nova senha. Se usa o Google, escolha <strong>Continuar com Google</strong>.
          </p>
        </details>
      </div>
      <nav aria-label="Documentos do cadastro" className="flex flex-wrap items-center justify-center gap-2 border-t border-borda">
        <Link href={LINK_TERMOS} prefetch={false} target="_blank" rel="noopener" className={classesBotao("texto", false, "px-1 text-legenda text-texto-suave", "toque")}>
          Termos de uso<span className="sr-only"> (nova aba)</span>
        </Link>
        <Link href={LINK_PRIVACIDADE} prefetch={false} target="_blank" rel="noopener" className={classesBotao("texto", false, "px-1 text-legenda text-texto-suave", "toque")}>
          Política de privacidade<span className="sr-only"> (nova aba)</span>
        </Link>
      </nav>
    </AreaDeAcesso>
  );
}
