"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { useGestaoForm } from "@/components/admin/form-gestao";
import { Resumo } from "@/components/ui/summary";
import { CampoBusca } from "@/components/admin/campo-busca";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { telefone } from "@/lib/formato";
import { useCampoTelefone } from "@/components/ui/use-campo-telefone";
import type { EtapaFunil, LojistaFunil, OpcoesFunil } from "@/lib/admin/funil";
import {
  adicionarNota, agendarPasso, apagarLojista, apagarNota, importarLojas, mudarEtapa, salvarEtapa, salvarLojista,
} from "./actions";

function Retorno({ estado }: { estado: { ok?: string; erro?: string } | null }) {
  if (!estado) return null;
  return estado.erro ? <Aviso tipo="erro">{estado.erro}</Aviso> : estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null;
}

const rotulo = "block min-w-0 text-sm font-semibold text-beringela";

/** AAAA-MM-DD daqui a `dias` dias, no fuso do Piauí. */
function diaDaqui(dias: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" }).format(new Date(Date.now() + dias * 86_400_000));
}

const ATALHOS = [
  { nome: "Hoje", dias: 0 },
  { nome: "Amanhã", dias: 1 },
  { nome: "Em 3 dias", dias: 3 },
  { nome: "Próxima semana", dias: 7 },
];

/** Ficha do contato: nova (sem `lojista`) ou edição. */
export function FormLojista({ lojista, opcoes, regiaoPadrao }: { lojista?: LojistaFunil; opcoes: OpcoesFunil; regiaoPadrao?: string }) {
  const [estado, acao, pendente] = useGestaoForm(salvarLojista);
  const [regiao, setRegiao] = useState(lojista?.microrregiao_id ?? regiaoPadrao ?? opcoes.regioes[0]?.valor ?? "");
  const [etapa, setEtapa] = useState(lojista?.etapa ?? opcoes.etapas.find((e) => e.ativa)?.codigo ?? "");
  const [proximo, setProximo] = useState(lojista?.proximo_em ?? "");
  const tel = useCampoTelefone(lojista?.whatsapp ? lojista.whatsapp.replace(/^55/, "") : "", { aceitaFixo: true });
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- prefixo é da peça Input, não do <input>
  const { prefixo, ...campoTel } = tel.campo;
  const cidades = useMemo(() => opcoes.cidades.filter((c) => c.regiao === regiao), [opcoes.cidades, regiao]);
  const etapas = opcoes.etapas.filter((e) => e.ativa || e.codigo === lojista?.etapa);
  const perdido = opcoes.etapas.find((e) => e.codigo === etapa)?.tipo === "perdido";

  const dados = (
    <>
      <label className={rotulo}>
        Nome da loja
        <input name="nome_loja" required minLength={2} maxLength={80} defaultValue={lojista?.nome_loja} className={estiloCampo} />
      </label>
      <label className={rotulo}>
        WhatsApp com DDD
        <input name="whatsapp" {...campoTel} className={`${estiloCampo} @max-3xs/painel:placeholder:text-transparent`} />
        {tel.erro && <span className="mt-1 block text-legenda font-normal text-perigo">{tel.erro}</span>}
      </label>
      <label className={rotulo}>
        Região
        <NativeSelect name="regiao" required value={regiao} onChange={(e) => setRegiao(e.target.value)} className="mt-1">
          {opcoes.regioes.map((r) => <option key={r.valor} value={r.valor}>{r.nome}</option>)}
        </NativeSelect>
      </label>
    </>
  );

  return (
    <form method="post" onSubmit={acao} className="grid grid-cols-1 gap-2 @lg/painel:grid-cols-2">
      {lojista && <input type="hidden" name="id" value={lojista.id} />}
      {!lojista && dados}
      <label className={`${rotulo} ${lojista ? "col-span-full" : ""}`}>
        Etapa
        <NativeSelect name="etapa" required value={etapa} onChange={(e) => setEtapa(e.target.value)} className="mt-1">
          {etapas.map((e) => <option key={e.codigo} value={e.codigo}>{e.nome}</option>)}
        </NativeSelect>
      </label>
      {perdido && (
        <label className={`${rotulo} col-span-full`}>
          Por que cancelou
          <input name="motivo_perda" maxLength={200} defaultValue={lojista?.motivo_perda ?? ""} className={estiloCampo} />
        </label>
      )}
      <details className="col-span-full min-w-0 border-t border-borda">
        <Resumo className="px-2">
          {lojista ? "Dados da loja" : "Mais dados da loja"}
          {lojista?.contato_nome && <span className="font-normal"> · {lojista.contato_nome}</span>}
          {lojista?.whatsapp && <span className="block font-normal tabular-nums">{telefone(lojista.whatsapp)}</span>}
        </Resumo>
        <div className="mt-2 grid grid-cols-1 gap-2 @lg/painel:grid-cols-2">
          {lojista && dados}
          <label className={rotulo}>
            Nome de quem atende
            <input name="contato_nome" maxLength={80} defaultValue={lojista?.contato_nome ?? ""} className={estiloCampo} />
          </label>
          <div className={rotulo}>
            Cidade
            <div className="mt-1">
              <CampoBusca key={regiao} nome="cidade" opcoes={cidades} valorInicial={regiao === lojista?.microrregiao_id ? lojista?.cidade_id ?? "" : ""} rotulo="Cidade" placeholder="Digite a cidade" />
            </div>
          </div>
          <label className={rotulo}>
            O que vende
            <NativeSelect name="categoria" defaultValue={lojista?.categoria_id ?? ""} className="mt-1">
              <option value="">Não sei ainda</option>
              {lojista?.categoria_id && !opcoes.categorias.some((o) => o.valor === lojista.categoria_id) && <option value={lojista.categoria_id}>Manter valor anterior</option>}
              {opcoes.categorias.map((c) => <option key={c.valor} value={c.valor}>{c.nome}</option>)}
            </NativeSelect>
          </label>
          <label className={rotulo}>
            Como conheceu
            <NativeSelect name="origem" defaultValue={lojista?.origem ?? ""} className="mt-1">
              <option value="">Não sei</option>
              {lojista?.origem && !opcoes.origens.some((o) => o.valor === lojista.origem) && <option value={lojista.origem}>Manter valor anterior</option>}
              {opcoes.origens.map((o) => <option key={o.valor} value={o.valor}>{o.nome}</option>)}
            </NativeSelect>
          </label>
          <label className={rotulo}>
            Responsável
            <NativeSelect name="responsavel" defaultValue={lojista?.responsavel_id ?? ""} className="mt-1">
              <option value="">Ninguém</option>
              {lojista?.responsavel_id && !opcoes.responsaveis.some((o) => o.valor === lojista.responsavel_id) && <option value={lojista.responsavel_id}>Manter valor anterior</option>}
              {opcoes.responsaveis.map((r) => <option key={r.valor} value={r.valor}>{r.nome}</option>)}
            </NativeSelect>
          </label>
        </div>
      </details>
      <details className="col-span-full min-w-0 border-t border-borda">
        <Resumo className="@3xs/painel:px-2">
          {lojista ? "Próximo passo" : "Próximo passo e anotação"}
          {proximo && <span className="tabular-nums"> · {proximo.split("-").reverse().join("/")}</span>}
          {lojista?.proximo_passo && <span className="block font-normal">{lojista.proximo_passo}</span>}
        </Resumo>
        <div className="mt-2 grid grid-cols-1 gap-2 @lg/painel:grid-cols-2">
          <label className={rotulo}>
            O que fazer
            <input name="proximo_passo" maxLength={200} defaultValue={lojista?.proximo_passo ?? ""} placeholder="Ex.: ligar" className={estiloCampo} />
          </label>
          <label className={rotulo}>
            Quando
            <input name="proximo_em" type="date" value={proximo} onChange={(e) => setProximo(e.target.value)} className={`${estiloCampo} max-w-full`} />
          </label>
          <div className="col-span-full flex flex-wrap gap-2">
            {ATALHOS.map((a) => (
              <Botao key={a.nome} type="button" variante="secundario" tamanho="toque" className="max-w-full px-2 text-sm" onClick={() => setProximo(diaDaqui(a.dias))}>{a.nome}</Botao>
            ))}
            {proximo && <Botao type="button" variante="texto" tamanho="toque" className="px-2 text-sm" onClick={() => setProximo("")}>Limpar</Botao>}
          </div>
          {!lojista && (
            <label className={`${rotulo} col-span-full`}>
              Anotação (opcional)
              <textarea name="nota" maxLength={1000} rows={2} className={`${estiloCampo} h-auto py-2`} />
            </label>
          )}
        </div>
      </details>
      <Botao type="submit" tamanho="acao" larguraTotal className="col-span-full" carregando={pendente} textoCarregando="Salvando...">{lojista ? "Salvar alterações" : "Salvar contato"}</Botao>
      {estado && <div className="col-span-full"><Retorno estado={estado} /></div>}
    </form>
  );
}

/** Select da etapa na lista: escolheu, já salva. */
export function MudarEtapa({ id, etapa, etapas }: { id: string; etapa: string; etapas: EtapaFunil[] }) {
  const [estado, acao, pendente] = useActionState(mudarEtapa, null);
  return (
    <form action={acao} className="max-w-full min-w-0">
      <input type="hidden" name="id" value={id} />
      <label className={rotulo}>Mudar etapa
        <NativeSelect
          name="etapa"
          defaultValue={etapa}
          disabled={pendente}
          onChange={(e) => e.currentTarget.form?.requestSubmit()}
          className="mt-1"
        >
          {etapas.filter((e) => e.ativa || e.codigo === etapa).map((e) => <option key={e.codigo} value={e.codigo}>{e.nome}</option>)}
        </NativeSelect>
      </label>
      {estado?.erro && <p role="alert" className="mt-1 text-legenda text-perigo">{estado.erro}</p>}
    </form>
  );
}

/** Marcar o próximo passo com um toque. */
export function AgendarRapido({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState(agendarPasso, null);
  return (
    <form action={acao} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="lojista" value={id} />
      <p className="w-full text-sm font-semibold">Agendar próximo passo</p>
      {ATALHOS.slice(1).map((a) => (
        <Botao key={a.nome} type="submit" name="dia" value={diaDaqui(a.dias)} variante="texto" tamanho="toque" className="max-w-full px-3 text-sm" disabled={pendente}>{a.nome}</Botao>
      ))}
      {estado?.erro && <span role="alert" className="text-legenda text-perigo">{estado.erro}</span>}
    </form>
  );
}

export function NovaNota({ id }: { id: string }) {
  const [estado, acao, pendente] = useGestaoForm(adicionarNota);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok) form.current?.reset();
  }, [estado]);
  return (
    <form ref={form} method="post" onSubmit={acao} className="mt-2 space-y-2">
      <input type="hidden" name="id" value={id} />
      <label className={rotulo}>
        <span className="sr-only">Texto da anotação</span>
        <span className="block text-legenda font-normal text-texto-suave">Por exemplo, o dono só fica à tarde e pediu o vídeo.</span>
        <textarea name="texto" required readOnly={pendente} maxLength={1000} rows={2} className={`${estiloCampo} h-auto py-2`} />
      </label>
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full px-3 text-sm" carregando={pendente}>Anotar</Botao>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

export function BotaoApagarNota({ id, nota }: { id: string; nota: string }) {
  const [estado, acao, pendente] = useActionState(apagarNota, null);
  const confirmar = useConfirmar();
  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, { titulo: "Apagar esta anotação?", acao: "Apagar", perigo: true })}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="nota" value={nota} />
      <Botao type="submit" variante="texto" tamanho="toque" className="max-w-full px-3 text-sm" carregando={pendente}>Apagar</Botao>
      {estado?.erro && <span role="alert" className="text-legenda text-perigo">{estado.erro}</span>}
    </form>
  );
}

export function BotaoApagarLojista({ id, nome }: { id: string; nome: string }) {
  const [estado, acao, pendente] = useActionState(apagarLojista, null);
  const confirmar = useConfirmar();
  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, { titulo: `Tirar "${nome}" do funil?`, texto: "As anotações também somem. A loja no site não muda.", acao: "Tirar do funil", perigo: true })}>
      <input type="hidden" name="id" value={id} />
      <Botao type="submit" variante="perigo" tamanho="toque" className="max-w-full px-3 text-sm" carregando={pendente}>Tirar do funil</Botao>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

export function BotaoImportar() {
  const [estado, acao, pendente] = useActionState(importarLojas, null);
  return (
    <form action={acao} className="space-y-2">
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full px-3 text-sm" carregando={pendente}>Trazer lojas já cadastradas</Botao>
      <Retorno estado={estado} />
    </form>
  );
}

function LinhaEtapa({ e }: { e?: EtapaFunil }) {
  const [estado, acao, pendente] = useGestaoForm(salvarEtapa);
  return (
    <form method="post" onSubmit={acao} className="grid grid-cols-2 items-end gap-2 border-b border-borda py-3 last:border-b-0 @max-3xs/painel:grid-cols-1 @3xl/painel:grid-cols-[1.5fr_1fr_5rem_7rem_auto]">
      {e ? <input type="hidden" name="codigo" value={e.codigo} /> : <input type="hidden" name="nova" value="1" />}
      <label className={rotulo}>
        Nome
        <input name="nome" required maxLength={40} defaultValue={e?.nome} placeholder={e ? undefined : "Ex.: Visita"} className={estiloCampo} />
      </label>
      <label className={rotulo}>
        Tipo
        <NativeSelect name="tipo" defaultValue={e?.tipo ?? "aberta"} className="mt-1">
          <option value="aberta">Em andamento</option>
          <option value="ganho">Fechou (pagando)</option>
          <option value="perdido">Perdeu (cancelou)</option>
        </NativeSelect>
      </label>
      <label className={rotulo}>
        Ordem
        <input name="ordem" type="number" min={0} max={9999} defaultValue={e?.ordem ?? 100} className={estiloCampo} />
      </label>
      <label className={rotulo}>
        Situação
        <NativeSelect name="ativa" defaultValue={e ? String(e.ativa) : "true"} className="mt-1">
          <option value="true">Ligada</option>
          <option value="false">Desligada</option>
        </NativeSelect>
      </label>
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full px-3 text-sm" carregando={pendente}>{e ? "Salvar" : "Adicionar"}</Botao>
      {estado && <div className="col-span-full"><Retorno estado={estado} /></div>}
    </form>
  );
}

export function EditarEtapas({ etapas }: { etapas: EtapaFunil[] }) {
  return (
    <div className="mt-2">
      {etapas.map((e) => (
        <details key={e.codigo} className="border-t border-borda py-1">
          <Resumo className="px-2">{e.nome}{!e.ativa && " · Desligada"}</Resumo>
          <LinhaEtapa e={e} />
        </details>
      ))}
      <details className="border-t border-borda py-1">
        <Resumo className="px-2">Nova etapa</Resumo>
        <LinhaEtapa />
      </details>
    </div>
  );
}
