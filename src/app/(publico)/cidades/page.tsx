import { ChevronLeft } from "lucide-react";
import { listarCidadesAtivas, regiaoAtual } from "@/lib/dados/regiao";
import { seguro } from "@/lib/dados/seguro";
import { opcoesCidade, retornoCidade } from "@/lib/cidades";
import { Alert } from "@/components/ui/alert";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { ListaCidades } from "./lista-cidades";

export const metadata = { title: "Escolher cidade ou região" };

export default async function Cidades({ searchParams }: { searchParams: Promise<{ erro?: string; voltar?: string | string[] }> }) {
  const { erro, voltar } = await searchParams;
  const [cidades, regiao] = await Promise.all([
    // Após uma recusa, não ofereça de novo a cidade inativa do cache de navegação.
    seguro(() => listarCidadesAtivas(erro === "1" ? undefined : "menu"), null),
    seguro(regiaoAtual, null),
  ]);
  const destino = retornoCidade(typeof voltar === "string" ? voltar : undefined, "voltar");

  return (
    <main data-comprador className="mx-auto flex w-full max-w-3xl flex-col gap-2 px-3 py-2 md:gap-3 md:px-4 md:py-4">
      <header className="flex items-center gap-2">
        <Botao href={destino} variante="texto" tamanho="toque" className="gap-0 px-2 md:gap-2" icone={<ChevronLeft />}>
          <span className="sr-only md:not-sr-only">{destino === "/" ? "Voltar ao início" : "Voltar"}</span>
        </Botao>
        <h1 className="text-titulo font-semibold text-beringela">Escolher cidade ou região</h1>
      </header>
      {cidades?.length ? (
        <>
          {erro && <Alert variant="destructive">{erro === "troca"
            ? "Não foi possível trocar de local. Tente de novo."
            : "Esse local não está disponível. Escolha outro."}</Alert>}
          <ListaCidades {...opcoesCidade(cidades, regiao)} voltar={destino} />
        </>
      ) : (
        <Vazio titulo={cidades ? "Nenhuma cidade disponível" : "Não foi possível carregar as cidades"}>
          <form action="/cidades" method="get">
            {destino !== "/" && <input type="hidden" name="voltar" value={destino} />}
            <Botao type="submit" variante="secundario" tamanho="toque">Tentar novamente</Botao>
          </form>
        </Vazio>
      )}
    </main>
  );
}
