"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Cartao } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";

export type PeriodoEstatisticas = "mes" | "ano" | "historico";

const MESES = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

type Props = {
  periodoInicial: PeriodoEstatisticas;
  aberto: boolean;
  resumo: string;
  anoInicial: number;
  mesInicial: number;
  anoAtual: number;
  mesAtual: number;
  primeiroAno: number;
  regiao: string | null;
  regioes: { id: string; nome: string }[];
};

export function FiltrosEstatisticas({ resumo, aberto, periodoInicial, anoInicial, mesInicial, anoAtual, mesAtual, primeiroAno, regiao, regioes }: Props) {
  const [mostrar, setMostrar] = useState(aberto);
  const [periodo, setPeriodo] = useState(periodoInicial);
  const [ano, setAno] = useState(anoInicial);
  const [mes, setMes] = useState(mesInicial);
  const meses = MESES.slice(0, ano === anoAtual ? mesAtual : 12);
  const anos = Array.from({ length: anoAtual - primeiroAno + 1 }, (_, i) => anoAtual - i);

  return (
    <Cartao className="mb-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-36 text-sm [overflow-wrap:anywhere] text-beringela">
          <strong className="font-semibold">{resumo}</strong>
          <span className="block text-legenda text-texto-suave">Horário de Fortaleza</span>
        </p>
        <Botao variante="secundario" tamanho="toque" className="px-2 text-sm @4xl/painel:hidden"
          icone={<SlidersHorizontal />} aria-controls="filtros-historico" aria-expanded={mostrar}
          onClick={() => setMostrar(!mostrar)}>
          {mostrar ? "Fechar filtros" : "Filtros"}
        </Botao>
      </div>
      <form id="filtros-historico" action="/admin" method="get"
        className={`${mostrar ? "grid" : "hidden"} mt-2 items-end gap-2 @3xs/painel:grid-cols-2 @4xl/painel:flex`}>
        <label className="min-w-0 text-sm font-semibold text-beringela @3xs/painel:col-span-2 @4xl/painel:flex-auto">
          Região
          <NativeSelect name="regiao" defaultValue={regiao ?? ""} className="mt-1">
            <option value="">Todas as regiões</option>
            {regioes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
          </NativeSelect>
        </label>
        <label className="min-w-0 text-sm font-semibold text-beringela @3xs/painel:col-span-2 @4xl/painel:flex-auto">
          Período
          <NativeSelect name="periodo" value={periodo} className="mt-1" onChange={(e) => setPeriodo(e.target.value as PeriodoEstatisticas)}>
            <option value="mes">Mês</option>
            <option value="ano">Ano</option>
            <option value="historico">Histórico completo</option>
          </NativeSelect>
        </label>
        {periodo !== "historico" && <label className="min-w-0 text-sm font-semibold text-beringela">
          Ano
          <NativeSelect name="ano" value={ano} className="mt-1" onChange={(e) => {
            const novoAno = Number(e.target.value);
            setAno(novoAno);
            if (novoAno === anoAtual && mes > mesAtual) setMes(mesAtual);
          }}>
            {anos.map((a) => <option key={a} value={a}>{a}</option>)}
          </NativeSelect>
        </label>}
        {periodo === "mes" && <label className="min-w-0 text-sm font-semibold text-beringela">
          Mês
          <NativeSelect name="mes" value={mes} className="mt-1" onChange={(e) => setMes(Number(e.target.value))}>
            {meses.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </NativeSelect>
        </label>}
        <Botao type="submit" tamanho="acao" className="w-full px-2 @3xs/painel:col-span-full @4xl/painel:w-auto">Aplicar filtros</Botao>
      </form>
    </Cartao>
  );
}
