import type { Metadata } from "next";
import { Bell, Check, ChevronDown, Radar } from "lucide-react";
import { Botao, classesBotao } from "@/components/ui/botao";
import { classesChip } from "@/components/ui/chip";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Vazio } from "@/components/ui/vazio";
import { Aviso } from "@/components/conta/aviso";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { LinhaAviso, MarcarAvisos, PreferenciaAvisoBotao } from "@/components/conta/botoes-aviso";
import { AtualizarRadar } from "@/components/radar/atualizar-radar";
import { AVISOS_POR_PAGINA, avisosNaoLidos, minhaPreferenciaWhatsappRadar, minhasNotificacoes, minhasPreferenciasAvisos } from "@/lib/dados/radar";
import { PreferenciaWhatsappRadarBotao } from "@/components/conta/preferencia-whatsapp-radar";
import { LINK_AVISOS, LINK_CONFIGURACOES, LINK_RADAR } from "@/lib/rotas";

export const metadata: Metadata = { title: "Notificações" };
export const dynamic = "force-dynamic";

type Busca = { pagina?: string; filtro?: string; preferencias?: string; origem?: string };

export default async function PaginaNotificacoes({ searchParams }: { searchParams: Promise<Busca> }) {
  const busca = await searchParams;
  const pagina = typeof busca.pagina === "string" && /^\d{1,5}$/.test(busca.pagina) ? Math.max(1, Math.min(10000, Number(busca.pagina))) : 1;
  const somenteNaoLidas = busca.filtro === "nao-lidas";
  function linkPagina(n: number, preferencias = false) {
    const params = new URLSearchParams();
    if (n > 1) params.set("pagina", String(n));
    if (somenteNaoLidas) params.set("filtro", "nao-lidas");
    if (preferencias) params.set("preferencias", "1");
    return params.size ? `${LINK_AVISOS}?${params}` : LINK_AVISOS;
  }

  if (busca.preferencias === "1") return preferenciasDeAvisos(busca.origem === "configuracoes" ? LINK_CONFIGURACOES : linkPagina(pagina));

  // A lista filtrada já traz o total de não lidas, inclusive nas outras páginas.
  const [dados, contagem] = await Promise.all([
    minhasNotificacoes(pagina, somenteNaoLidas).catch(() => null),
    somenteNaoLidas ? null : avisosNaoLidos().catch(() => null),
  ]);
  const naoLidos = somenteNaoLidas ? dados?.total ?? null : contagem;
  const totalPaginas = dados ? Math.max(1, Math.ceil(dados.total / AVISOS_POR_PAGINA)) : 1;
  const voltar = pagina > 1 || somenteNaoLidas;

  return <PaginaConta>
    <TopoConta titulo="Notificações" acao={
      <div className="flex max-w-full flex-wrap items-center gap-2">
        {/* Navegação direta como na volta, inclusive durante a troca do filtro. */}
        <a href={linkPagina(pagina, true)} className={classesBotao("texto", false, "px-1", "toque")}>Preferências</a>
        <AtualizarRadar tamanho="toque" className="max-w-full px-2" />
      </div>
    } />
    <section className="flex min-w-0 flex-col gap-2" aria-label="Seus avisos">
      {(voltar || dados?.total !== 0 || !!naoLidos) && <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="flex min-w-0 flex-wrap gap-2" aria-label="Filtrar notificações">
          <a href={LINK_AVISOS} className={classesChip(!somenteNaoLidas, "", "toque")} aria-current={!somenteNaoLidas ? "page" : undefined}>
            {!somenteNaoLidas && <Check className="size-4 shrink-0" aria-hidden />}
            Todas
          </a>
          <a href={`${LINK_AVISOS}?filtro=nao-lidas`} className={classesChip(somenteNaoLidas, "", "toque")} aria-current={somenteNaoLidas ? "page" : undefined}>
            {somenteNaoLidas && <Check className="size-4 shrink-0" aria-hidden />}
            <span className="min-w-0 [overflow-wrap:anywhere]">Não lidas{naoLidos !== null ? ` (${naoLidos})` : ""}</span>
          </a>
        </nav>
        <MarcarAvisos desabilitado={!naoLidos} />
      </div>}
      {dados && naoLidos === null && <Aviso tipo="erro">Não foi possível contar os avisos. Toque em Atualizar.</Aviso>}
      {!dados ? <Aviso tipo="erro">Não conseguimos carregar seus avisos. Toque em Atualizar.</Aviso> : dados.avisos.length === 0 ? (
        <Vazio titulo={pagina > 1 ? "Nenhum aviso nesta página" : somenteNaoLidas ? "Tudo lido" : "Nenhum aviso por enquanto"} icone={<Bell />}
          texto={voltar ? undefined : "As propostas e novidades do Radar aparecem aqui."} className="gap-2 p-3">
          {voltar ? (
            <a href={LINK_AVISOS} className={classesBotao("primario", true, "", "acao")}><Bell className="size-4" aria-hidden />Ver todos os avisos</a>
          ) : (
            <Botao href={LINK_RADAR} tamanho="acao" larguraTotal icone={<Radar />}>Ir para o Radar</Botao>
          )}
        </Vazio>
      ) : <>
        <ul className="flex min-w-0 flex-col divide-y divide-borda overflow-hidden rounded-card border border-borda bg-cartao">
          {dados.avisos.map((a) => <li key={a.id}><LinhaAviso aviso={a} /></li>)}
        </ul>
        {totalPaginas > 1 && <nav aria-label="Páginas de notificações" className="flex flex-wrap items-center justify-between gap-2">
          {pagina > 1 && <a href={linkPagina(pagina - 1)} className={classesBotao("secundario", false, "", "toque")}>Anterior</a>}
          <span className="text-sm text-texto-suave tabular-nums">Página {pagina} de {totalPaginas}</span>
          {pagina < totalPaginas && <a href={linkPagina(pagina + 1)} className={classesBotao("secundario", false, "", "toque")}>Próxima</a>}
        </nav>}
      </>}
    </section>
  </PaginaConta>;
}

async function preferenciasDeAvisos(voltar: string) {
  const [preferencias, whatsapp] = await Promise.allSettled([minhasPreferenciasAvisos(), minhaPreferenciaWhatsappRadar()]);
  return <PaginaConta compacta>
    <TopoConta compacto titulo="Preferências de avisos" voltar={voltar}
      textoVoltar={voltar === LINK_CONFIGURACOES ? "Configurações" : "Notificações"}
      acao={<AtualizarRadar tamanho="toque" className="max-w-full px-2" />} />
    <Tabs defaultValue="site" className="min-w-0 gap-3">
      <TabsList aria-label="Onde receber avisos" variant="line" className="w-full gap-2 p-0 @max-2xs/conta:flex-col">
        <TabsTrigger className="text-base font-semibold text-texto-suave data-active:text-beringela" value="site">Avisos no site</TabsTrigger>
        <TabsTrigger className="text-base font-semibold text-texto-suave data-active:text-beringela" value="whatsapp">Radar no WhatsApp</TabsTrigger>
      </TabsList>
      <TabsContent value="site" keepMounted className="min-w-0 space-y-2">
        {preferencias.status === "rejected" ? <Aviso tipo="erro">Não conseguimos carregar suas preferências. Toque em Atualizar.</Aviso> : preferencias.value.length === 0 ? <p className="text-sm text-texto-suave">Nenhuma preferência disponível no momento.</p> :
          <>
            <ul className="grid gap-2 @2xs/conta:grid-cols-2">{preferencias.value.map((p) => <li key={p.tipo} className="min-w-0"><PreferenciaAvisoBotao preferencia={p} /></li>)}</ul>
            <details className="group text-sm text-texto-suave">
              <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo font-semibold underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro"><ChevronDown className="size-4 group-open:rotate-180" aria-hidden />Sobre estes avisos</summary>
              <p className="mb-3">Desligar uma opção não apaga os avisos anteriores.</p>
              <dl className="space-y-3">{preferencias.value.filter((p) => p.explicacao).map((p) => <div key={p.tipo}>
                <dt className="font-semibold text-texto">{p.nome}</dt>
                <dd className="mt-1">{p.explicacao}</dd>
              </div>)}</dl>
            </details>
          </>}
      </TabsContent>
      <TabsContent value="whatsapp" keepMounted className="min-w-0">
        {whatsapp.status === "rejected" ? <Aviso tipo="erro">Não conseguimos carregar os avisos por WhatsApp. Toque em Atualizar.</Aviso> : (
          <PreferenciaWhatsappRadarBotao inicial={whatsapp.value} />
        )}
      </TabsContent>
    </Tabs>
  </PaginaConta>;
}
