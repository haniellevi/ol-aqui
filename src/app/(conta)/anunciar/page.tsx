import { RetomarAnuncio } from "@/components/assistente/retomar";
import { etapaAnuncio, tentativaAssistente } from "@/lib/assistente";
import { formatarNome } from "@/lib/formatar-nome";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ChevronRight, ImageOff, ShieldAlert } from "lucide-react";
import { contaDaLoja } from "@/lib/dados/conta";
import { lojaEscolhida, lojasQueCuido } from "@/lib/dados/loja-ativa";
import { TopoConta } from "@/components/conta/topo-conta";
import { SeletorLoja } from "@/components/conta/seletor-loja";
import { anunciosDaLoja } from "@/lib/dados/anuncios";
import { categoriaPorId } from "@/lib/dados/categorias";
import { lerConfigNumero } from "@/lib/dados/config";
import { avulsoParaMim } from "@/lib/dados/cobranca";
import { pagamentoDisponivel } from "@/lib/asaas";
import { tempoRelativo } from "@/lib/formato";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { LimiteAtingido } from "@/components/anunciar/limite-atingido";
import { EnvioFotos } from "@/components/anunciar/envio-fotos";
import { CorpoPasso } from "@/components/anunciar/barra-continuar";
import { BotaoNovoRascunho } from "@/components/anunciar/botao-novo-rascunho";
import { numeroPasso, PASSOS, TOTAL_PASSOS, urlPasso } from "@/components/anunciar/passos";
import { BotaoAbrirAki } from "@/components/aki/botao-abrir-aki";

export const metadata: Metadata = { title: "Anunciar" };

// /anunciar: confere se a pessoa já vende e o limite do plano (T16) e então
// oferece retomar ou começar. Abrir/pré-carregar a página nunca grava no banco.
export default async function PaginaAnunciar({ searchParams }: { searchParams: Promise<{ assistente?: string; lista?: string }> }) {
  const params = await searchParams;
  const assistente = tentativaAssistente(params.assistente);
  const conta = await contaDaLoja();
  if (!conta) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6">
        <Vazio titulo="Algo deu errado" texto="Não conseguimos abrir sua conta agora. Tente de novo.">
          <Botao href="/anunciar" tamanho="acao" larguraTotal>Tentar de novo</Botao>
        </Vazio>
      </main>
    );
  }
  if (!conta.vitrine) redirect("/quero-vender");

  if (conta.vitrine.status === "suspensa") {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6">
        <Vazio titulo="Sua conta de vendedor está suspensa" texto="Fale com o suporte do Mercado da Região para saber o que aconteceu." icone={<ShieldAlert />}>
          <Botao href="/" variante="secundario" tamanho="toque" larguraTotal>Voltar ao início</Botao>
        </Vazio>
      </main>
    );
  }

  const [todos, lojas, lojaAtual] = await Promise.all([anunciosDaLoja(["rascunho"], 1, 6), lojasQueCuido(), lojaEscolhida()]);
  const rascunhos = todos.filter((a) => a.status === "rascunho");
  const retomar = assistente ? <RetomarAnuncio dono={conta.perfil.id} tentativa={assistente}
    rascunhos={rascunhos.map((a) => a.id)} publicados={rascunhos.filter((a) => a.pronto_em).map((a) => a.id)} /> : null;
  const seletor = <SeletorLoja lojas={lojas} atual={lojaAtual} voltar="/anunciar" />;

  // P5b: ajudante no limite do plano não vê avulso nem planos (pagamento é do dono).
  if (!conta.podePublicar && conta.ajudante) {
    return (
      <main className="@container/anunciar mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-7">
        {seletor}
        <Vazio titulo="A loja está no limite do plano" texto="Para pôr mais anúncios no ar, pause um anúncio da loja ou fale com o dono para trocar de plano.">
          <Botao href="/minha-conta/anuncios" variante="secundario" tamanho="toque" larguraTotal>Ver os anúncios da loja</Botao>
        </Vazio>
      </main>
    );
  }

  if (!conta.podePublicar) {
    const avulso = await avulsoParaMim(conta.vitrine);
    return (
      <main className="@container/anunciar mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-7">
        {seletor}
        {retomar}
        <LimiteAtingido
          conta={conta}
          avulsoPreco={avulso?.preco ?? null}
          avulsoDias={avulso?.dias ?? null}
          pagamentoLigado={(await pagamentoDisponivel())}
        />
        {rascunhos.length > 0 && (
          <p className="text-center text-base text-texto-suave">
            Seus rascunhos continuam guardados em{" "}
            <Link href="/minha-conta/anuncios?aba=rascunhos" className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4">
              Meus anúncios
            </Link>
            .
          </p>
        )}
      </main>
    );
  }

  if (rascunhos.length === 0) {
    const regiao = conta.vitrine.microrregiao_id;
    const [minimo, maximo] = await Promise.all([
      lerConfigNumero("anuncio.fotos_minimo", regiao), lerConfigNumero("anuncio.fotos_maximo", regiao),
    ]);
    return (
      <CorpoPasso>
        {seletor}
        <TopoConta
          voltar="/minha-conta/anuncios"
          textoVoltar="Meus anúncios"
          titulo="Fotos do anúncio"
          acao={<span className="text-sm text-texto-suave">Passo 1 de {TOTAL_PASSOS}</span>}
        >
          <p className="text-sm text-texto-suave">A primeira foto é a capa. Cada envio salva o rascunho.</p>
        </TopoConta>
        {retomar}
        {!conta.ajudante && (
          <BotaoAbrirAki tamanho="toque" pedido={{ foto: true }}>Cadastrar com a Lia pela foto</BotaoAbrirAki>
        )}
        <EnvioFotos usuario={conta.perfil.id} vitrine={conta.vitrine.id} rascunho id="" inicio={{ vitrine: conta.vitrine.id, assistente }} editar={false} fotosIniciais={[]}
          minimo={minimo ?? 0} maximo={Math.min(maximo ?? 12, 12)} podeEditarComAki={conta.vitrine.tipo === "loja" && !conta.ajudante} />
      </CorpoPasso>
    );
  }

  const exibidos = rascunhos.slice(0, 5);
  const [minimoFotos, categorias] = await Promise.all([
    lerConfigNumero("anuncio.fotos_minimo", conta.vitrine.microrregiao_id),
    Promise.all(exibidos.map((r) => r.categoria_id ? categoriaPorId(r.categoria_id).catch(() => null) : null)),
  ]);

  // Com um só rascunho, abre direto no passo em que a pessoa parou. `lista=1` é o caminho de quem
  // voltou do passo ou pediu um anúncio novo: aí a lista aparece, com o botão de começar outro.
  if (rascunhos.length === 1 && !assistente && params.lista !== "1") {
    const unico = rascunhos[0];
    redirect(urlPasso(etapaAnuncio(unico, minimoFotos ?? 0, categorias[0]?.categoria.campos, categorias[0]?.filhas.length === 0), unico.id, false, false, assistente));
  }

  return (
    <main className="@container/anunciar mx-auto flex w-full max-w-xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-7">
      {seletor}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-titulo font-semibold text-beringela">Seus rascunhos</h1>
        <BotaoNovoRascunho assistente={assistente} variante="secundario" texto={assistente ? "Criar novo anúncio" : "Novo anúncio"} />
      </div>
      {retomar}
      <ul className="flex flex-col gap-2 md:gap-3">
        {exibidos.map((r, i) => {
          const passo = etapaAnuncio(r, minimoFotos ?? 0, categorias[i]?.categoria.campos, categorias[i]?.filhas.length === 0);
          return (
            <li key={r.id}>
              <Link
                href={urlPasso(passo, r.id, false, false, assistente)}
                className="flex min-h-toque items-center gap-2 rounded-card border border-borda bg-cartao p-2 hover:bg-fundo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro sm:gap-3 @max-3xs/anunciar:flex-wrap @max-3xs/anunciar:justify-between"
              >
                <span className="relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-campo bg-borda text-texto-suave sm:size-14">
                  {r.fotos[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element -- miniatura simples do Storage
                    <img src={r.fotos[0]} alt="" width={64} height={64} className="absolute inset-0 size-full object-cover" />
                  ) : (
                    <ImageOff className="size-6" aria-hidden />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col @max-3xs/anunciar:order-last @max-3xs/anunciar:basis-full">
                  <span className="line-clamp-2 text-sm font-semibold [overflow-wrap:anywhere] md:text-base @max-3xs/anunciar:line-clamp-none">{formatarNome(r.titulo) || "Anúncio sem título"}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-legenda text-texto-suave md:text-sm">
                    <span className="font-semibold text-laranja-escuro">{assistente ? "Continuar anúncio" : "Continuar"} · {PASSOS[numeroPasso(passo) - 1].titulo}</span>
                    <span>Editado {tempoRelativo(r.atualizado_em)}</span>
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-laranja-escuro" aria-hidden />
              </Link>
            </li>
          );
        })}
      </ul>
      {rascunhos.length > exibidos.length && <Botao href="/minha-conta/anuncios?aba=rascunhos" variante="texto" tamanho="toque">Ver todos os rascunhos</Botao>}
    </main>
  );
}
