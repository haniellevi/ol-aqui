"use client";

import { useActionState, useState } from "react";
import { Aviso } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { NativeSelect } from "@/components/ui/native-select";
import { duracaoGratuita, fimEm90Dias } from "@/lib/admin/gratuidade";
import type { Gratuidade } from "@/lib/dados/gratuidade";
import { enviarSemLimpar } from "../textos/enviar-sem-limpar";
import { salvarGratuidade } from "./gratuidade-actions";

type Campanha = Gratuidade & { ativa: boolean };
type Regiao = { id: string; nome: string; ativa: boolean };
type Plano = { codigo: string; nome: string };
type Dados = { regioes: Regiao[]; planos: Plano[]; campanhas: Campanha[]; hoje: string };

const dia = (data: string) => data.split("-").reverse().join("/");

function situacao(c: Campanha | undefined, hoje: string) {
  if (!c) return "Sem campanha";
  if (!c.ativa) return "Pausada";
  if (c.fim < hoje) return "Encerrada";
  return c.inicio > hoje ? "Agendada" : "Em vigor";
}

export function GratuidadeLojas({ regioes, planos, campanhas, hoje }: Dados) {
  const [id, selecionar] = useState("");
  const [estado, acao, pendente] = useActionState(salvarGratuidade, null);
  const [mostrarResultado, mostrar] = useState(false);
  const regiao = regioes.find(r => r.id === id);
  const porRegiao = new Map(campanhas.map(c => [c.microrregiao_id, c]));
  const campanha = porRegiao.get(id);
  return (
    <section className="@container/painel grid min-w-0 gap-3 text-sm [overflow-wrap:anywhere]" aria-label="Gratuidade para lojas">
      <p>Cada região tem um período de gratuidade. O prazo termina no mesmo dia para todas as lojas, inclusive para quem entrar depois.</p>
      <label className="font-medium">
        Região da loja
        <NativeSelect value={id} disabled={pendente || !regioes.length} onChange={e => { selecionar(e.target.value); mostrar(false); }} className="mt-1">
          <option value="">Escolha a região</option>
          {regioes.map(r => (
            <option key={r.id} value={r.id}>
              {r.nome} · {situacao(porRegiao.get(r.id), hoje)}{!r.ativa && " · Região inativa"}
            </option>
          ))}
        </NativeSelect>
      </label>
      {!regioes.length && <p>Cadastre uma região antes de agendar a gratuidade.</p>}
      {regiao && (
        <form action={acao} onSubmit={enviarSemLimpar(acao, () => { mostrar(true); return true; })} onChange={() => mostrar(false)}>
          <fieldset disabled={pendente} className="grid min-w-0 gap-2 rounded-card border border-borda bg-cartao p-3">
            <Editor key={[id, campanha?.ativa].join()} regiao={regiao} campanha={campanha} planos={planos} hoje={hoje} pendente={pendente} aoEditar={() => mostrar(false)} />
            {mostrarResultado && !pendente && estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
            {mostrarResultado && !pendente && estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
          </fieldset>
        </form>
      )}
    </section>
  );
}

function Editor({ regiao, campanha, planos, hoje, pendente, aoEditar }: {
  regiao: Regiao; campanha?: Campanha; planos: Plano[]; hoje: string; pendente: boolean; aoEditar: () => void;
}) {
  const [modo, mudarModo] = useState<"ativar" | "pausar">("ativar");
  const [inicio, setInicio] = useState(campanha?.inicio ?? hoje);
  const [fim, setFim] = useState(campanha?.fim ?? fimEm90Dias(hoje));
  const [plano, setPlano] = useState(campanha?.plano_codigo ?? (planos.length === 1 ? planos[0].codigo : ""));
  const pausar = modo === "pausar" && !!campanha?.ativa;
  const dias = duracaoGratuita(inicio, fim);
  const escolhido = planos.find(p => p.codigo === plano);
  const podeAtivar = regiao.ativa && !!escolhido && dias > 0 && fim >= hoje;

  return (
    <>
      <input type="hidden" name="regiao" value={regiao.id} />
      {campanha && (
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <p><strong>{situacao(campanha, hoje)}</strong> · {dia(campanha.inicio)} a {dia(campanha.fim)}</p>
          {campanha.ativa && campanha.fim >= hoje && (
            <Botao type="button" variante="texto" tamanho="toque" onClick={() => { aoEditar(); mudarModo(pausar ? "ativar" : "pausar"); }}>
              {pausar ? "Voltar à edição" : "Pausar campanha"}
            </Botao>
          )}
        </div>
      )}
      {pausar ? (
        <>
          <input type="hidden" name="plano" value={campanha.plano_codigo} />
          <input type="hidden" name="inicio" value={campanha.inicio} />
          <input type="hidden" name="fim" value={campanha.fim} />
          <p>Ao pausar em {regiao.nome}, voltam a valer os limites de cada loja. Anúncios acima do limite podem ser pausados.</p>
        </>
      ) : (
        <>
          <label className="font-medium">
            Plano gratuito durante a campanha
            <NativeSelect required name="plano" value={escolhido?.codigo ?? ""} onChange={e => setPlano(e.target.value)} className="mt-1">
              <option value="">Escolha um plano com Radar</option>
              {planos.map(p => <option key={p.codigo} value={p.codigo}>{p.nome}</option>)}
            </NativeSelect>
          </label>
          {!planos.length && <Aviso tipo="erro">Ative um plano comercial para lojas com anúncios e Radar.</Aviso>}
          <div className="grid min-w-0 gap-2 @xs/painel:grid-cols-2">
            <Campo rotulo="Início" type="date" name="inicio" tamanho="toque" required value={inicio} onChange={e => setInicio(e.target.value)} />
            <Campo rotulo="Último dia grátis" type="date" name="fim" tamanho="toque" required min={inicio || hoje} value={fim} onChange={e => setFim(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center justify-between">
            <span role="status">{!dias || fim < hoje ? "Confira o período." : dias === 1 ? "1 dia" : dias + " dias"}</span>
            <Botao type="button" tamanho="toque" variante="texto" disabled={!inicio} onClick={() => { aoEditar(); setFim(fimEm90Dias(inicio)); }}>Usar 90 dias</Botao>
          </div>
          {podeAtivar && <p><strong>{escolhido.nome}</strong> sem assinatura paga em {regiao.nome} de {dia(inicio)} a {dia(fim)}. A verificação do Radar continua valendo.</p>}
          {podeAtivar && campanha?.ativa && campanha.fim >= hoje && (
            campanha.inicio <= hoje && inicio > hoje
              ? <p role="status" className="font-medium text-aviso">Salvar interrompe a gratuidade atual até o novo início.</p>
              : (fim < campanha.fim || plano !== campanha.plano_codigo || inicio > campanha.inicio) &&
                <p role="status" className="font-medium text-aviso">A nova configuração substitui a anterior para todas as lojas da região.</p>
          )}
          <p className="text-texto-suave">Destaques pagos e cobranças anteriores ficam fora. Ao terminar, cada loja volta ao plano a que tiver direito, sem cobrança automática. Anúncios excedentes podem ser pausados.</p>
        </>
      )}
      <input type="hidden" name="acao" value={pausar ? "pausar" : "ativar"} />
      <label className="flex min-h-toque items-center gap-2 border-t border-borda font-medium">
        <input key={[pausar, inicio, fim, plano, campanha?.ativa, campanha?.inicio, campanha?.fim, campanha?.plano_codigo].join()} type="checkbox" name="confirmar" required className="size-5 shrink-0 accent-laranja-escuro" />
        {pausar ? "Confirmo a pausa" : "Conferi a região, o plano e as datas"}
      </label>
      <Botao type="submit" variante={pausar ? "perigo" : "primario"} tamanho="toque" carregando={pendente} disabled={!pausar && !podeAtivar}>
        {pausar ? "Confirmar pausa" : inicio > hoje ? "Agendar gratuidade" : "Aplicar gratuidade"}
      </Botao>
    </>
  );
}
