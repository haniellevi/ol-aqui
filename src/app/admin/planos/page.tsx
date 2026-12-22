import { Check, ChevronDown, Layers, Plus, Settings2, Ticket } from "lucide-react";
import { exigirAdmin, eSuperAdmin } from "@/lib/admin/auth";
import { reais } from "@/lib/admin/formato";
import { diaLimiteCupom } from "@/lib/cupons";
import { Aviso, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { classesBotao } from "@/components/ui/botao";
import { classesChip } from "@/components/ui/chip";
import { Vazio } from "@/components/ui/vazio";
import { FormPlano, type Plano } from "./form-plano";
import { FormVoucher, type CampanhaVoucher } from "./vouchers";
import { FormPromocional } from "./promocional";
import { GratuidadeLojas } from "./gratuidade";
import { hojeFortaleza } from "@/lib/admin/relatorios";

export const metadata = { title: "Planos e preços" };
const planosUrl = "/admin/planos";
const cuponsUrl = `${planosUrl}?aba=cupons`;
const gratuidadeUrl = `${planosUrl}?aba=gratuidade`;

function Editor({ resumo, children }: { resumo: React.ReactNode; children: React.ReactNode }) {
  return (
    <details className="group/editor @container/painel min-w-0 rounded-card border border-borda bg-cartao">
      <summary className="flex min-h-toque cursor-pointer list-none flex-wrap items-center justify-end gap-x-2 rounded-card px-3 py-2 text-sm text-beringela hover:bg-selecao @max-3xs/painel:px-1 [&::-webkit-details-marker]:hidden">
        <span className="grid min-w-0 flex-1 gap-1 [overflow-wrap:anywhere] @max-3xs/painel:has-[[data-slot=badge]]:basis-full">{resumo}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 group-open/editor:rotate-180" />
      </summary>
      <div className="border-t border-borda p-3">{children}</div>
    </details>
  );
}

function Falha({ recurso }: { recurso: "planos" | "cupons" | "recursos dos cupons" }) {
  return (
    <Aviso tipo="erro">
      Não foi possível carregar os {recurso}.
      <a className={classesBotao("texto", false, "", "toque")} href={recurso === "planos" ? planosUrl : cuponsUrl}>Tentar novamente</a>
    </Aviso>
  );
}

function Planos({ planos }: { planos: Plano[] }) {
  return (
    <>
      <Editor resumo={<span className="flex items-center gap-2 font-semibold"><Plus aria-hidden className="size-4 shrink-0" />Novo plano</span>}>
        <FormPlano />
      </Editor>
      {!planos.length && <Vazio icone={<Layers />} titulo="Nenhum plano cadastrado" texto="Abra Novo plano para cadastrar o primeiro." />}
      {planos.map((p) => (
        <Editor key={p.codigo} resumo={
          <>
            <span className="flex flex-wrap items-baseline justify-between gap-x-2 font-semibold tabular-nums">
              <span>{p.nome}</span>
              <span>
                {p.preco_centavos ? reais(p.preco_centavos) : "Grátis"}
                {p.preco_centavos > 0 && <span className="text-legenda font-normal text-texto-suave"> / {p.periodo_dias} {p.periodo_dias === 1 ? "dia" : "dias"}</span>}
              </span>
            </span>
            <span className="text-legenda text-texto-suave">
              {{ pf: "Pessoa física", pj: "Loja", todos: "Todos" }[p.publico]} · {p.limite_anuncios == null ? "Anúncios ilimitados" : `${p.limite_anuncios} ${p.limite_anuncios === 1 ? "anúncio" : "anúncios"}`} · {p.acesso_radar ? "Com Radar" : "Sem Radar"}
            </span>
            {(p.e_teste || !p.ativo || p.recomendado) && <span className="flex flex-wrap gap-1">
              {p.e_teste && <Badge variant="warning">Teste grátis</Badge>}
              {!p.ativo && <Badge variant="secondary">Inativo</Badge>}
              {p.recomendado && <Badge>Recomendado</Badge>}
            </span>}
          </>
        }>
          <FormPlano plano={p} />
        </Editor>
      ))}
    </>
  );
}

function Cupons({ campanhas, promocional, falha }: { campanhas: CampanhaVoucher[]; promocional?: Plano; falha: boolean }) {
  const agora = Date.now();
  return (
    <>
      <Editor resumo={<span className="flex items-center gap-2 font-semibold"><Plus aria-hidden className="size-4 shrink-0" />Novo cupom</span>}>
        <FormVoucher />
      </Editor>
      {promocional && <Editor resumo={<span className="flex items-center gap-2 font-semibold"><Settings2 aria-hidden className="size-4 shrink-0" />Recursos de todos os cupons</span>}>
        <FormPromocional plano={promocional} />
      </Editor>}
      {falha ? <Falha recurso="cupons" /> : !campanhas.length && <Vazio icone={<Ticket />} titulo="Nenhum cupom cadastrado" texto="Abra Novo cupom para criar o primeiro." />}
      {campanhas.map((c) => {
        const vencido = c.valido_ate && Date.parse(c.valido_ate) <= agora;
        const dia = diaLimiteCupom(c.valido_ate).split("-").reverse().join("/");
        return (
          <Editor key={c.id} resumo={
            <>
              <span className="flex flex-wrap items-center justify-between gap-1 font-semibold">
                {c.codigo}
                {!c.ativo ? <Badge variant="secondary">Inativo</Badge> : vencido ? <Badge variant="warning">Vencido</Badge> : <Badge variant="success">Ativo</Badge>}
              </span>
              <span className="text-legenda text-texto-suave">
                {c.duracao_dias} {c.duracao_dias === 1 ? "dia" : "dias"} de acesso · {dia ? `${vencido ? "Venceu em" : "Ativar até"} ${dia}` : "Sem vencimento"}
              </span>
            </>
          }>
            <FormVoucher campanha={c} />
          </Editor>
        );
      })}
    </>
  );
}

export default async function PlanosPage({ searchParams }: { searchParams: Promise<{ aba?: string | string[] }> }) {
  const [{ supabase }, filtros] = await Promise.all([exigirAdmin(), searchParams]);
  const querCupons = filtros?.aba === "cupons";
  const querGratuidade = filtros?.aba === "gratuidade";
  const permissao = eSuperAdmin(supabase);
  // Inicie as campanhas assim que a permissão chegar, sem esperar a consulta dos planos.
  const [master, { data, error }, consulta, regional] = await Promise.all([
    permissao,
    supabase.from("planos").select("*").order("ordem"),
    querCupons ? permissao.then(autorizado => autorizado
      ? supabase.from("voucher_campanhas").select("id,codigo,valido_ate,duracao_dias,ativo").order("criado_em", { ascending: false })
      : null) : null,
    querGratuidade ? permissao.then(autorizado => autorizado ? Promise.all([
      supabase.from("microrregioes").select("id,nome,ativa").order("nome"),
      supabase.from("campanhas_gratuidade").select("microrregiao_id,inicio,fim,ativa,plano_codigo"),
    ]) : null) : null,
  ]);
  const linhas = (data ?? []) as Plano[];
  const cupons = master && querCupons;
  const planos = !cupons && !regional;

  return (
    <>
      <Titulo>{regional ? "Gratuidade por região" : cupons ? "Cupons promocionais" : "Planos e preços"}</Titulo>
      {master && <nav aria-label="Planos e cupons" className="mb-2 flex flex-wrap gap-2">
        <a href={planosUrl} className={classesChip(planos, "", "toque")} aria-current={planos ? "page" : undefined}>
          {planos && <Check aria-hidden className="size-4" />}Planos
        </a>
        <a href={cuponsUrl} className={classesChip(cupons, "", "toque")} aria-current={cupons ? "page" : undefined}>
          {cupons && <Check aria-hidden className="size-4" />}Cupons
        </a>
        <a href={gratuidadeUrl} className={classesChip(!!regional, "", "toque")} aria-current={regional ? "page" : undefined}>
          {regional && <Check aria-hidden className="size-4" />}Gratuidade
        </a>
      </nav>}
      <div className="grid gap-2">
        {regional ? (
          error || regional.some(r => r.error) ? (
            <Aviso tipo="erro">Não foi possível consultar a gratuidade. <a href={gratuidadeUrl} className={classesBotao("texto", false, "", "toque")}>Tentar novamente</a></Aviso>
          ) : <GratuidadeLojas
            hoje={hojeFortaleza()}
            regioes={regional[0].data ?? []}
            campanhas={regional[1].data ?? []}
            planos={linhas.filter(p => p.ativo && p.publico !== "pf" && !p.e_teste && p.preco_centavos > 0 &&
              p.acesso_radar && p.propostas_radar_mes !== 0 && p.limite_anuncios !== 0).map(({ codigo, nome }) => ({ codigo, nome }))}
          />
        ) : cupons ? (
          <>
            <p className="text-sm text-texto-suave">Alterar a duração ou desativar o cupom mantém os prazos de quem já ativou.</p>
            {error && <Falha recurso="recursos dos cupons" />}
            <Cupons campanhas={consulta?.data ?? []} promocional={linhas.find(p => p.codigo === "promocional")} falha={!!consulta?.error} />
          </>
        ) : error ? <Falha recurso="planos" /> : (
          <>
            <p className="text-sm text-texto-suave">Mudanças nos planos comerciais valem para novas assinaturas.</p>
            <Planos planos={linhas.filter(p => p.codigo !== "promocional")} />
          </>
        )}
      </div>
    </>
  );
}
