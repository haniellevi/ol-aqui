import type { Metadata } from "next";
import { Voltar } from "@/components/ui/voltar";
import { LifeBuoy } from "lucide-react";
import { regiaoAtual } from "@/lib/dados/regiao";
import { ajudaCompleta, contatoEquipe, precosDestaqueAjuda } from "@/lib/dados/paginas";
import { resumoPremiado } from "@/lib/dados/premiado";
import { planosPublicos } from "@/lib/dados/vitrine-completa";
import { lugarDaRegiao } from "@/components/busca/parametros";
import { preco } from "@/lib/formato";
import { ASSUNTO_PREMIADO } from "@/lib/premiado/regras";
import { LINK_PLANOS, LINK_PRIVACIDADE, LINK_TERMOS } from "@/lib/rotas";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { ContatoSuporte } from "@/components/paginas/contato-suporte";
import { ListaAjuda } from "./lista-ajuda";

// T40 · Ajuda e dicas de segurança. Perguntas e categorias vêm do painel (tela 12, aba Ajuda);
// contato da equipe vem de Configurações > Geral; preços vêm de destaque_tipos e planos (nunca do texto).

export const metadata: Metadata = {
  title: "Ajuda e dicas de segurança",
  description: "Como não cair em golpe, como vender, como funciona o Radar, os destaques e os planos do Mercado da Região.",
  alternates: { canonical: "/ajuda" },
};

function dias(n: number | null) {
  if (!n) return "uma vez";
  return n === 1 ? "por 1 dia" : `por ${n} dias`;
}

export default async function PaginaAjuda() {
  const local = regiaoAtual();
  const [regiao, tudo, contato, destaques, planos, premiado] = await Promise.all([
    local,
    ajudaCompleta(),
    local.then((r) => contatoEquipe(r?.id ?? null)),
    local.then((r) => precosDestaqueAjuda(r?.id ?? null)),
    planosPublicos(),
    local.then((r) => (r ? resumoPremiado(r.id) : null)),
  ]);
  // Com o Mercado Premiado desligado na região, nada no site fala dele, nem a busca da Ajuda.
  const ajuda = premiado?.ligado ? tudo : {
    categorias: tudo.categorias.filter((c) => c.slug !== ASSUNTO_PREMIADO),
    perguntas: tudo.perguntas.filter((p) => p.categoria !== ASSUNTO_PREMIADO),
  };
  const lugar = lugarDaRegiao(regiao);
  const planosVenda = planos.filter((p) => !p.e_teste && p.preco_centavos > 0);

  const precosHoje =
    destaques.length > 0 || planosVenda.length > 0 ? (
      <div className="flex flex-col gap-2 border-t border-borda pt-3">
        {destaques.length > 0 && <>
          <h3 className="text-base font-semibold">Destaques em {lugar}</h3>
          <ul className="flex flex-col gap-2">
            {destaques.map((d) => (
              <li key={d.slug} className="flex flex-col">
                <span className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-base">
                  <strong className="font-semibold">{d.nome}</strong>
                  <span className="tabular-nums">{d.preco_centavos > 0 ? preco(d.preco_centavos) : "Grátis"} {dias(d.dias)}</span>
                </span>
                {d.descricao && <span className="text-sm text-texto-suave">{d.descricao}</span>}
              </li>
            ))}
          </ul>
        </>}
        {planosVenda.length > 0 && <>
          <h3 className="text-base font-semibold">Planos pagos</h3>
          <ul className="flex flex-col gap-2">
            {planosVenda.map((p) => (
              <li key={p.codigo} className="flex flex-wrap justify-between gap-x-2 gap-y-0.5 text-base">
                <strong className="font-semibold">{p.nome}</strong>
                <span className="tabular-nums">{preco(p.preco_centavos)} por {p.periodo_dias} dias</span>
              </li>
            ))}
          </ul>
        </>}
        <Botao href={LINK_PLANOS} variante="secundario" tamanho="toque">
          Ver planos e preços
        </Botao>
      </div>
    ) : null;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 pt-2 pb-1 [overflow-wrap:anywhere] md:gap-4 md:py-5">
      <header className="flex flex-wrap items-center gap-2">
        <Voltar compacto />
        <h1 className="text-titulo font-semibold text-beringela">Ajuda</h1>
        <a href="#titulo-contato" className={classesBotao("texto", false, "ml-auto max-w-full px-2", "toque")}>
          <LifeBuoy className="size-4 shrink-0" aria-hidden /> Falar com a equipe
        </a>
      </header>

      {ajuda.perguntas.length > 0 ? (
        <ListaAjuda categorias={ajuda.categorias} perguntas={ajuda.perguntas} extras={precosHoje ? { destaques: precosHoje } : {}} />
      ) : (
        <Vazio titulo="A Ajuda está indisponível" texto="Tente carregar as perguntas de novo ou fale com a equipe." icone={<LifeBuoy />}>
          <Botao href="/ajuda" variante="secundario" tamanho="toque">
            Tentar de novo
          </Botao>
        </Vazio>
      )}

      <ContatoSuporte contato={contato} naAjuda />

      <nav aria-label="Documentos" className="flex flex-wrap justify-center gap-2">
        <Botao href={LINK_TERMOS} variante="texto" tamanho="toque" className="max-w-full px-1">Termos de uso</Botao>
        <Botao href={LINK_PRIVACIDADE} variante="texto" tamanho="toque" className="max-w-full px-1">Política de privacidade</Botao>
      </nav>
    </main>
  );
}
