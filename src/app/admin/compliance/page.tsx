import { Scale } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { ipDoNavegador } from "@/lib/admin/equipe";
import { quando } from "@/lib/admin/formato";
import { buscarCompliance, dadosDaConta, lerConsulta, registrarEntrada } from "@/lib/dados/compliance";
import { emailsDaConta } from "@/lib/dados/equipe";
import { ehUuid } from "@/lib/formato";
import { LINK_ADMIN_COMPLIANCE } from "@/lib/rotas";
import type { ResultadoCompliance } from "@/lib/tipos-equipe";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { Vazio } from "@/components/ui/vazio";
import { DadosConta } from "./dados-conta";
import { FormAbrirConsulta, FormBusca, FormRelatorio } from "./formularios";
import { Resumo } from "@/components/ui/summary";
import { RevisaoRetencao, type Retencao } from "./retencoes";

export const metadata = { title: "Consultas e histórico" };
const registro = "Registramos os acessos com o motivo, a data, a hora e seu IP.";
const link = "inline-flex min-h-toque min-w-toque items-center text-sm font-semibold text-laranja-escuro underline underline-offset-4";
export const dynamic = "force-dynamic";

// Tela 8 · Compliance jurídico (só administrador). Para atender ordem judicial ou pedido da polícia
// (Marco Civil da Internet, art. 15: registros de acesso guardados por 6 meses).
// Cada entrada na tela, busca, conta aberta e relatório fica gravado no banco com motivo, IP e data.
// O motivo nunca vai no endereço: só o id da consulta (?c=), que vale por alguns minutos e só para quem abriu.

type Params = Promise<Record<string, string | string[] | undefined>>;
const um = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const USUARIO = /^user_[A-Za-z0-9]+$/;

const NOME_TIPO: Record<ResultadoCompliance["tipo"], string> = {
  conta: "Conta",
  conta_apagada: "Usuário excluído",
  anuncio: "Anúncio",
  anuncio_apagado: "Anúncio apagado",
};

export default async function CompliancePage({ searchParams }: { searchParams: Params }) {
  const { supabase, userId } = await exigirAdmin();
  const sp = await searchParams;
  const ip = await ipDoNavegador();
  const idConsulta = ehUuid(um(sp.c)) ? um(sp.c) : null;
  const termo = um(sp.q).trim().slice(0, 120);
  const conta = USUARIO.test(um(sp.conta)) ? um(sp.conta) : null;

  // Toda abertura da tela fica gravada, antes de qualquer dado.
  const gravou = await registrarEntrada(supabase, ip);
  if (!gravou) {
    return (
      <div className="space-y-2">
        <Titulo>{metadata.title}</Titulo>
        <Aviso tipo="erro">Não foi possível registrar o acesso. Nenhum dado foi exibido.</Aviso>
        <a href={LINK_ADMIN_COMPLIANCE} className={link}>Tentar novamente</a>
      </div>
    );
  }

  const consulta = idConsulta ? await lerConsulta(supabase, idConsulta, userId) : null;

  if (!consulta) {
    return (
      <div className="max-w-xl space-y-2 [overflow-wrap:anywhere]">
        <Titulo sub="Só para ordem judicial ou pedido da polícia.">{metadata.title}</Titulo>
        {idConsulta && <Aviso tipo="erro">Consulta encerrada. Informe o motivo de novo para continuar.</Aviso>}
        <Cartao className="px-2 py-2 md:px-3 md:py-3">
          <FormAbrirConsulta aviso={registro} />
        </Cartao>
      </div>
    );
  }

  const [resultados, dados] = await Promise.all([
    termo.length >= 3 ? buscarCompliance(supabase, consulta.id, termo, ip) : Promise.resolve(null),
    conta ? dadosDaConta(supabase, consulta.id, conta, ip) : Promise.resolve(null),
  ]);
  // e-mail do login (fica no Clerk): só depois que o banco gravou que a conta foi aberta
  const emails = conta && dados?.ok ? await emailsDaConta(conta) : undefined;
  const paginaRetencoes = Math.min(100000, Math.max(0, Number.parseInt(um(sp.retencoes), 10) || 0));
  const fila = await supabase.rpc("compliance_fila_retencoes", { p_consulta: consulta.id, p_pagina: paginaRetencoes });
  const retencoes = (Array.isArray(fila.data) ? fila.data : []) as Retencao[];
  // Cada nova leitura precisa passar pela verificação e pelo registro no servidor.
  const base = `${LINK_ADMIN_COMPLIANCE}?c=${consulta.id}`;
  const busca = termo ? `${base}&q=${encodeURIComponent(termo)}` : base;
  const pagina = (n: number) => `${base}&retencoes=${n}#retencoes`;

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <Titulo sub={registro}>{metadata.title}</Titulo>
      <Cartao className="space-y-2 px-2 py-2 md:px-3 md:py-3">
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <div className="min-w-0">
            <p className="text-legenda text-texto-suave">Consulta válida até {quando(consulta.vence_em)}</p>
            <p className="text-sm font-semibold text-beringela">Motivo: {consulta.motivo}</p>
          </div>
          <a href={LINK_ADMIN_COMPLIANCE} className={link}>Trocar motivo</a>
        </div>
        <FormBusca consulta={consulta.id} termo={termo} />
      </Cartao>

      {dados && !dados.ok && <div id="conta"><Aviso tipo="erro">{dados.erro}</Aviso></div>}
      {dados?.ok && conta && (
        <Cartao id="conta" className="space-y-2 px-2 py-2 md:px-3 md:py-3">
          <div>
            <h2 className="text-base font-semibold text-beringela">Dados da conta</h2>
            <p className="font-mono text-legenda text-texto-suave">{conta}</p>
          </div>
          <DadosConta d={dados.dados} emails={emails} />
          <details className="border-t border-borda pt-1">
            <Resumo>Relatório para imprimir</Resumo>
            <FormRelatorio key={conta} consulta={consulta.id} usuario={conta} motivoConsulta={consulta.motivo} />
          </details>
        </Cartao>
      )}

      {resultados && !resultados.ok && <Aviso tipo="erro">{resultados.erro}</Aviso>}
      {resultados?.ok && resultados.dados.length === 0 && (
        <Vazio icone={<Scale />} titulo="Nada encontrado" texto="Confira o DDD, o nome completo ou o código no endereço do anúncio.">
          <a className={link} href="#consulta-busca">Ajustar busca</a>
        </Vazio>
      )}
      {resultados?.ok && resultados.dados.length > 0 && (
        <Cartao aria-labelledby="resultados" className="px-2 pt-2 pb-0 md:px-3">
          <h2 id="resultados" className="text-base font-semibold text-beringela">Resultados ({resultados.dados.length})</h2>
          <ul className="divide-y divide-borda">
            {resultados.dados.map((r) => (
              <li key={`${r.tipo}-${r.id}`} className="py-1">
                <p className="text-legenda text-texto-suave">{NOME_TIPO[r.tipo]}</p>
                <p className="text-base font-semibold text-beringela">{r.titulo ?? "Sem nome"}</p>
                {r.detalhe && <p className="text-sm text-texto-suave">{r.detalhe}</p>}
                <p className="font-mono text-legenda text-texto-suave">{r.id}</p>
                {r.usuario_id ? (
                  <a className={link} href={r.usuario_id === conta && dados?.ok ? "#conta" : `${busca}&conta=${encodeURIComponent(r.usuario_id)}#conta`}>
                    {r.tipo === "conta" || r.tipo === "conta_apagada" ? "Ver dados da conta" : "Ver dados de quem anunciou"}
                    <span className="sr-only"> ({r.titulo ?? r.id})</span>
                  </a>
                ) : (
                  <p className="text-sm text-texto-suave">Dono do anúncio não encontrado no histórico.</p>
                )}
              </li>
            ))}
          </ul>
        </Cartao>
      )}

      <Cartao id="retencoes" className="px-2 py-1 md:px-3">
        <details open={!!fila.error || sp.retencoes !== undefined}>
          <Resumo>
            Retenções e revisão manual
            {!fila.error && (paginaRetencoes > 0 ? ` · Página ${paginaRetencoes + 1}` : ` (${retencoes.length > 50 ? "50+" : retencoes.length})`)}
          </Resumo>
          <div className="space-y-2 pb-1">
            <p className="text-sm text-texto-suave">A liberação encerra a retenção jurídica. O item fica preservado até uma decisão manual, sem voltar ao prazo antigo da lixeira.</p>
            {fila.error ? (
              <Aviso tipo="erro">
                Não foi possível consultar as retenções.
                <a className={link} href={pagina(paginaRetencoes)}>Tentar novamente</a>
              </Aviso>
            ) : retencoes.length ? retencoes.slice(0, 50).map(item => (
              <RevisaoRetencao key={`${item.tipo}-${item.id}`} item={item} consulta={consulta.id} />
            )) : (
              <Vazio titulo="Nenhuma retenção nesta página"><a className={link} href="#consulta-busca">Voltar à busca</a></Vazio>
            )}
            {(paginaRetencoes > 0 || retencoes.length > 50) && (
              <nav aria-label="Páginas de retenções" className="flex flex-wrap justify-between gap-2">
                {paginaRetencoes > 0 && <a className={link} href={pagina(paginaRetencoes - 1)}>Página anterior</a>}
                {retencoes.length > 50 && <a className={link} href={pagina(paginaRetencoes + 1)}>Próxima página</a>}
              </nav>
            )}
          </div>
        </details>
      </Cartao>
    </div>
  );
}
