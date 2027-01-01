import { ChevronDown } from "lucide-react";
import { emCentavos, nomesDosDias, tipoDaChave, valorParaForm, type Opcao } from "@/lib/admin/config";
import { permiteExcecaoRegional } from "@/lib/admin/config-visibilidade";
import { inteiro, quando, reais } from "@/lib/admin/formato";
import { TextoConfiguracao } from "@/components/admin/texto-configuracao";
import { FormConfig, FormExcecao, RemoverExcecao } from "./form-config";

export type Config = {
  id: string;
  chave: string;
  microrregiao_id: string | null;
  valor: unknown;
  descricao: string | null;
  publico: boolean;
  atualizado_em: string;
};

const TITULOS: Record<string, string> = {
  "assinatura.aviso_vencimento_dias": "Aviso antes do vencimento",
  "assinatura.periodos": "Períodos e descontos",
  "avulso.dias": "Duração do anúncio avulso",
  "avulso.preco_centavos": "Preço do anúncio avulso",
  "avulso.publico": "Quem pode anunciar avulso",
  "destaque.cancelar_pendente_horas": "Prazo para pagar o destaque",
  "destaque.pendentes_max": "Destaques pendentes por vendedor",
  "destaque.reserva_minutos": "Reserva da vaga de destaque",
  "destaque.reserva_renovacoes_max": "Renovações da reserva",
  "destaque.reservas_max_por_vendedor": "Reservas por vendedor",
  "destaque.subir_intervalo_horas": "Intervalo entre subidas",
  "destaque.subir_resultado_dias": "Medição após subir o anúncio",
  "loja.plano_teste": "Plano de teste da loja",
  "mensagens.vencido_dias_max": "Prazo para avisar sobre plano vencido",
  "pf.plano_inicial": "Plano inicial da pessoa física",
  "pf.plano_apos_teste": "Plano da pessoa física após o teste",
  "planos.perguntas_frequentes": "Perguntas sobre planos",
  "teste.dias": "Duração do teste grátis",
  "contato.whatsapp_suporte": "WhatsApp do suporte",
  "contato.email_suporte": "E-mail do suporte",
  "compliance.email": "E-mail do canal jurídico",
  "compliance.consulta_minutos": "Duração da consulta",
  "compliance.meses_historico": "Período do histórico em meses",
  "compliance.max_linhas_historico": "Limite de linhas do histórico",
  "moderacao.palavras_bloqueadas": "Palavras bloqueadas no Radar",
  "moderacao.ia_ativa": "Análise automática de pendências antigas",
  "premiado.dias_captura": "Dias de pegar o número",
  "premiado.numeros_captura": "Números por pegar o número do dia",
  "premiado.numeros_indicou": "Números para quem indica",
  "premiado.numeros_indicado": "Números para o amigo indicado",
  "premiado.numeros_anuncio_primeiro": "Números pelo primeiro anúncio",
  "premiado.numeros_anuncio_outros": "Números pelos outros anúncios",
  "premiado.anuncio_dias_minimo": "Dias que o anúncio precisa ficar no ar",
  "premiado.numeros_loja": "Números por criar uma loja",
  "premiado.loja_anuncios_minimo": "Anúncios que a loja precisa ter",
  "premiado.numeros_radar": "Números pelo pedido no Radar",
  "premiado.numeros_vendido": "Números por anúncio vendido",
  "premiado.vendidos_maximo": "Máximo de vendidos que rendem",
  "premiado.limite_periodo": "Máximo de números por pessoa",
  "premiado.exigir_acao_real": "O amigo precisa usar o site",
  "premiado.indicacoes_dia_alerta": "Indicações por dia sem conferência",
};

function resumo({ valor, chave }: Config, opcoes?: Opcao[]) {
  if (tipoDaChave(chave, valor) === "dias_da_semana") return nomesDosDias(valor);
  if (valor == null || valor === "") return "Sem valor";
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (chave === "premiado.limite_periodo" && valor === 0) return "Sem limite";
  if (typeof valor === "number") {
    if (emCentavos(chave)) return reais(valor);
    const unidade = /dias(_max|_minimo)?$/.test(chave) ? (valor === 1 ? " dia" : " dias")
      : chave.endsWith("horas") ? " h" : chave.endsWith("minutos") ? " min" : "";
    return valor.toLocaleString("pt-BR", { maximumFractionDigits: 12 }) + unidade;
  }
  if (typeof valor === "object") {
    const n = Object.keys(valor).length;
    return n === 1 ? "1 item" : `${inteiro(n)} itens`;
  }
  if (chave === "avulso.publico" && (valor === "pf" || valor === "todos")) return valor === "pf" ? "Pessoa física" : "Todos";
  return opcoes?.find(o => o.valor === valor)?.nome ?? "Preenchido";
}

function valorRegional(c: Config, opcoes?: Opcao[]) {
  const tipo = tipoDaChave(c.chave, c.valor);
  if (tipo === "simnao" || tipo === "numero" || tipo === "centavos" || tipo === "dias_da_semana") return resumo(c);
  return opcoes?.find(o => o.valor === c.valor)?.nome ?? (valorParaForm(tipo, c.valor).replaceAll("\n", " · ") || "Sem valor");
}

export const classeAbrir = "flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 text-sm font-semibold text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden";
export const setaAjuste = <ChevronDown aria-hidden className="size-4 shrink-0 group-open/ajuste:rotate-180" />;

// Um ajuste do painel: o valor no resumo e, aberto, o formulário e as exceções por região.
// É a mesma linha em Configurações e nas telas próprias (ex.: Mercado Premiado, aba Regras).
export function LinhaAjuste({ config: c, excecoes: especiais = [], regioes, opcoes, semPlanos = false, radar = false }: {
  config: Config;
  excecoes?: Config[];
  regioes: { id: string; nome: string }[];
  opcoes?: Opcao[];
  semPlanos?: boolean;
  radar?: boolean;
}) {
  const nomesRegiao = new Map(regioes.map(r => [r.id, r.nome]));
  const tipo = tipoDaChave(c.chave, c.valor);
  const descricao = c.descricao?.replace(/\b(?:OLAKI|OLAQUI|OL-AQUI|OL-AKI)\b/gi, "Mercado da Região");
  const rotulo = Object.hasOwn(TITULOS, c.chave) ? TITULOS[c.chave] : descricao || c.chave;
  const regional = permiteExcecaoRegional(c.chave);
  // Exceções que já existem continuam visíveis (e removíveis) mesmo quando a chave não aceita exceção nova.
  const ocupadas = new Set(especiais.map(e => e.microrregiao_id));
  const livres = regional ? regioes.filter(r => !ocupadas.has(r.id)) : [];
  return (
    <details id={c.chave} className="group/ajuste scroll-mt-3 py-1 target:bg-selecao">
      <summary className={classeAbrir}>
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          <span className="min-w-0 flex-1 basis-36 @max-3xs/painel:basis-full">
            <TextoConfiguracao texto={rotulo} />
            {especiais.length > 0 && <span className="block text-legenda font-normal text-texto-suave">
              {especiais.length === 1 ? "1 exceção regional" : `${especiais.length} exceções regionais`}
            </span>}
          </span>
          {!radar && <span className={emCentavos(c.chave) ? "text-lg font-bold tabular-nums" : "text-sm font-normal text-texto-suave tabular-nums"}>
            {semPlanos ? "Planos indisponíveis" : resumo(c, opcoes)}
          </span>}
        </span>
        {setaAjuste}
      </summary>
      <div className="space-y-2 py-2">
        {descricao && rotulo !== descricao && <p className="text-sm text-texto-suave"><TextoConfiguracao texto={descricao} /></p>}
        {!radar && !semPlanos && <FormConfig id={c.id} chave={c.chave} tipo={tipo} valor={c.valor} opcoes={opcoes} rotulo={rotulo} versao={c.atualizado_em} />}
        {especiais.map(e => {
          const nome = nomesRegiao.get(e.microrregiao_id!) ?? "Região não identificada";
          const identificada = nomesRegiao.has(e.microrregiao_id!);
          return <section key={e.id} className="space-y-2 rounded-campo bg-selecao p-2">
            <h3 className="text-sm font-semibold text-beringela">{nome}</h3>
            {identificada && radar && <FormConfig id={e.id} chave={e.chave} tipo={tipoDaChave(e.chave, e.valor)} valor={e.valor} rotulo={`${rotulo} em ${nome}`} versao={e.atualizado_em} />}
            {!radar && <p className="text-sm">{valorRegional(e, opcoes)}</p>}
            {identificada && <RemoverExcecao id={e.id} regiao={nome} rotulo={rotulo} />}
          </section>;
        })}
        {!semPlanos && livres.length > 0 && <FormExcecao chave={c.chave} tipo={tipo} valor={c.valor} rotulo={rotulo} regioes={livres} opcoes={opcoes} />}
        <p className="text-legenda text-texto-suave">{c.publico ? "Visível no site" : "Só no sistema"} · {quando(c.atualizado_em)} · <TextoConfiguracao texto={c.chave} /></p>
      </div>
    </details>
  );
}
