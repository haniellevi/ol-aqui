"use client";

import { Aviso, Cartao } from "@/components/admin/ui";
import { useGestaoForm } from "@/components/admin/form-gestao";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { Resumo } from "@/components/ui/summary";
import { registrarRetencao } from "./retencoes-actions";

export type Retencao = {
  tipo: "anuncio" | "pedido"; id: string; titulo: string; estado_comercial: string;
  estado: "retido" | "revisao_manual_pendente"; motivo: string | null; autor: string | null; criado_em: string | null;
  ultima_revisao: { motivo: string; autor: string; criado_em: string } | null;
  retencao_id: string; retencao_motivo: string | null; retencao_em: string | null;
};
const instante = (v: string) => new Date(v).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });

export function RevisaoRetencao({ item, consulta }: { item: Retencao; consulta: string }) {
  const [estado, enviar, pendente] = useGestaoForm(registrarRetencao);
  const confirmar = useConfirmar();
  const liberada = item.estado === "revisao_manual_pendente";
  return <Cartao className="space-y-1 px-2 py-1 [overflow-wrap:anywhere]">
    <h3 className="text-base font-semibold text-beringela">{item.tipo === "anuncio" ? "Anúncio" : "Pedido Radar"}: {item.titulo}</h3>
    <p className="text-sm font-semibold">{liberada ? "Liberação registrada. Revisão manual pendente." : "Retido para análise jurídica."}</p>
    <p className="text-sm">Motivo da retenção: {item.retencao_motivo || "Sem motivo registrado."}</p>
    <p className="text-legenda text-texto-suave">Código do item: {item.id}</p>
    <p className="text-legenda text-texto-suave">Retenção {item.retencao_id}{item.retencao_em ? ` · ${instante(item.retencao_em)}` : " · Data e hora indisponíveis"}</p>
    <p className="text-sm text-texto-suave">Estado preservado: {item.estado_comercial}. Dados, fotos e referências continuam guardados.</p>
    {item.motivo && <p className="text-sm">Motivo da liberação: {item.motivo}</p>}
    {item.autor && item.criado_em && <p className="text-legenda text-texto-suave">Registrado por {item.autor} em {instante(item.criado_em)}.</p>}
    {item.ultima_revisao && <p className="text-sm">Última revisão: {item.ultima_revisao.motivo} ({item.ultima_revisao.autor}, {instante(item.ultima_revisao.criado_em)}).</p>}
    <details className="border-t border-borda">
      <Resumo>{liberada ? "Revisar item" : "Registrar liberação"}<span className="sr-only"> ({item.titulo})</span></Resumo>
      <p className="my-2 text-sm">A revisão continuará pendente até uma decisão sobre o destino. Esta ação não publica, restaura ou apaga o item.</p>
      <form method="post" className="space-y-2 pb-1" onSubmit={confirmarAntes(confirmar, {
        titulo: liberada ? "Registrar revisão?" : "Registrar liberação da retenção?",
        texto: <>
          <span className="block break-words">{item.titulo}</span>
          <span className="block break-all">Código: {item.id}. Retenção: {item.retencao_id}.</span>
          <span className="block break-words">Motivo da retenção própria: {item.retencao_motivo || "Sem motivo registrado."}</span>
          <span className="block">O item mantém o estado atual. Dados, fotos e histórico ficam preservados para revisão manual.</span>
        </>,
        acao: "Registrar",
      }, enviar)}>
        <input type="hidden" name="consulta" value={consulta} />
        <input type="hidden" name="id" value={item.id} />
        <input type="hidden" name="tipo" value={item.tipo} />
        <input type="hidden" name="retencao" value={item.retencao_id} />
        <input type="hidden" name="acao" value={liberada ? "revisar" : "liberar"} />
        <Campo tamanho="toque" rotulo={liberada ? "Motivo e observações da revisão" : "Motivo da liberação"} id={`motivo-${item.tipo}-${item.id}`} autoComplete="off" name="motivo" minLength={3} maxLength={300} required />
        <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full" carregando={pendente}>{liberada ? "Registrar revisão pendente" : "Liberar para revisão manual"}</Botao>
        {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
        {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
      </form>
    </details>
  </Cartao>;
}
