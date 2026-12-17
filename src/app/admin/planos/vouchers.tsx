"use client";

import { enviarSemLimpar } from "../textos/enviar-sem-limpar";

import { useActionState, useEffect, useRef } from "react";
import { Aviso } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { diaLimiteCupom } from "@/lib/cupons";
import { salvarVoucher } from "./voucher-actions";

export type CampanhaVoucher = { id: string; codigo: string; valido_ate: string | null; duracao_dias: number; ativo: boolean };

export function FormVoucher({ campanha }: { campanha?: CampanhaVoucher }) {
  const [estado, acao, pendente] = useActionState(salvarVoucher, null);
  const chave = campanha?.id ?? "novo";
  const dia = diaLimiteCupom(campanha?.valido_ate ?? null);

  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!campanha && estado?.ok) form.current?.reset();
  }, [estado, campanha]);

  return (
    <form ref={form} action={acao} onSubmit={enviarSemLimpar(acao)} aria-label={campanha ? `Editar ${campanha.codigo}` : "Novo cupom"} className="grid min-w-0 items-end gap-2 @sm/painel:grid-cols-2">
      {campanha
        ? <input type="hidden" name="id" value={campanha.id} />
        : <Campo id="cupom-novo-codigo" rotulo="Código do cupom" name="codigo" required minLength={4} maxLength={32} autoComplete="off" tamanho="toque" dica="Use de 4 a 32 letras sem acento, números ou hífens." className="col-span-full" />}
      <Campo
        id={`cupom-${chave}-dias`}
        rotulo="Dias de acesso"
        name="duracao_dias"
        type="number"
        min={1}
        max={2_147_483_647}
        step={1}
        required
        defaultValue={campanha?.duracao_dias}
        tamanho="toque"
      />
      <Campo id={`cupom-${chave}-validade`} rotulo="Ativar até" name="validade" type="date" opcional defaultValue={dia} tamanho="toque" />
      {campanha
        ? <label className="flex min-h-toque items-center gap-2 text-sm">
          <input name="ativo" type="checkbox" defaultChecked={campanha.ativo} className="size-5 accent-laranja-escuro" /> Permitir ativações
        </label>
        : <p className="col-span-full text-sm text-texto-suave">O cupom fica ativo assim que você o cria.</p>}
      <Botao type="submit" variante={campanha ? "secundario" : "primario"} tamanho={campanha ? "toque" : "acao"} carregando={pendente} className="justify-self-end">
        {campanha ? "Salvar cupom" : "Criar cupom"}
      </Botao>
      {(estado?.erro || estado?.ok) && <div className="col-span-full">
        <Aviso tipo={estado.erro ? "erro" : "ok"}>{estado.erro ?? estado.ok}</Aviso>
      </div>}
    </form>
  );
}
