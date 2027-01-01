import type { Metadata } from "next";
import Image from "next/image";
import { marca } from "@/lib/marca";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { ExternalLink } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { garantirPerfil } from "@/lib/perfil";
import { temIndicacao } from "@/lib/premiado/indicacao";
import { termosPendentes } from "@/lib/dados/paginas";
import { linkDocumentoLegal, LINK_ENTRAR_PERFIL } from "@/lib/rotas";
import { NOME_DOCUMENTO } from "@/lib/tipos-paginas";
import { caminhoInterno } from "@/lib/caminho-seguro";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { BotaoAceitarTermos } from "./botao-aceitar";

// T13 (parte dos termos) · Conta nova cai aqui depois de criar a conta (Clerk: signUpForceRedirectUrl,
// levando junto o redirect_url de onde a pessoa vinha).
// Mostra as versões no ar dos termos e da privacidade e pede o aceite. Quem já aceitou segue direto.
// Nome e cidade a pessoa ajusta em Minha conta > Meus dados.

export const metadata: Metadata = { title: "Termos e privacidade", robots: { index: false } };
export const dynamic = "force-dynamic";

/** Só caminho interno ("/..."), nunca outro site (nem "/\\site.com"). */
function destinoSeguro(v: string | string[] | undefined) {
  const t = caminhoInterno(Array.isArray(v) ? v[0] : v);
  return t && !t.startsWith(LINK_ENTRAR_PERFIL) && !t.startsWith("/entrar") ? t : "/";
}

export default async function CompletarPerfil({ searchParams }: { searchParams: Promise<{ redirect_url?: string | string[]; indicacao?: string | string[] }> }) {
  const parametros = await searchParams;
  const destino = destinoSeguro(parametros.redirect_url);
  const { userId } = await auth();
  if (!userId) redirect(`/entrar?redirect_url=${encodeURIComponent(destino)}`);
  // Conta na lixeira não volta para cá: sem essa checagem, o celular e o aceite girariam em círculo.
  if (await contaEmExclusao(userId)) redirect("/conta-em-exclusao");
  await garantirPerfil(); // 1º acesso: cria o perfil se o webhook do Clerk ainda não chegou
  // Veio pelo link de um amigo: registra antes de tudo, numa rota, porque página não apaga cookie. Sem indicação, sem parada.
  if (!parametros.indicacao && (await temIndicacao())) redirect(`/completar-perfil/indicacao?redirect_url=${encodeURIComponent(destino)}`);
  const conta = await meuPerfilEVitrine(true);
  if (!conta?.perfil.whatsapp || !conta.perfil.whatsapp_verificado_em) redirect(`/confirmar-celular?destino=${encodeURIComponent(`/completar-perfil?redirect_url=${encodeURIComponent(destino)}`)}`);
  const pendentes = await termosPendentes();
  if (pendentes.length === 0) redirect(destino);
  // Estas páginas exigem o aceite e mandariam a pessoa de volta para cá.
  const exigeAceite = /^\/(?:assistente|convite-loja|receber-loja)\/?(?:[?#]|$)/.test(destino);

  return (
    <main className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-3 sm:gap-4 sm:py-8">
      <Image src={marca.horizontal} alt="Mercado da Região" width={179} height={36} priority className="h-8 w-auto self-center object-contain" />
      <h1 className="text-titulo font-semibold text-beringela">Leia antes de aceitar</h1>

      <ul className="flex flex-col gap-2">
        {pendentes.map((p) => (
          <li key={p.id}>
            <Link
              href={linkDocumentoLegal(p.tipo, p.versao)}
              prefetch={false}
              target="_blank"
              rel="noopener"
              className={buttonVariants({ variant: "outline", size: "toque", className: "w-full" })}
            >
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 py-1 [overflow-wrap:anywhere]">
                <span>{p.titulo || NOME_DOCUMENTO[p.tipo]}</span>
                <span className="text-legenda font-normal text-texto-suave">Versão {p.versao}</span>
              </span>
              <ExternalLink className="size-4 text-laranja-escuro" aria-hidden />
              <span className="sr-only">Abre em nova aba</span>
            </Link>
          </li>
        ))}
      </ul>

      <BotaoAceitarTermos key={userId} conta={userId} ids={pendentes.map((p) => p.id)} destino={destino} adiarHref={exigeAceite ? "/" : destino} />
    </main>
  );
}
