"use client";

import { enviarSemLimpar } from "../textos/enviar-sem-limpar";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useEffect, useRef } from "react";
import { LinkArea } from "@/components/admin/link-area";
import { ChevronDown } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { paraReaisInput } from "@/lib/admin/formato";
import { criarPlano, salvarPlano } from "./actions";
import { pedidoPrecoPlano } from "./preco-confirmacao";

export type Plano = {
  codigo: string;
  nome: string;
  descricao: string | null;
  publico: "pf" | "pj" | "todos";
  preco_centavos: number;
  periodo_dias: number;
  limite_anuncios: number | null;
  acesso_radar: boolean;
  propostas_radar_mes: number | null;
  aviso_radar_na_hora: boolean;
  e_teste: boolean;
  ordem: number;
  ativo: boolean;
  vitrine_foto_fachada: boolean;
  vitrine_secoes_max: number | null;
  vitrine_fixados_max: number | null;
  recomendado: boolean;
};

export function FormPlano({ plano }: { plano?: Plano }) {
  const novo = !plano;
  const [estado, acao, pendente] = useActionState(novo ? criarPlano : salvarPlano, null);

  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (novo && estado?.ok) form.current?.reset();
  }, [estado, novo]);

  // Plano existente: preço mudado pede confirmação com o antes e o depois (como o preço de destaque).
  const confirmar = useConfirmar();
  const aoEnviar = novo
    ? enviarSemLimpar(acao)
    : confirmarAntes(confirmar, () => {
        const digitado = (form.current?.elements.namedItem("preco") as HTMLInputElement | null)?.value ?? "";
        return pedidoPrecoPlano(plano?.preco_centavos ?? 0, digitado);
      }, enviarSemLimpar(acao));

  return (
    <form ref={form} action={acao} onSubmit={aoEnviar} className="grid min-w-0 items-end gap-2 text-sm [overflow-wrap:anywhere] @2xs/painel:grid-cols-2 @3xl/painel:grid-cols-4">
      {novo ? (
        <label className="col-span-full font-medium @3xl/painel:col-span-1">
          Código
          <input name="codigo" required placeholder="ex.: ouro" className={estiloCampo} />
        </label>
      ) : (
        <input type="hidden" name="codigo" value={plano.codigo} />
      )}
      <label className="col-span-full font-medium @3xl/painel:col-span-2">
        Nome
        <input name="nome" required defaultValue={plano?.nome} className={estiloCampo} />
      </label>
      <label className="font-medium">
        Preço (R$)
        <input name="preco" inputMode="decimal" defaultValue={paraReaisInput(plano?.preco_centavos ?? 0)} className={estiloCampo} />
      </label>
      {plano?.e_teste ? <div className="text-sm">
        <input type="hidden" name="periodo_dias" value={plano.periodo_dias} />
        <LinkArea href="/admin/configuracoes?grupo=planos#teste.dias" className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline">Duração do teste grátis</LinkArea>
      </div> : <label className="font-medium">
        Dias do período
        <input name="periodo_dias" type="number" min={1} defaultValue={plano?.periodo_dias ?? 30} className={estiloCampo} />
      </label>}
      <p className="col-span-full text-legenda text-texto-suave">Campos vazios indicam uso ilimitado.</p>
      <label className="font-medium">
        Limite de anúncios
        <input name="limite_anuncios" type="number" min={0} placeholder="ilimitado" defaultValue={plano?.limite_anuncios ?? ""} className={estiloCampo} />
      </label>
      <label className="font-medium">
        Propostas no Radar/mês
        <input
          name="propostas_radar_mes"
          type="number"
          min={0}
          placeholder="ilimitado"
          defaultValue={plano?.propostas_radar_mes ?? ""}
          className={estiloCampo}
        />
      </label>
      <label className="font-medium">
        Para quem
        <NativeSelect name="publico" defaultValue={plano?.publico ?? "todos"} className="mt-1">
          <option value="todos">Todos</option>
          <option value="pf">Pessoa física</option>
          <option value="pj">Loja</option>
        </NativeSelect>
      </label>
      <label className="font-medium">
        Ordem na tela
        <input name="ordem" min={0} type="number" defaultValue={plano?.ordem ?? 10} className={estiloCampo} />
      </label>
      <details className="group/vitrine col-span-full border-y border-borda open:pb-2">
        <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 font-semibold text-beringela">
          Vitrine da loja <ChevronDown aria-hidden className="size-4 shrink-0 group-open/vitrine:rotate-180" />
        </summary>
        <fieldset className="grid min-w-0 items-end gap-2 @2xs/painel:grid-cols-2 @3xl/painel:grid-cols-4">
          <legend className="sr-only">Vitrine da loja</legend>
          <label className="font-medium">
            Seções próprias
            <input
              name="vitrine_secoes_max"
              type="number"
              min={0}
              placeholder="ilimitado"
              defaultValue={plano ? (plano.vitrine_secoes_max ?? "") : 0}
              className={estiloCampo}
            />
          </label>
          <label className="font-medium">
            Produtos fixados
            <input
              name="vitrine_fixados_max"
              type="number"
              min={0}
              placeholder="ilimitado"
              defaultValue={plano ? (plano.vitrine_fixados_max ?? "") : 0}
              className={estiloCampo}
            />
          </label>
          <label className="col-span-full flex min-h-toque items-center gap-2 @3xl/painel:col-span-2">
            <input type="checkbox" name="vitrine_foto_fachada" defaultChecked={plano?.vitrine_foto_fachada ?? false} className="size-5 accent-laranja-escuro" />
            Permitir envio de imagem de capa
          </label>
          <p className="col-span-full text-legenda text-texto-suave">
            Use 0 para desativar. Itens acima do limite ficam ocultos na vitrine.
          </p>
        </fieldset>
      </details>
      <label className="col-span-full font-medium">
        Descrição para o cliente
        <textarea name="descricao" rows={2} defaultValue={plano?.descricao ?? ""} className={`${estiloCampo} h-auto min-h-20 py-2 leading-relaxed`} />
      </label>
      <div className="col-span-full grid gap-2 @2xs/painel:grid-cols-2 @3xl/painel:grid-cols-4">
        <label className="flex min-h-toque items-center gap-1 @3xs/painel:gap-2">
          <input type="checkbox" name="acesso_radar" defaultChecked={plano?.acesso_radar ?? true} className="size-5 accent-laranja-escuro" />
          Acesso ao Radar
        </label>
        <label className="flex min-h-toque items-center gap-1 @3xs/painel:gap-2">
          <input type="checkbox" name="aviso_radar_na_hora" defaultChecked={plano?.aviso_radar_na_hora ?? false} className="size-5 accent-laranja-escuro" />
          Avisos imediatos do Radar
        </label>
        <label className="flex min-h-toque items-center gap-1 @3xs/painel:gap-2">
          <input type="checkbox" name="ativo" defaultChecked={plano?.ativo ?? true} className="size-5 accent-laranja-escuro" />
          Ativo para venda
        </label>
        <label className="flex min-h-toque items-center gap-1 @3xs/painel:gap-2">
          <input type="checkbox" name="recomendado" defaultChecked={plano?.recomendado ?? false} className="size-5 accent-laranja-escuro" />
          Recomendado (só um)
        </label>
      </div>
      <Botao type="submit" variante={novo ? "primario" : "secundario"} tamanho={novo ? "acao" : "toque"} className="col-span-full justify-self-end" carregando={pendente} textoCarregando="Salvando...">
        {novo ? "Criar plano" : "Salvar plano"}
      </Botao>
      {estado?.ok && <div className="col-span-full"><Aviso tipo="ok">{estado.ok}</Aviso></div>}
      {estado?.erro && <div className="col-span-full"><Aviso tipo="erro">{estado.erro}</Aviso></div>}
    </form>
  );
}
