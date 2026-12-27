import type { Metadata } from "next";
import { Bell, ChevronDown, ChevronRight, Download, KeyRound } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { seguro } from "@/lib/dados/seguro";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { classesBotao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { ExcluirConta } from "@/components/conta/excluir-conta";
import { ApagarConversasAki } from "@/components/aki/apagar-conversas";
import { BotaoPreferencias } from "@/components/paginas/rastreio-visitas";
import { LINK_AVISOS, LINK_CONFIGURACOES, linkDocumentoLegal } from "@/lib/rotas";
import { NOME_DOCUMENTO, type TipoDocumento } from "@/lib/tipos-paginas";

const dataCurta = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Fortaleza" });
export const metadata: Metadata = { title: "Configurações e privacidade" };

const ajustes = [
  { href: "/minha-conta/dados/foto?origem=configuracoes", nome: "Dados de acesso", Icone: KeyRound },
  { href: `${LINK_AVISOS}?preferencias=1&origem=configuracoes`, nome: "Preferências de avisos", Icone: Bell },
];

export default async function PaginaPrivacidade() {
  // O layout já lê a conta com a mesma chave. Nunca consultar dados de uma conta desconhecida.
  const conta = await meuPerfilEVitrine(true);
  const vitrineId = conta?.vitrine?.id;
  const [conversas, aceites, temPagamentos] = conta ? await Promise.all([
    seguro(async () => {
      const db = await createClient();
      const { count, error } = await db.from("robo_conversas").select("id", { count: "exact", head: true }).eq("usuario_id", conta.perfil.id);
      return error ? null : count;
    }, null),
    seguro(async () => {
      const db = await createClient();
      const { data, error } = await db.from("aceites")
        .select("tipo, versao, aceito_em")
        .eq("usuario_id", conta.perfil.id)
        .order("versao", { ascending: false })
        .limit(50);
      return error ? null : data as { tipo: TipoDocumento; versao: number; aceito_em: string }[] | null;
    }, null),
    vitrineId ? seguro(async () => {
      const db = await createClient();
      const { data, error } = await db.from("pagamentos").select("id").eq("vitrine_id", vitrineId).limit(1);
      return error || !data ? null : data.length > 0;
    }, null) : false,
  ]) : [null, null, null];

  return (
    <PaginaConta larga compacta>
      <TopoConta compacto titulo="Configurações e privacidade" />
      {(conversas === null || !aceites || temPagamentos === null) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-perigo">
          Algumas informações não carregaram.
          <a href={LINK_CONFIGURACOES} className={classesBotao("texto", false, "px-1", "toque")}>Tentar de novo</a>
        </div>
      )}
      <div className="grid min-w-0 items-start gap-3 [overflow-wrap:anywhere] md:grid-cols-2 md:gap-5">
        <div className="flex min-w-0 flex-col gap-3">
          <nav aria-label="Ajustes da conta" className="flex flex-col gap-2 rounded-card bg-cartao p-1 ring-1 ring-borda">
            {ajustes.map(({ href, nome, Icone }) => (
              <a key={href} href={href} className="flex min-h-toque items-center gap-2 rounded-campo px-2 text-base font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                <Icone className="size-5 shrink-0 text-laranja-escuro @max-2xs/conta:hidden" aria-hidden />
                <span className="min-w-0 flex-1">{nome}</span>
                <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden />
              </a>
            ))}
          </nav>
          <section aria-labelledby="privacidade" className="flex flex-col gap-2">
            <h2 id="privacidade" className="text-lg font-semibold text-beringela">Privacidade</h2>
            <div className="flex flex-col items-start gap-2 rounded-card bg-cartao p-1 ring-1 ring-borda">
              <BotaoPreferencias conta />
              <details className="group w-full">
                <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo px-2 text-base font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                  Termos e políticas
                  <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
                </summary>
                <ul className="mt-2 flex flex-col gap-2">
                  {(["termos", "privacidade"] as const).map((tipo) => {
                    const ultimo = aceites?.find((item) => item.tipo === tipo);
                    return (
                      <li key={tipo}>
                        <a href={linkDocumentoLegal(tipo, ultimo?.versao)} className="flex min-h-toque flex-col justify-center rounded-campo px-2 text-base font-semibold text-laranja-escuro underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                          {NOME_DOCUMENTO[tipo]}
                          <span className="text-legenda font-normal text-texto-suave">
                            {ultimo ? `Versão ${ultimo.versao}, aceita em ${dataCurta.format(new Date(ultimo.aceito_em))}` : aceites ? "Ainda não aceitou" : "Histórico indisponível"}
                          </span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </details>
            </div>
          </section>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <section aria-labelledby="copia" className="flex flex-col gap-2">
            <h2 id="copia" className="text-lg font-semibold text-beringela">Seus dados</h2>
            <Card size="sm" className="gap-2 px-3">
              <p className="text-sm text-texto-suave">Cópia do perfil, loja, anúncios, favoritos, pedidos do Radar, conversas com a Lia e conversas com lojas.</p>
              <a href="/minha-conta/privacidade/baixar" download className={classesBotao("secundario", true, "px-2", "toque")}>
                <Download className="size-5 shrink-0" aria-hidden />
                <span>Baixar meus dados</span>
              </a>
            </Card>
          </section>
          {conversas !== null && (conversas > 0 ? (
            <details className="group rounded-card bg-cartao px-3 py-2 ring-1 ring-borda">
              <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo text-base font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                <span>
                  Conversas com a Lia
                  <span className="block text-legenda font-normal text-texto-suave">
                    {conversas === 1 ? "1 conversa guardada" : `${conversas} conversas guardadas`}
                  </span>
                </span>
                <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
              </summary>
              <div className="mt-2"><ApagarConversasAki /></div>
            </details>
          ) : (
            <p className="px-1 text-sm text-texto-suave">Nenhuma conversa guardada com a Lia.</p>
          ))}
          {conta && (
            <section aria-label="Exclusão da conta" className="flex min-w-0 flex-col items-start border-t border-borda pt-2">
              <ExcluirConta temPagamentos={temPagamentos !== false} />
            </section>
          )}
        </div>
      </div>
    </PaginaConta>
  );
}
