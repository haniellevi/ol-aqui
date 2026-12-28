import type { Metadata } from "next";
import { auth } from "@clerk/nextjs/server";
import { SignOutButton } from "@clerk/nextjs";
import { redirect } from "next/navigation";
import { garantirPerfil } from "@/lib/perfil";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { termosPendentes } from "@/lib/dados/paginas";
import { createClient } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/formato";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { Aviso } from "@/components/conta/aviso";
import { Botao, classesBotao } from "@/components/ui/botao";
import { FormReceberLoja } from "./form-receber";

// Etapa P5c: o dono abre o link que a equipe mandou e recebe a loja montada para ele.
export const metadata: Metadata = {
  title: "Receber sua loja",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";

type Convite = { loja_id: string; nome: string; cidade: string | null; prontos: number; ja_vende: boolean; aceito: boolean };

export default async function ReceberLoja({ searchParams }: { searchParams: Promise<{ codigo?: string | string[] }> }) {
  const { codigo } = await searchParams;
  if (typeof codigo !== "string" || !ehUuid(codigo)) {
    return <PaginaConta><TopoConta titulo="Convite inválido" voltar="/" textoVoltar="Voltar ao início" texto="Peça um novo link à equipe Mercado da Região." /><Botao href="/ajuda" variante="texto" tamanho="toque">Preciso de ajuda com o convite</Botao></PaginaConta>;
  }

  const destino = `/receber-loja?codigo=${codigo}`;
  const retorno = `?redirect_url=${encodeURIComponent(destino)}`;
  const { userId } = await auth();
  if (!userId) {
    return (
      <PaginaConta>
        <TopoConta titulo="Sua loja no Mercado da Região" voltar="/" textoVoltar="Voltar ao início"
          texto="Entre com o WhatsApp que recebeu o convite." />
        <p className="text-base text-texto-suave">Depois de confirmar o número, confira a loja antes de aceitar.</p>
        <Botao href={`/entrar${retorno}`} tamanho="acao" larguraTotal>Entrar ou criar conta</Botao>
        <Botao href="/ajuda" variante="texto" tamanho="toque">Preciso de ajuda com o convite</Botao>
      </PaginaConta>
    );
  }

  if (await contaEmExclusao(userId)) redirect("/conta-em-exclusao");
  await garantirPerfil();
  const [conta, pendentes] = await Promise.all([meuPerfilEVitrine(true), termosPendentes()]);
  if (!conta?.perfil.whatsapp || !conta.perfil.whatsapp_verificado_em || pendentes.length) redirect(`/completar-perfil${retorno}`);
  const db = await createClient();
  const { data, error } = await db.rpc("convite_dono_loja", { p_token: codigo }).maybeSingle<Convite>();

  return (
    <PaginaConta>
      <TopoConta titulo={data ? `Receber ${data.nome}` : "Sua loja no Mercado da Região"} texto={data?.cidade} voltar="/" textoVoltar="Voltar ao início" />
      {error ? (
        <>
          <Aviso tipo="erro">Não foi possível consultar o convite.</Aviso>
          <a href={destino} className={classesBotao("primario", true, "", "acao")}>Tentar de novo</a>
        </>
      )
        : data?.aceito ? (
          <>
            <Aviso tipo="ok">Você já recebeu esta loja.</Aviso>
            <Botao href="/minha-conta/loja" tamanho="acao" larguraTotal>Abrir minha loja</Botao>
          </>
        ) : data?.ja_vende ? (
          <Aviso tipo="atencao">
            Você já vende no Mercado da Região, e cada conta tem uma loja só.
            <span className="font-normal">Fale com a equipe para receber esta loja.</span>
          </Aviso>
        ) : data ? (
          <>
            <div className="flex flex-col gap-1 text-base">
              <p>Ao aceitar, a loja passa para sua conta e vai ao ar com seu WhatsApp. O teste grátis começa hoje.</p>
              <p className="text-sm text-texto-suave">Depois de aceitar, confira os prazos e benefícios da região da loja em Meu plano.</p>
              {data.prontos > 0 && (
                <p>{data.prontos === 1 ? "1 produto pronto vai ao ar" : `${data.prontos} produtos prontos vão ao ar`} após a conferência.</p>
              )}
            </div>
            <FormReceberLoja codigo={codigo} />
          </>
        ) : (
          <>
            <Aviso tipo="atencao">O convite venceu, foi cancelado ou pertence a outro WhatsApp.</Aviso>
            <SignOutButton redirectUrl={destino}>
              <Botao type="button" variante="secundario">Entrar com outra conta</Botao>
            </SignOutButton>
          </>
        )}
      <Botao href="/ajuda" variante="texto" tamanho="toque">Preciso de ajuda com o convite</Botao>
    </PaginaConta>
  );
}
