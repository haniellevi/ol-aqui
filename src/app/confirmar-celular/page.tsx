import type { Metadata } from "next";
import Image from "next/image";
import { marca } from "@/lib/marca";
import { SignOutButton } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { garantirPerfil } from "@/lib/perfil";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { LINK_ENTRAR_PERFIL } from "@/lib/rotas";
import { caminhoInterno } from "@/lib/caminho-seguro";
import { configuracaoWhatsapp } from "@/lib/whatsapp/servico";
import { dddDoPerfil } from "@/lib/telefone-regiao";
import { contatoEquipe } from "@/lib/dados/paginas";
import type { ContatoEquipe } from "@/lib/tipos-paginas";
import { ConfirmarWhatsapp, PrecisoAjuda } from "@/components/conta/confirmar-whatsapp";
import { Alert } from "@/components/ui/alert";
import { Botao } from "@/components/ui/botao";

export const metadata: Metadata = { title: "Confirmar WhatsApp", robots: { index: false } };
export const dynamic = "force-dynamic";
const SEM_CONTATO: ContatoEquipe = { whatsapp: null, email: null, texto: null };
export default async function ConfirmarCelular({ searchParams }: { searchParams: Promise<{ destino?: string | string[]; aviso?: string | string[] }> }) {
  const parametros = await searchParams;
  const solicitado = typeof parametros.destino === "string" ? caminhoInterno(parametros.destino) : null;
  const destino = solicitado && !solicitado.startsWith("/confirmar-celular") ? solicitado : "/minha-conta/dados";
  const vinculado = parametros.aviso === "numero_vinculado";
  const consulta = new URLSearchParams({ destino });
  if (vinculado) consulta.set("aviso", "numero_vinculado");
  const entrar = `/entrar?redirect_url=${encodeURIComponent(`/confirmar-celular?${consulta}`)}`;
  const { userId } = await auth();
  if (!userId) redirect(entrar);
  // Conta na lixeira vai direto para a tela dela, antes de qualquer outro desvio.
  if (await contaEmExclusao(userId)) redirect("/conta-em-exclusao");
  await garantirPerfil();
  const conta = await meuPerfilEVitrine(true);
  // O DDD e o contato da equipe são só para ajudar: se faltarem, a tela segue sem eles.
  const [ddd, contato] = await Promise.all([
    dddDoPerfil(userId),
    contatoEquipe(conta?.perfil.microrregiao_id ?? null).catch(() => SEM_CONTATO),
  ]);
  const depoisDeConfirmar = new URL(destino, "https://olaki.invalid").pathname === LINK_ENTRAR_PERFIL
    ? destino : `${LINK_ENTRAR_PERFIL}?redirect_url=${encodeURIComponent(destino)}`;
  let siteKey = "";
  try { siteKey = configuracaoWhatsapp().siteKey; } catch { /* Indisponível: nunca aceitar um telefone sem confirmação. */ }
  return <main className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 py-3 max-[19rem]:px-2 sm:gap-4 sm:py-8">
    <Image src={marca.horizontal} alt="Mercado da Região" width={199} height={40} priority className="h-8 w-auto self-center" />
    {siteKey ? (
      <ConfirmarWhatsapp key={userId} conta={userId} siteKey={siteKey} destino={depoisDeConfirmar} entrar={entrar} numero={conta?.perfil.whatsapp ?? ""} vinculado={vinculado} ddd={ddd} contato={contato} />
    ) : (
      <>
        <h1 className="text-titulo font-semibold text-beringela">Confirme seu WhatsApp</h1>
        <Alert variant="warning">Não conseguimos enviar códigos agora. Seus dados continuam guardados.</Alert>
        <PrecisoAjuda contato={contato} />
        <form action="/confirmar-celular" method="get">
          <input type="hidden" name="destino" value={destino} />
          {vinculado && <input type="hidden" name="aviso" value="numero_vinculado" />}
          <Botao type="submit" tamanho="acao" larguraTotal className="mx-auto flex">Tentar novamente</Botao>
        </form>
      </>
    )}
    <nav aria-label="Opções de saída" className="flex flex-wrap items-center justify-center gap-2">
      <Botao href="/" variante="texto" tamanho="toque" className="px-2 text-sm">Explorar a vitrine</Botao>
      <SignOutButton redirectUrl="/">
        <Botao type="button" variante="texto" tamanho="toque" className="px-2 text-sm">Sair da conta</Botao>
      </SignOutButton>
    </nav>
  </main>;
}
