import Image from "next/image";
import { SinoAvisos } from "@/components/conta/sino-avisos";
import { IconeConversas } from "@/components/conversas/icone-conversas";
import { conversasLigadas } from "@/lib/dados/conversas";
import Link from "next/link";
import { SignedIn, SignedOut } from "@clerk/nextjs";
import { auth } from "@clerk/nextjs/server";
import { Plus, Radar, Store, UserRound } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { listarCidadesAtivas, regiaoAtual } from "@/lib/dados/regiao";
import { classesBotao } from "@/components/ui/botao";
import { atalhoLoja } from "@/lib/dados/navegacao-lojista";
import { escolherLoja } from "@/app/(conta)/_loja/actions";
import { MenuCidades } from "./menu-cidades";

// Cabeçalho das páginas públicas e da conta: logo, cidade ("Corrente ▾") e Entrar/Conta.
// No computador mostra também a busca sempre à vista, Radar e Anunciar (a barra de baixo some).

const LINK = "inline-flex min-h-controle items-center gap-2 rounded-campo px-3 text-base font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro";

/**
 * O login só pode ser lido onde o middleware do Clerk rodou. Endereços que ele não cobre (ex.: um .png
 * inexistente, que cai na página "não encontrada") fazem o auth() lançar erro; aí o cabeçalho mostra
 * "Entrar", sem consultar o menu privado nem as conversas.
 */
async function temSessao(): Promise<boolean> {
  try {
    return Boolean((await auth()).userId);
  } catch {
    return false;
  }
}

export async function CabecalhoPublico({ destacarAtalho = true }: { destacarAtalho?: boolean } = {}) {
  const varianteAtalho = destacarAtalho ? "primario" : "secundario";
  const [regiao, cidades, [comLogin, comConversas, loja]] = await Promise.all([
    regiaoAtual(),
    listarCidadesAtivas("menu").catch(() => []),
    temSessao().then(async (ok) => {
      if (!ok) return [false, false, null] as const;
      const [conversas, atalho] = await Promise.all([conversasLigadas().catch(() => false), atalhoLoja()]);
      return [true, conversas, atalho] as const;
    }),
  ]);
  const cidade = regiao?.cidade ?? regiao?.cidadeSede ?? regiao?.nome ?? null;

  return (
    <header className="cabecalho-publico olaki-material sticky top-0 z-30">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-4 focus:z-50 focus:rounded-card focus:bg-laranja focus:px-4 focus:py-3 focus:font-bold focus:text-beringela">
        Pular para o conteúdo
      </a>
      <div className="linha-cabecalho mx-auto flex h-13 max-w-6xl items-center gap-2 px-3 md:h-14 md:px-4">
        <Link prefetch={false} href="/" className="flex h-controle min-w-toque shrink-0 items-center justify-center rounded-card focus-visible:outline-3 focus-visible:outline-laranja-escuro" aria-label="Mercado da Região, página inicial">
          <Image src="/logo/mercado-da-regiao-marca.svg" alt="Mercado da Região" width={179} height={36} priority className="logo-nome h-8 w-auto sm:h-9" />
          {/* Celular com a conta aberta (conversas, avisos e conta à direita): só o símbolo, para a cidade caber. */}
          <Image src="/logo/mercado-da-regiao-simbolo.svg" alt="Mercado da Região" width={32} height={32} className="logo-simbolo hidden h-8 w-auto" />
        </Link>

        <MenuCidades cidade={cidade} regiao={regiao?.id} cidades={cidades} />

        <div className="busca-cabecalho @container/busca-topo hidden max-w-xl min-w-0 flex-1 md:block lg:ml-2">
          <CampoBusca id="busca-topo" sugestoes regiao={`${regiao?.id ?? ""}|${cidade ?? ""}`} />
        </div>

        <nav aria-label="Principal" className="ml-auto hidden items-center gap-1 md:flex">
          <Link prefetch={false} href="/radar" className={LINK}>
            <Radar className="size-5" aria-hidden /> Radar
          </Link>
          {loja?.id ? (
            <form action={escolherLoja}>
              <input type="hidden" name="loja" value={loja.id} />
              <input type="hidden" name="voltar" value={loja.href} />
              <button type="submit" className={classesBotao(varianteAtalho, false, "atalho-cabecalho ml-1", "acao")}>
                <Store className="size-5" aria-hidden /> {loja.rotulo}
              </button>
            </form>
          ) : loja ? (
            <Link prefetch={false} href={loja.href} className={classesBotao(varianteAtalho, false, "atalho-cabecalho ml-1", "acao")}>
              <Store className="size-5" aria-hidden /> {loja.rotulo}
            </Link>
          ) : (
            <Link prefetch={false} href="/anunciar" className={classesBotao(varianteAtalho, false, "atalho-cabecalho ml-1", "acao")}>
              <Plus className="size-5" aria-hidden /> Anunciar
            </Link>
          )}
        </nav>

        <div className="conta-cabecalho ml-auto flex shrink-0 items-center md:ml-1">
          {!comLogin ? (
            <Link href="/entrar" prefetch={false} aria-label="Entrar" className={LINK}>
              <UserRound className="size-5 shrink-0" aria-hidden /> <span className="hidden min-[360px]:inline">Entrar</span>
            </Link>
          ) : (
            <>
              <SignedOut>
                <Link href="/entrar" prefetch={false} aria-label="Entrar" className={LINK}>
                  <UserRound className="size-5 shrink-0" aria-hidden /> <span className="hidden min-[360px]:inline">Entrar</span>
                </Link>
              </SignedOut>
              <SignedIn>
                {comConversas && <IconeConversas />}
                <SinoAvisos />
                <Link prefetch={false} href="/minha-conta" aria-label="Minha conta" className={LINK}>
                  <UserRound className="size-5" aria-hidden /> <span className="hidden sm:max-md:inline lg:inline">Conta</span>
                </Link>
              </SignedIn>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
