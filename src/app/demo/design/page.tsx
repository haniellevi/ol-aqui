import type { Metadata } from "next";
import { ehCenario, type Cenario } from "@/components/demo/design/dados";
import { TELAS, VARIANTES, acharVariante } from "@/components/demo/design/variantes";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";

export const metadata: Metadata = { title: "Bancada de design", robots: { index: false, follow: false } };

// Bancada de design: a mesma variante em celular, tablet e computador, lado a lado, com dados de
// exemplo (docs/design-novo-frontend/02-bancada.md). Página de conferência, sem dados reais.

const ESCALAS = [50, 75, 100] as const;
type Escala = (typeof ESCALAS)[number];
type Params = { variante?: string; cenario?: string; escala?: string };
type Escolha = { variante: string; cenario: Cenario; escala: Escala };

const CENARIOS: { chave: Cenario; nome: string }[] = [
  { chave: "cheio", nome: "Site cheio" },
  { chave: "vazio", nome: "Site vazio" },
];

function link(e: Escolha) {
  return `/demo/design?${new URLSearchParams({ variante: e.variante, cenario: e.cenario, escala: String(e.escala) })}`;
}

export default async function BancadaDesignPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const variante = acharVariante(params.variante) ?? VARIANTES[VARIANTES.length - 1];
  const escolha: Escolha = {
    variante: variante.slug,
    cenario: ehCenario(params.cenario) ? params.cenario : "cheio",
    escala: ESCALAS.find((e) => String(e) === params.escala) ?? 50,
  };
  const externa = variante.tipo === "externa";
  const endereco = externa ? variante.url : `/demo/design/${variante.slug}?cenario=${escolha.cenario}`;
  const fator = escolha.escala / 100;

  return (
    <main className="flex min-h-screen flex-col gap-4 bg-fundo px-4 py-4 text-texto">
      <header className="flex flex-col gap-1">
        <h1 className="text-titulo font-semibold text-beringela">Bancada de design</h1>
        <p className="text-base text-texto-suave">
          A mesma tela em celular, tablet e computador. Os dados são de exemplo: nenhum anúncio, loja ou pedido aqui é real.
        </p>
      </header>

      <div className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-3">
        <div role="group" aria-labelledby="bancada-variante" className="flex flex-wrap items-center gap-2">
          <h2 id="bancada-variante" className="w-20 text-rotulo font-semibold text-beringela">Variante</h2>
          {VARIANTES.map((v) => (
            <Chip key={v.slug} href={link({ ...escolha, variante: v.slug })} ativo={v.slug === variante.slug} scroll={false}>
              {v.nome}
            </Chip>
          ))}
        </div>

        <div role="group" aria-labelledby="bancada-cenario" className="flex flex-wrap items-center gap-2">
          <h2 id="bancada-cenario" className="w-20 text-rotulo font-semibold text-beringela">Cenário</h2>
          {externa ? (
            <p className="text-base text-texto-suave">O site no ar mostra o que existe lá agora; não tem cenário de exemplo.</p>
          ) : (
            CENARIOS.map((c) => (
              <Chip key={c.chave} href={link({ ...escolha, cenario: c.chave })} ativo={c.chave === escolha.cenario} scroll={false}>
                {c.nome}
              </Chip>
            ))
          )}
        </div>

        <div role="group" aria-labelledby="bancada-escala" className="flex flex-wrap items-center gap-2">
          <h2 id="bancada-escala" className="w-20 text-rotulo font-semibold text-beringela">Tamanho</h2>
          {ESCALAS.map((e) => (
            <Chip key={e} href={link({ ...escolha, escala: e })} ativo={e === escolha.escala} scroll={false}>
              {e === 100 ? "Tamanho real" : `${e}%`}
            </Chip>
          ))}
        </div>

        <p className="text-base">
          <span className="font-semibold text-beringela">{variante.nome}</span>
          <span className="text-texto-suave"> · {variante.origem} · </span>
          {variante.nota}
        </p>
      </div>

      <div className="flex items-start gap-6 overflow-x-auto pb-4">
        {TELAS.map((t) => (
          <figure key={t.chave} className="flex shrink-0 flex-col gap-2">
            <figcaption className="flex items-center justify-between gap-3">
              <span className="text-rotulo font-semibold text-beringela">
                {t.nome} · {t.largura} px
              </span>
              <Botao href={endereco} variante="texto" tamanho="pequeno" target="_blank" rel="noreferrer">
                Abrir sozinha
              </Botao>
            </figcaption>
            <div
              className="overflow-hidden rounded-card border border-borda-campo bg-cartao"
              style={{ width: t.largura * fator, height: t.altura * fator }}
            >
              <iframe
                src={endereco}
                title={`${variante.nome} em ${t.nome.toLowerCase()} (${t.largura} px)`}
                style={{ width: t.largura, height: t.altura, border: 0, transform: `scale(${fator})`, transformOrigin: "top left" }}
              />
            </div>
          </figure>
        ))}
      </div>
    </main>
  );
}
