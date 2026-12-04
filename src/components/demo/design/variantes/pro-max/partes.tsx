import type { FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { House, Plus, Radar, Search, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import type { AnuncioDemo, LojaDemo, PedidoDemo } from "@/components/demo/design/dados";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Card } from "@/components/ui/card";
import { cidadeUf, preco, quandoCard } from "@/lib/formato";
import { formatarNome } from "@/lib/formatar-nome";

// Partes de apresentação da variante Pro Max (sem estado: quem guarda o estado é pergunta.tsx).

const DESTINOS: { href: string; rotulo: string; Icone: LucideIcon }[] = [
  { href: "/", rotulo: "Início", Icone: House },
  { href: "/busca", rotulo: "Buscar", Icone: Search },
  { href: "/anunciar", rotulo: "Anunciar", Icone: Plus },
  { href: "/radar", rotulo: "Radar", Icone: Radar },
  { href: "/minha-conta", rotulo: "Conta", Icone: UserRound },
];

// Cabeçalho: no celular só a marca (a barra de baixo traz os destinos). A partir de 768 px os cinco
// destinos sobem para o topo, com ícone e nome. O destino atual leva fundo `selecao`, sublinhado e aria-current.
export function CabecalhoPro() {
  return (
    <header className="olaki-material sticky top-0 z-30 border-b border-borda">
      <div className="mx-auto flex h-13 max-w-6xl items-center gap-4 px-4 md:h-14 md:px-6">
        <Link
          href="/"
          aria-label="Mercado da Região, página inicial"
          className="flex h-controle shrink-0 items-center rounded-card focus-visible:outline-3 focus-visible:outline-laranja-escuro"
        >
          <Image src="/logo/mercado-da-regiao-marca.svg" alt="" width={179} height={36} priority className="h-8 w-auto" />
        </Link>
        <nav aria-label="Navegação principal" className="ml-auto hidden md:block">
          <ul className="flex items-center gap-1">
            {DESTINOS.map(({ href, rotulo, Icone }) => {
              const atual = href === "/";
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={atual ? "page" : undefined}
                    className={`inline-flex min-h-toque items-center gap-2 rounded-card px-3 text-base font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro ${atual ? "bg-selecao underline decoration-2 underline-offset-8" : ""}`}
                  >
                    <Icone className="size-5" aria-hidden />
                    {rotulo}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}

// Anúncio escolhido. No computador fica ao lado da lista; no celular e no tablet aparece em cima da lista.
export function DetalheAnuncio({
  anuncio: a,
  avisoZap,
  onZap,
  onFechar,
}: {
  anuncio: AnuncioDemo;
  avisoZap: boolean;
  onZap: () => void;
  onFechar?: () => void;
}) {
  const loja = a.vitrine_tipo === "loja";
  return (
    <Card className="gap-3 py-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-card bg-borda">
        {a.capa ? (
          <Image src={a.capa} alt={`Foto de ${formatarNome(a.titulo)}`} fill sizes="(min-width: 1024px) 24rem, 100vw" unoptimized className="object-cover" />
        ) : (
          <span className="grid h-full place-items-center text-texto-suave">Sem foto</span>
        )}
        {a.destaque && (
          <Badge variant="featured" className="absolute top-2 left-2">
            Patrocinado
          </Badge>
        )}
      </div>
      <div className="flex flex-col gap-2 px-3">
        <h2 className="text-titulo font-semibold text-texto [overflow-wrap:anywhere]">{formatarNome(a.titulo)}</h2>
        <p className="text-3xl font-bold text-beringela tabular-nums">{preco(a.preco_centavos)}</p>
        <p className="text-base text-texto-suave" suppressHydrationWarning>
          {cidadeUf(a.cidade, a.uf)} · {quandoCard(a.criado_em)}
        </p>
        <p className="flex items-start gap-1 text-base text-texto">
          {a.vitrine_selo && <ShieldCheck className="mt-0.5 size-4 shrink-0 text-verde-escuro" aria-hidden />}
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {loja ? formatarNome(a.vitrine_nome) : "Vendedor particular"}
            {a.vitrine_selo && <span className="block text-legenda text-texto-suave">Loja verificada</span>}
          </span>
        </p>
        <Botao variante="whatsapp" tamanho="acao" larguraTotal onClick={onZap}>
          Chamar no WhatsApp
        </Botao>
        {avisoZap && (
          <p role="status" className="rounded-campo bg-aviso-fundo p-3 text-base text-texto">
            Exemplo: aqui abriria o WhatsApp da loja. Nada foi enviado.
          </p>
        )}
        {onFechar && (
          <Botao variante="texto" tamanho="toque" onClick={onFechar} className="lg:hidden">
            Fechar anúncio
          </Botao>
        )}
      </div>
    </Card>
  );
}

// Saída quando a busca não acha nada: o pedido no Radar, com o texto já no campo.
// O botão é secundário de propósito: a barra de baixo do celular já tem o único botão laranja da tela.
export function BlocoRadar({
  intro,
  pedido,
  enviado,
  onPedido,
  onEnviar,
  onOutro,
}: {
  intro: string;
  pedido: string;
  enviado: boolean;
  onPedido: (valor: string) => void;
  onEnviar: (e: FormEvent<HTMLFormElement>) => void;
  onOutro: () => void;
}) {
  return (
    <section aria-labelledby="radar-titulo" className="flex flex-col gap-3">
      <h2 id="radar-titulo" className="text-lg font-semibold text-beringela">
        Peça no Radar
      </h2>
      <Card className="gap-3 py-4">
        <p className="px-4 text-base text-texto-suave">{intro}</p>
        {enviado ? (
          <div role="status" className="mx-4 flex flex-col gap-2 rounded-card bg-sucesso-fundo p-3">
            <p className="text-base font-semibold text-verde-escuro">Pedido de exemplo: nada foi enviado.</p>
            <p className="text-base text-texto">No site de verdade, este pedido vai para o Radar e as lojas da região respondem.</p>
            <Botao variante="secundario" tamanho="acao" larguraTotal onClick={onOutro}>
              Pedir outra coisa
            </Botao>
          </div>
        ) : (
          <form onSubmit={onEnviar} className="flex flex-col gap-3 px-4">
            <Campo
              rotulo="Seu pedido"
              name="pedido"
              value={pedido}
              onChange={(e) => onPedido(e.target.value)}
              dica="Pode mudar o texto antes de pedir."
              autoComplete="off"
              maxLength={120}
            />
            <Botao type="submit" variante="secundario" tamanho="acao" larguraTotal disabled={!pedido.trim()}>
              Pedir no Radar
            </Botao>
          </form>
        )}
      </Card>
    </section>
  );
}

export function BlocoLojas({ lojas }: { lojas: LojaDemo[] }) {
  const ordenadas = [...lojas].sort((a, b) => Number(b.patrocinada) - Number(a.patrocinada));
  return (
    <section aria-labelledby="lojas-titulo" className="flex flex-col gap-3">
      <h2 id="lojas-titulo" className="text-lg font-semibold text-beringela">
        Lojas da região
      </h2>
      <ul className="grid gap-3 md:grid-cols-2">
        {ordenadas.map((l) => (
          <li key={l.slug}>
            <Card className="h-full gap-1 py-3">
              <div className="flex flex-wrap items-center gap-2 px-4">
                <span className="text-base font-semibold text-beringela">{l.nome}</span>
                {l.patrocinada && <Badge variant="featured">Patrocinado</Badge>}
              </div>
              <p className="px-4 text-base text-texto-suave">
                {l.ramo} · {cidadeUf(l.cidade, l.uf)}
              </p>
              <p className="flex flex-wrap items-center gap-x-3 px-4 text-legenda text-texto-suave">
                {l.verificada && (
                  <span className="inline-flex items-center gap-1 text-texto">
                    <ShieldCheck className="size-4 text-verde-escuro" aria-hidden />
                    Loja verificada
                  </span>
                )}
                <span className="tabular-nums">{l.anuncios} anúncios</span>
              </p>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BlocoPedidos({ pedidos }: { pedidos: PedidoDemo[] }) {
  return (
    <section aria-labelledby="pedidos-titulo" className="flex flex-col gap-3">
      <h2 id="pedidos-titulo" className="text-lg font-semibold text-beringela">
        Pedidos no Radar
      </h2>
      <p className="text-base text-texto-suave">Pedidos de quem procura. As lojas da região respondem com propostas.</p>
      <ul className="grid gap-3 md:grid-cols-3">
        {pedidos.map((p) => (
          <li key={p.id}>
            <Card className="h-full gap-1 py-3">
              <span className="px-4 text-base font-semibold text-beringela">{p.titulo}</span>
              <span className="px-4 text-lg font-bold text-texto tabular-nums">{p.valor}</span>
              <span className="px-4 text-base text-texto-suave">
                {cidadeUf(p.cidade, p.uf)} · há {p.haHoras} h
              </span>
              <span className="px-4 text-legenda text-texto-suave tabular-nums">
                {p.propostas === 0 ? "Sem proposta ainda" : `${p.propostas} ${p.propostas === 1 ? "proposta" : "propostas"}`}
              </span>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
