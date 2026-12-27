"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useRef, useState } from "react";
import { estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { RetornoGestao, useGestaoForm } from "@/components/admin/form-gestao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { centavosDe, paraReaisInput, reais } from "@/lib/admin/formato";
import type { SlugDestaque, TipoDestaque } from "@/lib/tipos-destaques";
import {
  cancelarDestaqueAdmin,
  concederCortesia,
  removerPrecoRegiao,
  salvarCreditosDestaque,
  salvarPrecoRegiao,
  salvarTipoDestaque,
} from "./actions";

export function FormTipoDestaque({ tipo }: { tipo: TipoDestaque }) {
  const [estado, acao, pendente] = useGestaoForm(salvarTipoDestaque);
  const confirmar = useConfirmar();
  const formulario = useRef<HTMLFormElement>(null);
  const subir = tipo.slug === "subir";
  // Preço de venda: mostra o antigo e o novo antes de salvar. Vale só para os próximos pedidos.
  const aoEnviar = confirmarAntes(confirmar, () => {
    const digitado = (formulario.current?.elements.namedItem("preco") as HTMLInputElement | null)?.value ?? "";
    if (digitado.trim() === paraReaisInput(tipo.preco_centavos)) return null;
    let novo = digitado.trim() || "vazio";
    try {
      const centavos = centavosDe(digitado);
      if (centavos != null) novo = reais(centavos);
    } catch {
      // texto inválido: o servidor recusa ao salvar; aqui mostramos o que foi digitado
    }
    const antigo = tipo.preco_centavos == null ? "sem preço" : reais(tipo.preco_centavos);
    return { titulo: "Confirmar o novo preço?", texto: `Antes ${antigo}, agora ${novo}. Vale para os próximos pedidos.`, acao: "Salvar" };
  }, acao);
  return (
    <form ref={formulario} onSubmit={aoEnviar} className="grid grid-cols-1 items-end gap-2 @3xs/painel:grid-cols-2">
      <input type="hidden" name="slug" value={tipo.slug} />
      <label className="col-span-full min-w-0 text-sm font-semibold">
        Nome para o vendedor
        <input name="nome" required maxLength={60} defaultValue={tipo.nome} className={estiloCampo} />
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Preço (R$)
        <input name="preco" inputMode="decimal" required defaultValue={paraReaisInput(tipo.preco_centavos)} className={estiloCampo} />
      </label>
      <label className="min-w-0 text-sm font-semibold">
        {subir ? "Dias" : "Dias no ar"}
        {subir ? (
          <input disabled value="Uma vez" className={estiloCampo} readOnly />
        ) : (
          <input name="dias" type="number" inputMode="numeric" min={1} max={365} required defaultValue={tipo.dias ?? 7} className={estiloCampo} />
        )}
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Vagas por região
        <span className="block text-legenda font-normal text-texto-suave">Em branco, sem limite.</span>
        <input name="vagas" type="number" inputMode="numeric" min={1} max={1000} defaultValue={tipo.vagas_por_regiao ?? ""} className={estiloCampo} />
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Ordem na tela
        <input name="ordem" type="number" defaultValue={tipo.ordem} className={estiloCampo} />
      </label>
      <label className="col-span-full min-w-0 text-sm font-semibold">
        Descrição
        <textarea name="descricao" rows={2} maxLength={200} defaultValue={tipo.descricao ?? ""} className={`${estiloCampo} h-auto min-h-16 py-2`} />
      </label>
      <div className="col-span-full flex flex-wrap items-center justify-between gap-2">
        <label className="flex min-h-toque items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={tipo.ativo} className="size-5 accent-laranja-escuro" />
          Disponível para venda
        </label>
        <Botao tamanho="toque" type="submit" variante="secundario" carregando={pendente} textoCarregando="Salvando..." className="ml-auto">
          Salvar
        </Botao>
      </div>
      {estado && <div className="col-span-full"><RetornoGestao estado={estado} /></div>}
    </form>
  );
}

export function FormCreditos({
  planos,
  tipos,
  creditos,
}: {
  planos: { codigo: string; nome: string }[];
  tipos: { slug: SlugDestaque; nome: string }[];
  creditos: Record<string, number>;
}) {
  const [estado, acao, pendente] = useGestaoForm(salvarCreditosDestaque);
  return (
    <form onSubmit={acao} className="space-y-3">
      {planos.map((p) => (
        <fieldset key={p.codigo} className="grid min-w-0 grid-cols-1 items-end gap-2 @3xs/painel:grid-cols-2 @lg/painel:grid-cols-4">
          <legend className="mb-1 max-w-full font-semibold text-beringela">{p.nome}</legend>
          {tipos.map((t) => (
            <label key={t.slug} className="min-w-0 text-sm font-semibold">
              {t.nome}
              <input
                name={`c:${p.codigo}:${t.slug}`}
                type="number"
                inputMode="numeric"
                min={0}
                max={1000}
                defaultValue={creditos[`${p.codigo}:${t.slug}`] ?? 0}
                className={estiloCampo}
              />
            </label>
          ))}
        </fieldset>
      ))}
      <Botao tamanho="toque" type="submit" variante="secundario" carregando={pendente} textoCarregando="Salvando...">
        Salvar créditos
      </Botao>
      <RetornoGestao estado={estado} />
    </form>
  );
}

export function FormCortesia({ tipos }: { tipos: { slug: SlugDestaque; nome: string; dias: number | null }[] }) {
  const [estado, acao, pendente] = useActionState(concederCortesia, null);
  const [tipo, setTipo] = useState<SlugDestaque>(tipos[0]?.slug ?? "busca");
  const atual = tipos.find((t) => t.slug === tipo);
  return (
    <form action={acao} className="grid grid-cols-1 items-end gap-2 @md/painel:grid-cols-2">
      <label className="min-w-0 text-sm font-semibold">
        Tipo
        <NativeSelect name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as SlugDestaque)} className="mt-1">
          {tipos.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.nome}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="min-w-0 text-sm font-semibold">
        {tipo === "loja" ? "Endereço da loja" : "Link do anúncio"}
        <span className="block text-legenda font-normal text-texto-suave">{tipo === "loja" ? "/loja/nome-da-loja" : "/anuncio/..."}</span>
        <input name="alvo" required className={estiloCampo} />
      </label>
      {tipo !== "subir" && (
        <label className="min-w-0 text-sm font-semibold">
          Dias{atual?.dias ? ` (padrão de ${atual.dias})` : ""}
          <input name="dias" type="number" inputMode="numeric" min={1} max={365} className={estiloCampo} />
        </label>
      )}
      <label className="min-w-0 text-sm font-semibold">
        Motivo para o histórico
        <span className="block text-legenda font-normal text-texto-suave">Por exemplo, lançamento da loja.</span>
        <input name="motivo" required minLength={3} maxLength={300} className={estiloCampo} />
      </label>
      <label className="col-span-full flex min-h-toque items-center gap-2 text-sm">
        <input type="checkbox" name="ignorar_vagas" className="size-5 accent-laranja-escuro" />
        Permitir cortesia mesmo sem vagas na região
      </label>
      <div className="col-span-full">
        <Botao tamanho="acao" type="submit" carregando={pendente} textoCarregando="Ativando...">
          Dar cortesia
        </Botao>
      </div>
      {estado && <div className="col-span-full"><RetornoGestao estado={estado} /></div>}
    </form>
  );
}

export function FormPrecoRegiao({
  tipos,
  regioes,
}: {
  tipos: { slug: SlugDestaque; nome: string }[];
  regioes: { id: string; nome: string }[];
}) {
  const [estado, acao, pendente] = useActionState(salvarPrecoRegiao, null);
  const [tipo, setTipo] = useState<SlugDestaque>(tipos[0]?.slug ?? "busca");
  return (
    <form action={acao} className="grid grid-cols-1 items-end gap-2 @3xs/painel:grid-cols-2">
      <label className="col-span-full min-w-0 text-sm font-semibold @md/painel:col-span-1">
        Tipo
        <NativeSelect name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as SlugDestaque)} className="mt-1">
          {tipos.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.nome}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="col-span-full min-w-0 text-sm font-semibold @md/painel:col-span-1">
        Região
        <NativeSelect name="microrregiao_id" required defaultValue="" className="mt-1">
          <option value="" disabled>
            Escolha
          </option>
          {regioes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Preço (R$)
        <input name="preco" inputMode="decimal" placeholder="Padrão" className={estiloCampo} />
      </label>
      <label className="min-w-0 text-sm font-semibold">
        Dias
        {tipo === "subir" ? (
          <input disabled value="Uma vez" className={estiloCampo} readOnly />
        ) : (
          <input name="dias" type="number" inputMode="numeric" min={1} max={365} placeholder="Padrão" className={estiloCampo} />
        )}
      </label>
      <div className="col-span-full">
        <Botao tamanho="toque" type="submit" variante="secundario" carregando={pendente} textoCarregando="Salvando...">
          Salvar exceção
        </Botao>
      </div>
      {estado && <div className="col-span-full"><RetornoGestao estado={estado} /></div>}
    </form>
  );
}

export function BotaoRemoverPrecoRegiao({ id }: { id: string }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useActionState(removerPrecoRegiao, null);
  return (
    <form action={acao} className="flex min-w-0 flex-col items-end gap-1" onSubmit={confirmarAntes(confirmar, {
      titulo: "Remover exceção da região?",
      texto: "Os próximos pedidos usarão o preço e a duração padrão do destaque.",
      acao: "Remover",
      perigo: true,
    })}>
      <input type="hidden" name="id" value={id} />
      <Botao tamanho="toque" type="submit" variante="texto" className="text-perigo" carregando={pendente} textoCarregando="Removendo...">
        Remover
      </Botao>
      {estado?.erro && <RetornoGestao estado={estado} />}
    </form>
  );
}

export function BotaoCancelarDestaque({ id, texto = "Cancelar destaque" }: { id: string; texto?: string }) {
  const [estado, acao, pendente] = useGestaoForm(cancelarDestaqueAdmin);
  const [aberto, setAberto] = useState(false);
  if (!aberto) {
    return (
      <Botao tamanho="toque" variante="texto" className="px-2 text-sm text-perigo" onClick={() => setAberto(true)}>
        {texto}
      </Botao>
    );
  }
  return (
    <form onSubmit={acao} className="flex w-full min-w-0 flex-col gap-2 rounded-card bg-perigo-fundo p-2">
      <input type="hidden" name="id" value={id} />
      <label className="min-w-0 text-sm font-semibold text-perigo">
        Motivo do cancelamento
        <span className="block text-legenda font-normal text-texto-suave">Por exemplo, pedido do vendedor.</span>
        <input name="motivo" maxLength={300} className={estiloCampo} />
      </label>
      <p className="text-legenda text-perigo">
        Se o pedido foi pago, devolva o valor no Asaas. Se ainda estiver pendente, o sistema tentará apagar a cobrança.
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao tamanho="toque" type="submit" variante="perigo" carregando={pendente} textoCarregando="Cancelando...">
          Sim, cancelar
        </Botao>
        <Botao tamanho="toque" variante="secundario" onClick={() => setAberto(false)} disabled={pendente}>
          Voltar
        </Botao>
      </div>
      <RetornoGestao estado={estado} />
    </form>
  );
}
