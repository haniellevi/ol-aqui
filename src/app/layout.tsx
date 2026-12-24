import { RetomarFotos } from "@/components/anunciar/retomar-fotos";
import { atualizacaoApp } from "@/lib/atualizacao-app";
import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import { ptBR } from "@clerk/localizations";
import { SITE } from "@/lib/formato";
import { AvisoSemInternet } from "@/components/paginas/aviso-sem-internet";
import { RastreioVisitas } from "@/components/paginas/rastreio-visitas";
import { marca } from "@/lib/marca";
import cores from "@/lib/cores-arte.json";
import "./globals.css";

// Fonte única do site (DESIGN.md, seção 3): Figtree em 400, 600 e 700.
const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "600", "700"],
  variable: "--font-figtree",
  display: "swap",
});

export const metadata: Metadata = {
  icons: {
    icon: [
      { url: marca.ico, sizes: "16x16 32x32 48x48", type: "image/x-icon" },
      { url: marca.favicon, sizes: "any", type: "image/svg+xml" },
    ],
    apple: { url: marca.apple, sizes: "180x180", type: "image/png" },
  },
  metadataBase: new URL(SITE),
  title: { default: "Mercado da Região · aqui o seu anúncio aparece", template: "%s · Mercado da Região" },
  description: "Shopping digital e classificados da sua região. Compre, venda e peça no Radar de Negócios.",
};

export const viewport: Viewport = { themeColor: cores.beringela, width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <ClerkProvider
      localization={{
        ...ptBR,
        formFieldInputPlaceholder__firstName: "Seu nome",
        formFieldInputPlaceholder__lastName: "Seu sobrenome",
        formFieldInputPlaceholder__emailAddress: "Seu e-mail",
        formFieldInputPlaceholder__password: "Senha",
        formFieldInputPlaceholder__signUpPassword: "Senha",
        formFieldLabel__signOutOfOtherSessions: "Sair dos outros dispositivos",
        identityPreviewEditButton__identifier: "Alterar identificação",
        identityPreviewEditButton__emailAddress: "Alterar e-mail",
        identityPreviewEditButton__phoneNumber: "Alterar telefone",
        formFieldAction__forgotPassword: "Esqueceu a senha?",
        userProfile: {
          ...ptBR.userProfile,
          start: { ...ptBR.userProfile?.start, headerTitle__account: "Perfil e e-mail" },
        },
        signIn: {
          ...ptBR.signIn,
          start: {
            ...ptBR.signIn?.start,
            titleCombined: "Entre ou crie sua conta",
            subtitleCombined: "Use seu e-mail ou continue com o Google.",
          },
          password: {
            ...ptBR.signIn?.password,
            title: "Digite sua senha",
            subtitle: "Confira seu e-mail de acesso.",
            actionLink: "Entrar de outra forma",
          },
          forgotPassword: {
            ...ptBR.signIn?.forgotPassword,
            title: "Recuperar senha",
            formTitle: "Código de verificação",
            subtitle_email: "Digite o código enviado ao seu e-mail.",
            subtitle_phone: "Digite o código enviado ao seu celular.",
            resendButton: "Reenviar código",
          },
          alternativeMethods: { ...ptBR.signIn?.alternativeMethods, actionText: "Precisa de outra opção?", actionLink: "Ajuda com o acesso" },
          forgotPasswordAlternativeMethods: {
            ...ptBR.signIn?.forgotPasswordAlternativeMethods,
            blockButton__resetPassword: "Redefinir senha",
            label__alternativeMethods: "Ou entre de outra forma",
          },
          resetPassword: {
            ...ptBR.signIn?.resetPassword,
            title: "Crie uma nova senha",
            formButtonPrimary: "Salvar nova senha",
            successMessage: "Senha alterada. Entrando na sua conta…",
          },
        },
        signUp: {
          ...ptBR.signUp,
          start: { ...ptBR.signUp?.start, title: "Criar conta", titleCombined: "Criar conta", actionText: "Já tem conta?" },
          continue: { ...ptBR.signUp?.continue, title: "Complete seu cadastro" },
        },
        unstable__errors: {
          ...ptBR.unstable__errors,
          form_password_pwned: "Essa senha apareceu em um vazamento. Crie outra com pelo menos 8 caracteres que você não usa em outros sites.",
        },
      }}
      signInUrl="/entrar"
      signUpUrl="/entrar"
      appearance={{
        options: { logoImageUrl: new URL(marca.horizontal, SITE).href },
        // Mesmos valores dos tokens de globals.css (o Clerk não lê as classes do Tailwind).
        variables: {
          colorPrimary: "#ff6a13",
          colorPrimaryForeground: "#4b1248", // contraste acessível (texto beringela no laranja)
          colorForeground: "#4b1248",
          colorMutedForeground: "#5e5266", // texto-suave
          colorDanger: "#b91c1c", // perigo
          colorSuccess: "#0e7a3d", // verde-escuro
          colorWarning: "#b45309", // aviso
          fontFamily: "var(--font-figtree), system-ui, sans-serif",
          // Campo com 16px (evita o zoom do iPhone) e nada menor que 13px (piso do site: 12px)
          fontSize: { xs: "0.8125rem", sm: "0.875rem", md: "1rem", lg: "1.25rem", xl: "1.5rem" },
          // A Figtree só é carregada em 400, 600 e 700
          fontWeight: { normal: 400, medium: 600, semibold: 600, bold: 700 },
          borderRadius: "0.75rem",
        },
      }}
    >
      <html lang="pt-BR" className={figtree.variable}>
        <head>
          <script dangerouslySetInnerHTML={{ __html: atualizacaoApp(process.env.NEXT_PUBLIC_MDR_VERSAO) }} />
        </head>
        <body className="font-sans antialiased">
          {children}
          <AvisoSemInternet />
          <RetomarFotos />
          <RastreioVisitas />
        </body>
      </html>
    </ClerkProvider>
  );
}
