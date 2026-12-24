"use client";

import { enviarSemLimpar } from "../textos/enviar-sem-limpar";

import { useActionState, useState } from "react";
import { Aviso } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import type { Plano } from "./form-plano";
import { salvarPromocional } from "./actions";

export function FormPromocional({ plano }: { plano: Plano }) {
  const [estado, acao, pendente] = useActionState(salvarPromocional, null);
  const [radar, setRadar] = useState(plano.acesso_radar);

  return (
    <section aria-labelledby="titulo-promocional" className="space-y-2 [overflow-wrap:anywhere]">
      <h2 id="titulo-promocional" className="text-base font-semibold text-beringela">Plano {plano.nome}</h2>
      <p className="text-sm text-texto-suave">
        As mudanças valem também para quem já ativou um cupom. Deixe os limites em branco para liberar o uso sem limite.
      </p>
      <form action={acao} onSubmit={enviarSemLimpar(acao)} className="grid gap-2">
        <Limite recurso="Publicar anúncios" permissao="publicar_anuncios" nome="limite_anuncios" rotulo="Limite de anúncios" valor={plano.limite_anuncios} />
        <fieldset className="grid min-w-0 gap-2 border-t border-borda pt-1">
          <legend className="text-sm font-semibold text-beringela">Radar de Negócios</legend>
          <div className="grid items-end gap-2 @2xs/painel:grid-cols-2">
            <label className="flex min-h-toque items-center gap-2 text-sm">
              <input type="checkbox" name="acesso_radar" checked={radar} onChange={(e) => setRadar(e.target.checked)} className="size-5 shrink-0 accent-laranja-escuro" />
              Acessar o Radar
            </label>
            <Campo rotulo="Propostas por mês" name="propostas_radar_mes" type="number" min={0} step={1} tamanho="toque" disabled={!radar} defaultValue={plano.propostas_radar_mes ?? ""} />
          </div>
          <label className="flex min-h-toque items-center gap-2 text-sm">
            <input type="checkbox" name="aviso_radar_na_hora" defaultChecked={plano.aviso_radar_na_hora} disabled={!radar} className="size-5 shrink-0 accent-laranja-escuro" />
            Receber aviso na hora de um novo pedido
          </label>
          <p className="text-sm text-texto-suave">Continuam valendo as regras de verificação do Radar.</p>
        </fieldset>
        <fieldset className="grid min-w-0 gap-2 border-t border-borda pt-1">
          <legend className="text-sm font-semibold text-beringela">Vitrine da loja</legend>
          <label className="flex min-h-toque items-center gap-2 text-sm">
            <input type="checkbox" name="vitrine_foto_fachada" defaultChecked={plano.vitrine_foto_fachada} className="size-5 shrink-0 accent-laranja-escuro" />
            Permitir envio de imagem de capa
          </label>
          <Limite recurso="Criar seções próprias" permissao="vitrine_secoes" nome="vitrine_secoes_max" rotulo="Limite de seções" valor={plano.vitrine_secoes_max} />
          <Limite recurso="Fixar produtos no topo" permissao="vitrine_fixados" nome="vitrine_fixados_max" rotulo="Limite de produtos fixados" valor={plano.vitrine_fixados_max} />
        </fieldset>
        <Botao type="submit" variante="secundario" tamanho="toque" className="justify-self-end" carregando={pendente}>Salvar recursos</Botao>
        {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
        {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
      </form>
    </section>
  );
}

function Limite({ recurso, permissao, nome, rotulo, valor }: { recurso: string; permissao: string; nome: string; rotulo: string; valor: number | null }) {
  const [habilitado, setHabilitado] = useState(valor !== 0);
  return (
    <div className="grid items-end gap-2 @2xs/painel:grid-cols-2">
      <label className="flex min-h-toque items-center gap-2 text-sm">
        <input type="checkbox" name={permissao} checked={habilitado} onChange={(e) => setHabilitado(e.target.checked)} className="size-5 shrink-0 accent-laranja-escuro" />
        {recurso}
      </label>
      <Campo rotulo={rotulo} name={nome} type="number" min={1} step={1} tamanho="toque" disabled={!habilitado} defaultValue={valor || ""} />
    </div>
  );
}
