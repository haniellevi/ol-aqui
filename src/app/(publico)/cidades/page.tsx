import { ChevronLeft } from "lucide-react";
import { listarCidadesAtivas, regiaoAtual } from "@/lib/dados/regiao";
import { escolherCidade } from "./actions";
import { Botao } from "@/components/ui/botao";
import { Seletor } from "@/components/conta/seletor";
import { Vazio } from "@/components/ui/vazio";

export const metadata = { title: "Escolher cidade" };

export default async function Cidades({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const [cidades, regiao, { erro }] = await Promise.all([listarCidadesAtivas("menu"), regiaoAtual(), searchParams]);
  const local = regiao?.cidade ?? regiao?.cidadeSede;
  const atual = cidades.find((c) => c.nome === local && c.microrregiao_id === regiao?.id);

  return (
    <main data-comprador className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 py-2 md:gap-3 md:py-4">
      <header className="flex items-center gap-2">
        <Botao href="/" variante="texto" tamanho="toque" className="gap-0 px-2 md:gap-2" icone={<ChevronLeft />}>
          <span className="sr-only md:not-sr-only">Voltar ao início</span>
        </Botao>
        <h1 className="text-titulo font-semibold text-beringela">Escolher cidade</h1>
      </header>
      {cidades.length > 0 ? (
        <form action={escolherCidade} className="flex flex-col gap-2 rounded-card border border-borda bg-cartao p-3 sm:gap-3 sm:p-4">
          <Seletor id="cidade" name="cidade" rotulo="Cidade para ver anúncios da região" tamanho="toque" required defaultValue={erro ? "" : atual?.id ?? ""}
            erro={erro ? "Escolha uma cidade disponível." : undefined}>
            <option value="">Escolha a cidade</option>
            {cidades.map((c) => <option key={c.id} value={c.id}>{c.nome} ({c.uf}){c.id === atual?.id ? " · Atual" : ""}</option>)}
          </Seletor>
          <Botao type="submit" tamanho="acao" larguraTotal>Usar esta cidade</Botao>
        </form>
      ) : (
        <Vazio titulo="Nenhuma cidade disponível">
          <Botao href="/cidades" tamanho="acao">Tentar novamente</Botao>
        </Vazio>
      )}
    </main>
  );
}
