import { CalendarCheck, ExternalLink } from "lucide-react";
import { exigirTela } from "@/lib/admin/equipe";
import { hojeLocal, NOME_TIPO, quandoFoi, tarefasDeHoje } from "@/lib/admin/hoje";
import { Aviso, Numero, Titulo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { BotaoDesfazer, BotaoFeito, BotaoResolverFalha } from "./botoes";

export const metadata = { title: "Hoje" };
export const dynamic = "force-dynamic";

// Nome que o administrador entende para cada falha (o banco guarda só o código).
const NOME_FALHA: Record<string, string> = {
  cobranca_webhook: "Aviso de cobrança do Asaas", cobranca_criacao: "Criação de cobrança",
  limpeza_lixeira: "Limpeza da lixeira", limpeza_documento_pf: "Documento de pessoa física guardado além do prazo",
  whatsapp_travada: "Mensagem de WhatsApp travada", whatsapp_incerta: "Mensagem de WhatsApp sem confirmação",
  whatsapp_webhook: "Aviso do WhatsApp", rotina_nao_rodou: "Rotina diária que não rodou",
  rotina_respondeu_erro: "Rotina que respondeu com erro", funil: "Funil de captação",
  medicao: "Medição de visitas", erro_tela: "Página que não abriu",
  erro_pagina_global: "Erro geral do site", leitura_banco: "Leitura do banco que falhou",
  webhook_conta: "Aviso de conta", premiado_numero: "Falha nos números do Mercado Premiado",
};

const dataLonga = new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: "America/Fortaleza" });

export default async function HojePage() {
  const { supabase } = await exigirTela("hoje");
  const agora = new Date();
  const { tarefas, total, feitas, erro, falhas, max, falhasAbertas, ultimaChecagem, ultimaChecagemErro, ultimaLimpeza, ultimaLimpezaErro } = await tarefasDeHoje(supabase, agora);
  const dia = hojeLocal(agora);

  return (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <Titulo>Hoje</Titulo>
        <time dateTime={dia} className="mb-2 text-sm text-texto-suave">{dataLonga.format(agora)}</time>
      </div>
      <section aria-label="Falhas do sistema" className="mb-3 flex flex-col gap-2">
        <Numero
          rotulo="Falhas abertas"
          valor={falhasAbertas.length}
          alerta={falhasAbertas.length > 0}
          detalhe={ultimaChecagemErro
            ? "Não deu para saber quando foi a última checagem"
            : ultimaChecagem ? `Última checagem ${quandoFoi(ultimaChecagem, agora)}` : "Ainda não houve checagem"}
        />
        <p className="text-sm text-texto-suave">
          {ultimaLimpeza
            ? `Última limpeza ${quandoFoi(ultimaLimpeza.executado_em, agora)}: ${ultimaLimpeza.quantidade} ${ultimaLimpeza.quantidade === 1 ? "item apagado" : "itens apagados"}${ultimaLimpeza.falhas > 0 ? `, ${ultimaLimpeza.falhas} ${ultimaLimpeza.falhas === 1 ? "falha" : "falhas"}` : ""}`
            : ultimaLimpezaErro ? "Não deu para saber a última limpeza" : "Ainda não há limpeza registrada"}
        </p>
        {falhasAbertas.length > 0 && (
          <ol className="divide-y divide-borda overflow-hidden rounded-card border border-borda bg-cartao">
            {falhasAbertas.map((f) => (
              <li key={`${f.tipo}:${f.dia}`} className="flex min-w-0 flex-col gap-2 px-3 py-2">
                <h2 className="text-base [overflow-wrap:anywhere] text-beringela">{NOME_FALHA[f.tipo] ?? "Falha sem nome"}</h2>
                <p className="text-sm text-texto-suave">
                  {f.contagem} {f.contagem === 1 ? "ocorrência" : "ocorrências"} · última {quandoFoi(f.ultima_vez, agora)}
                </p>
                {f.tipo === "premiado_numero" && (
                  <Botao href="/admin/premiado?aba=suspeitos#falhas" variante="secundario" tamanho="toque" className="max-w-full self-start px-2 text-sm">Ver quem ficou sem número</Botao>
                )}
                <BotaoResolverFalha tipo={f.tipo} dia={f.dia} situacao={f.situacao} />
              </li>
            ))}
          </ol>
        )}
      </section>
      {erro && <div className="mb-3"><Aviso tipo="erro">Não foi possível conferir: {falhas.join(", ")}.{tarefas.length > 0 && " As tarefas carregadas continuam abaixo."} <a href="/admin/hoje" className="inline-flex min-h-toque items-center font-semibold underline">Tentar novamente</a></Aviso></div>}

      {tarefas.length === 0 && !erro ? (
        <Vazio
          icone={<CalendarCheck />}
          titulo={feitas > 0 ? "Sem outras pendências por agora" : "Nada pendente agora"}
          texto="Que tal visitar uma loja nova e anotar no funil?"
        >
          <Botao href="/admin/funil/novo" variante="secundario" tamanho="toque">Anotar loja no funil</Botao>
        </Vazio>
      ) : tarefas.length > 0 ? (
        <ol className="divide-y divide-borda overflow-hidden rounded-card border border-borda bg-cartao">
          {tarefas.map((t) => (
            <li key={`${t.tipo}:${t.alvo}`} className="flex min-w-0 flex-col gap-2 px-3 py-2 lg:flex-row lg:items-center lg:gap-4 lg:py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Badge variant={t.urgente ? "destructive" : "secondary"}>{NOME_TIPO[t.tipo]}</Badge>
                  {t.urgente && <span className="text-legenda font-semibold text-perigo">Urgente</span>}
                </div>
                <h2 className="mt-1 text-base [overflow-wrap:anywhere] text-beringela">{t.titulo}</h2>
                <p className="text-sm [overflow-wrap:anywhere] text-texto-suave">{t.detalhe}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:max-w-1/2 lg:justify-end">
                <Botao
                  href={t.acao.href}
                  variante={t.acao.externo ? "whatsapp" : "secundario"}
                  tamanho={t.acao.externo ? "acao" : "toque"} className="max-w-full px-2 text-sm"
                  {...(t.acao.externo ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {t.acao.rotulo}{t.acao.externo && <><ExternalLink aria-hidden /><span className="sr-only"> (nova aba)</span></>}
                </Botao>
                {t.apoio && (
                  <Botao href={t.apoio.href} variante="texto" tamanho="toque" className="max-w-full px-1 text-sm"
                    {...(t.apoio.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    {t.apoio.rotulo}
                  </Botao>
                )}
                {t.adiavel !== false && <BotaoFeito tipo={t.tipo} alvo={t.alvo} />}
              </div>
            </li>
          ))}
        </ol>
      ) : null}

      {(total > tarefas.length || feitas > 0) && <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-texto-suave">
        {total > tarefas.length && <>Mostrando {tarefas.length} de {total} tarefas, limite de {max}. </>}
        {feitas > 0 && <>{feitas} {feitas === 1 ? "tarefa adiada" : "tarefas adiadas"} até amanhã. <BotaoDesfazer dia={dia} /></>}
      </div>}
    </>
  );
}
