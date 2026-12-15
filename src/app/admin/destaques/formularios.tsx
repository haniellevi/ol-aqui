"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useState } from "react";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";
import { paraReaisInput } from "@/lib/admin/formato";
import type { SlugDestaque, TipoDestaque } from "@/lib/tipos-destaques";
import {
  cancelarDestaqueAdmin,
  concederCortesia,
  removerPrecoRegiao,
  salvarCreditosDestaque,
  salvarPrecoRegiao,
  salvarTipoDestaque,
} from "./actions";

// Formulários da tela 10 (Destaques). Cada botão mostra "carregando" e não deixa enviar duas vezes.

function Retorno({ estado }: { estado: { ok?: string; erro?: string } | null }) {
  if (!estado) return null;
  return estado.erro ? <Aviso tipo="erro">{estado.erro}</Aviso> : estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null;
}

export function FormTipoDestaque({ tipo }: { tipo: TipoDestaque }) {
  const [estado, acao, pendente] = useActionState(salvarTipoDestaque, null);
  const subir = tipo.slug === "subir";
  return (
    <form action={acao} className="grid grid-cols-2 items-start gap-3 @3xl/painel:grid-cols-4">
      <input type="hidden" name="slug" value={tipo.slug} />
      <label className="col-span-2 text-sm font-medium">
        Nome (aparece para o vendedor)
        <input name="nome" required maxLength={60} defaultValue={tipo.nome} className={estiloCampo} />
      </label>
      <label className="text-sm font-medium">
        Preço (R$)
        <input name="preco" inputMode="decimal" required defaultValue={paraReaisInput(tipo.preco_centavos)} className={estiloCampo} />
      </label>
      <label className="text-sm font-medium">
        {subir ? "Dias" : "Dias no ar"}
        {subir ? (
          <input disabled value="Uma vez" className={estiloCampo} readOnly />
        ) : (
          <input name="dias" type="number" min={1} max={365} required defaultValue={tipo.dias ?? 7} className={estiloCampo} />
        )}
      </label>
      <label className="text-sm font-medium">
        Vagas por região
        <input name="vagas" type="number" min={1} max={1000} placeholder="sem limite" defaultValue={tipo.vagas_por_regiao ?? ""} className={estiloCampo} />
      </label>
      <label className="text-sm font-medium">
        Ordem na tela
        <input name="ordem" type="number" defaultValue={tipo.ordem} className={estiloCampo} />
      </label>
      <label className="col-span-2 text-sm font-medium">
        O que faz (texto curto)
        <textarea name="descricao" rows={2} maxLength={200} defaultValue={tipo.descricao ?? ""} className={`${estiloCampo} h-auto min-h-20 py-2 leading-relaxed`} />
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-borda pt-2 @3xl/painel:col-span-4">
        <label className="flex h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="ativo" defaultChecked={tipo.ativo} className="size-5 accent-laranja-escuro" />
          Ativo (aparece para vender)
        </label>
        <Botao type="submit" variante="secundario" carregando={pendente} textoCarregando="Salvando..." className="ml-auto">
          Salvar
        </Botao>
      </div>
      {estado && <div className="col-span-2 @3xl/painel:col-span-4"><Retorno estado={estado} /></div>}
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
  const [estado, acao, pendente] = useActionState(salvarCreditosDestaque, null);
  return (
    <form action={acao} className="space-y-3">
      <div className="-mx-3">
        <Table rotulo="Créditos por plano e tipo de destaque" className="min-w-[480px]">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">Plano</TableHead>
              {tipos.map((t) => (
                <TableHead key={t.slug} scope="col">
                  {t.nome}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {planos.map((p) => (
              <TableRow key={p.codigo} className="hover:bg-transparent">
                <TableRowHead>{p.nome}</TableRowHead>
                {tipos.map((t) => (
                  <TableCell key={t.slug} className="py-1">
                    <label className="sr-only" htmlFor={`c-${p.codigo}-${t.slug}`}>
                      {`${t.nome} grátis por mês no ${p.nome}`}
                    </label>
                    <input
                      id={`c-${p.codigo}-${t.slug}`}
                      name={`c:${p.codigo}:${t.slug}`}
                      type="number"
                      min={0}
                      max={1000}
                      defaultValue={creditos[`${p.codigo}:${t.slug}`] ?? 0}
                      className={`${estiloCampo} mt-0 w-24`}
                    />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Botao type="submit" variante="secundario" carregando={pendente} textoCarregando="Salvando...">
        Salvar créditos
      </Botao>
      <Retorno estado={estado} />
    </form>
  );
}

export function FormCortesia({ tipos }: { tipos: { slug: SlugDestaque; nome: string; dias: number | null }[] }) {
  const [estado, acao, pendente] = useActionState(concederCortesia, null);
  const [tipo, setTipo] = useState<SlugDestaque>(tipos[0]?.slug ?? "busca");
  const atual = tipos.find((t) => t.slug === tipo);
  return (
    <form action={acao} className="grid grid-cols-1 gap-3 md:grid-cols-2">
      <label className="text-sm font-medium">
        Tipo
        <NativeSelect name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as SlugDestaque)} className="mt-1">
          {tipos.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.nome}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="text-sm font-medium">
        {tipo === "loja" ? "Endereço da loja" : "Link do anúncio"}
        <input
          name="alvo"
          required
          placeholder={tipo === "loja" ? "/loja/nome-da-loja" : "/anuncio/..."}
          className={estiloCampo}
        />
      </label>
      {tipo !== "subir" && (
        <label className="text-sm font-medium">
          Dias
          <input name="dias" type="number" min={1} max={365} placeholder={atual?.dias ? `${atual.dias} (padrão)` : ""} className={estiloCampo} />
        </label>
      )}
      <label className="text-sm font-medium">
        Motivo (fica no histórico)
        <input name="motivo" required minLength={3} maxLength={300} placeholder="ex.: lançamento da loja" className={estiloCampo} />
      </label>
      <label className="flex h-10 items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" name="ignorar_vagas" className="size-5 accent-laranja-escuro" />
        Passar das vagas da região, se estiverem cheias
      </label>
      <div className="md:col-span-2">
        <Botao type="submit" carregando={pendente} textoCarregando="Ativando...">
          Dar cortesia
        </Botao>
      </div>
      <div className="md:col-span-2">
        <Retorno estado={estado} />
      </div>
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
    <form action={acao} className="grid grid-cols-2 gap-3 @3xl/painel:grid-cols-4">
      <label className="col-span-2 text-sm font-medium @3xl/painel:col-span-1">
        Tipo
        <NativeSelect name="tipo" value={tipo} onChange={(e) => setTipo(e.target.value as SlugDestaque)} className="mt-1">
          {tipos.map((t) => (
            <option key={t.slug} value={t.slug}>
              {t.nome}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="col-span-2 text-sm font-medium @3xl/painel:col-span-1">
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
      <label className="text-sm font-medium">
        Preço (R$)
        <input name="preco" inputMode="decimal" placeholder="igual ao do tipo" className={estiloCampo} />
      </label>
      <label className="text-sm font-medium">
        Dias
        {tipo === "subir" ? (
          <input disabled value="Uma vez" className={estiloCampo} readOnly />
        ) : (
          <input name="dias" type="number" min={1} max={365} placeholder="igual ao do tipo" className={estiloCampo} />
        )}
      </label>
      <div className="col-span-2 @3xl/painel:col-span-4">
        <Botao type="submit" variante="secundario" carregando={pendente} textoCarregando="Salvando...">
          Salvar exceção
        </Botao>
      </div>
      <div className="col-span-2 @3xl/painel:col-span-4">
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

export function BotaoRemoverPrecoRegiao({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState(removerPrecoRegiao, null);
  return (
    <form action={acao} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Botao type="submit" variante="texto" className="text-perigo" carregando={pendente} textoCarregando="Removendo...">
        Remover
      </Botao>
      {estado?.erro && <Retorno estado={estado} />}
    </form>
  );
}

export function BotaoCancelarDestaque({ id, texto = "Cancelar destaque" }: { id: string; texto?: string }) {
  const [estado, acao, pendente] = useActionState(cancelarDestaqueAdmin, null);
  const [aberto, setAberto] = useState(false);
  if (!aberto) {
    return (
      <Botao variante="texto" className="text-perigo" onClick={() => setAberto(true)}>
        {texto}
      </Botao>
    );
  }
  return (
    <form action={acao} className="flex flex-col gap-2 rounded-card bg-perigo-fundo p-3">
      <input type="hidden" name="id" value={id} />
      <label className="text-sm font-medium text-perigo">
        Motivo do cancelamento
        <input name="motivo" maxLength={300} placeholder="ex.: pedido do vendedor" className={estiloCampo} />
      </label>
      <p className="text-legenda text-perigo">
        Se foi pago, a devolução do dinheiro é feita no Asaas. Se ainda não foi pago, a cobrança é apagada no Asaas.
      </p>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" variante="perigo" carregando={pendente} textoCarregando="Cancelando...">
          Sim, cancelar
        </Botao>
        <Botao variante="secundario" onClick={() => setAberto(false)} disabled={pendente}>
          Voltar
        </Botao>
      </div>
      <Retorno estado={estado} />
    </form>
  );
}
