import { redirect } from "next/navigation";
import { exigirEquipe } from "@/lib/admin/equipe";
import { primeiraTela } from "@/lib/tipos-equipe";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Titulo } from "@/components/admin/ui";
import { Estatisticas, type ParametrosEstatisticas } from "./estatisticas";
import { hojeFortaleza } from "@/lib/admin/relatorios";
import { lerLancamento, lerLinhaPartida, periodoLancamento } from "@/lib/admin/lancamento";
import { PainelLancamento } from "./painel-lancamento";

export const metadata = { title: "Resultados" };

export default async function ResultadosPage({ searchParams }: { searchParams: Promise<ParametrosEstatisticas> }) {
  const { supabase, papel } = await exigirEquipe();
  if (papel !== "administrador") redirect(primeiraTela(papel));
  const params = await searchParams;
  // Endereços antigos com filtro mensal/anual continuam abrindo o histórico.
  const historico = params.visao === "historico" || !!params.periodo || !!params.ano || !!params.mes || !!params.regiao;
  const hoje = hojeFortaleza();
  const periodo = periodoLancamento(params, hoje);
  const consultar = async (de: string, ate: string) => {
    try {
      const r = await supabase.rpc("admin_lancamento",{p_de:de,p_ate:ate});
      return r.error ? null : lerLancamento(r.data);
    } catch { return null; }
  };
  // Linha de partida: consulta própria. Se falhar, só o bloco novo mostra indisponível.
  const consultarPartida = async (de: string, ate: string) => {
    try {
      const r = await supabase.rpc("admin_linha_partida",{p_de:de,p_ate:ate});
      return r.error ? null : lerLinhaPartida(r.data);
    } catch { return null; }
  };
  // Só comparamos intervalos encerrados. Os três atalhos incluem hoje.
  const [atual, anterior, partida] = historico ? [null, null, null] : await Promise.all([
    consultar(periodo.de, periodo.ate),
    periodo.ate < hoje ? consultar(periodo.anteriorDe, periodo.anteriorAte) : null,
    consultarPartida(periodo.de, periodo.ate),
  ]);
  return <>
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <Titulo>{historico ? "Histórico de resultados" : "Resultados"}</Titulo>
      {historico
        ? <a href="/admin" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Voltar aos resultados</a>
        : <nav aria-label="Áreas de resultados" className="flex flex-wrap gap-2">
            <Botao href="/admin/funil" variante="texto" tamanho="toque" className="px-1 text-sm">Captação de lojas</Botao>
            <a href="/admin?visao=historico" className={classesBotao("texto", false, "px-1 text-sm", "toque")}>Histórico<span className="sr-only"> financeiro</span></a>
          </nav>}
    </div>
    {historico ? <Estatisticas supabase={supabase} params={params} /> : <PainelLancamento atual={atual} anterior={anterior} periodo={periodo} partida={partida}/>}
  </>;
}
