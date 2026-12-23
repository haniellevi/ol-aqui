import { PropostasRetiraveisLoja } from "@/components/radar/propostas-retiraveis-loja";
import { responsaveisDasLojas } from "@/lib/dados/loja-ativa";
import { formatarNome } from "@/lib/formatar-nome";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/formato";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { Aviso } from "@/components/conta/aviso";
import { Badge } from "@/components/ui/badge";
import { MARCA_EQUIPE } from "@/lib/historico";
import { FormInformacoes, type DadosInformacoes } from "@/components/vitrine/form-informacoes";
import { FormConvidarGerente, FormRevogarGerente } from "../equipe";
import { salvarVitrineGerenciada } from "../actions";
import type { LojaDaConta } from "../page";

export const metadata: Metadata = { title: "Gerenciar loja" };
export const maxDuration = 60;
type DadosGerente = Omit<DadosInformacoes, "instagram" | "formas_pagamento">;
type Convite = { id: string; final_telefone: string; expira_em: string; gerente: string | null; e_equipe?: boolean };
const dataCurta = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function GerenciarLoja({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const db = await createClient();
  const { data, error } = await db.rpc("minhas_lojas");
  if (error) throw new Error("Não foi possível carregar suas lojas.");
  const loja = ((data ?? []) as LojaDaConta[]).find((v) => v.id === id);
  if (!loja) notFound();
  const voltar = "/minha-conta/lojas";

  if (!loja.dono) {
    const [{ data: dados, error: erroDados }, nomes] = await Promise.all([
      db.rpc("dados_loja_gerenciada", { p_loja: id }).maybeSingle<DadosGerente>(),
      responsaveisDasLojas(),
    ]);
    if (erroDados) throw new Error("Não foi possível carregar as informações da vitrine.");
    if (!dados) notFound();
    return (
      <PaginaConta>
        <TopoConta comLia titulo={formatarNome(loja.nome)} texto={`Você é gerente · Proprietário: ${nomes.get(id) ?? "nome indisponível"}`} voltar={voltar} textoVoltar="Minhas lojas" />
        <FormInformacoes key={id} vitrineId={id} dados={{ ...dados, instagram: null, formas_pagamento: [] }}
          formasDoPainel={[]} salvarComoGerente={salvarVitrineGerenciada.bind(null, id)} />
        <PropostasRetiraveisLoja loja={id} />
      </PaginaConta>
    );
  }

  const { data: equipe, error: erroEquipe } = await db.rpc("equipe_minha_loja", { p_loja: id });
  const convites = (equipe ?? []) as Convite[];
  return (
    <PaginaConta>
      <TopoConta comLia titulo={`Equipe de ${formatarNome(loja.nome)}`} voltar={voltar} textoVoltar="Minhas lojas"
        texto="Gerentes cuidam dos anúncios da loja (criar, editar, publicar, pausar e lixeira) e da Minha loja: capa, logo, cidade, endereço, horários, seções, produtos no topo e desempenho. Nome e WhatsApp da loja, acessos, plano, cobrança, Destacar, excluir a loja e o que usa IA ficam com o dono." />
      <FormConvidarGerente loja={id} />
      <PropostasRetiraveisLoja loja={id} />
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Gerentes e convites</h2>
        {erroEquipe ? <Aviso tipo="erro">Não foi possível carregar a equipe.</Aviso> : convites.length ? (
          <ul className="grid gap-2">
            {convites.map((c) => (
              <li key={c.id} className="rounded-card border border-borda bg-cartao p-4 @max-3xs/conta:px-2">
                <p className="flex flex-wrap items-center gap-2 font-semibold break-words">
                  {c.gerente ?? `WhatsApp final ${c.final_telefone}`}
                  {c.e_equipe && <Badge variant="secondary">{MARCA_EQUIPE}</Badge>}
                </p>
                <p className="text-sm text-texto-suave">{c.gerente ? "Gerente ativo" : `Convite pendente até ${dataCurta.format(new Date(c.expira_em))}`}</p>
                <FormRevogarGerente loja={id} convite={c.id} aceito={c.gerente !== null} />
              </li>
            ))}
          </ul>
        ) : <p className="text-texto-suave">Sua loja ainda não tem gerentes ou convites pendentes.</p>}
      </section>
    </PaginaConta>
  );
}
