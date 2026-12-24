"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Loader2 } from "lucide-react";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Botao } from "@/components/ui/botao";
import { buttonVariants } from "@/components/ui/button-variants";
import { Vazio } from "@/components/ui/vazio";
import { semAcento } from "@/lib/categorias-arvore";
import type { Locais, OpcaoCidade } from "@/lib/cidades";
import { cn } from "@/lib/utils";
import { escolherCidade } from "./actions";

type Lista = { campo: "regiao" | "cidade"; opcoes: (OpcaoCidade | Locais["regioes"][number])[]; atualId?: string };

export function ListaCidades({ opcoes, atualId, regioes, regiaoId, todaRegiao, voltar }: Locais & { voltar: string }) {
  const [busca, setBusca] = useState("");
  const termos = semAcento(busca).split(/[^a-z0-9]+/).filter(Boolean);
  const estado = termos.find((t) => t.length === 2 && opcoes.some((c) => c.uf === t.toUpperCase()));
  const visiveis = termos.length ? opcoes.filter(({ nome, uf }) => {
    const cidade = semAcento(nome);
    return termos.every((t) => t === estado ? uf === t.toUpperCase() : cidade.includes(t));
  }) : opcoes;

  const disponiveis = regioes.filter((r) => !termos.length ||
    termos.every((t) => semAcento(r.nome).includes(t)) ||
    visiveis.some((c) => c.microrregiao_id === r.id));
  const encontrou = disponiveis.length || visiveis.length;
  return (
    <>
      <CampoBusca id="busca-cidade" rotulo="Buscar cidade, região ou UF" valor={busca}
        filtroLocal={{ aoDigitar: setBusca, rotuloLimpar: "Limpar busca de local" }} />
      {encontrou ? (
        <form action={escolherCidade} className="@container flex flex-col gap-2">
          <input type="hidden" name="voltar" value={voltar} />
          <p role="status" className="sr-only">{disponiveis.length === 1 ? "1 região" : `${disponiveis.length} regiões`} e {visiveis.length === 1 ? "1 cidade" : `${visiveis.length} cidades`}</p>
          {disponiveis.length > 0 && <>
            <h2 className="text-lg font-semibold text-beringela">Regiões disponíveis</h2>
            <Opcoes campo="regiao" opcoes={disponiveis} atualId={todaRegiao ? regiaoId : undefined} />
          </>}
          {visiveis.length > 0 && <>
            <h2 className="mt-2 text-lg font-semibold text-beringela">Cidades</h2>
            <Opcoes campo="cidade" opcoes={visiveis} atualId={atualId} />
          </>}
        </form>
      ) : (
        <Vazio titulo="Nenhuma cidade ou região encontrada" className="gap-2 p-3">
          <Botao variante="secundario" tamanho="toque" onClick={() => {
            setBusca("");
            document.getElementById("busca-cidade")?.focus();
          }}>Ver todas as cidades e regiões</Botao>
        </Vazio>
      )}
    </>
  );
}

function Opcoes({ campo, opcoes, atualId }: Lista) {
  const { pending, data } = useFormStatus();
  return (
    <div className={cn("grid gap-2", campo === "cidade" && "@3xs:grid-cols-2 @xl:grid-cols-3")} aria-busy={pending || undefined}>
      {opcoes.map((opcao) => {
        const { id, nome } = opcao;
        const atual = id === atualId;
        const trocando = data?.get(campo) === id;
        return (
          <button key={id} type="submit" name={campo} value={id} disabled={pending} aria-current={atual || undefined}
            className={cn(buttonVariants({ variant: "outline", size: "toque" }),
              "min-w-0 justify-start gap-1 px-2 py-1 text-left leading-tight sm:gap-2 sm:px-3",
              atual && "border-beringela bg-selecao")}>
            {trocando ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
              : atual && <Check className="size-4" aria-hidden />}
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{nome}</span>
            {"uf" in opcao && <span className="text-legenda text-texto-suave">{opcao.uf}</span>}
          </button>
        );
      })}
    </div>
  );
}
