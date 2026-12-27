import { MODELOS_LOJISTA } from "@/lib/aki/lojista";
import { OPCOES_MODELOS_IA } from "@/lib/ia-modelos";
import { centavosDe, paraReaisInput } from "@/lib/admin/formato";

// Converte valores das configurações entre o banco (jsonb) e os campos do painel.
export type TipoValor = "numero" | "centavos" | "lista_de_numeros" | "texto" | "lista" | "mapa" | "json" | "simnao";

/** Chaves com tipo fixo. Chave fora daqui usa tipoDe(valor atual). */
export const CATALOGO: Record<string, TipoValor> = {
  "radar.prazos_horas": "lista_de_numeros",
  "avulso.preco_centavos": "centavos",
  "busca.atalho_centavos": "centavos",
  "robo.orcamento_mensal_centavos": "centavos",
  "radar_ia.orcamento_mensal_centavos": "centavos",
};

/** Tipo que vale para o formulário e para a gravação: o do catálogo, senão o do valor atual. */
export function tipoDaChave(chave: string, valor: unknown): TipoValor {
  return Object.hasOwn(CATALOGO, chave) ? CATALOGO[chave] : tipoDe(valor);
}

export function tipoDe(valor: unknown): TipoValor {
  if (typeof valor === "boolean") return "simnao";
  if (typeof valor === "number") return "numero";
  if (typeof valor === "string" || valor === null) return "texto";
  if (Array.isArray(valor) && valor.every((v) => typeof v === "string")) return "lista";
  if (Array.isArray(valor) && valor.every((v) => typeof v === "number")) return "lista_de_numeros";
  if (valor && typeof valor === "object" && !Array.isArray(valor) && Object.values(valor).every((v) => typeof v === "number")) return "mapa";
  return "json";
}

const MILHAR_OU_DECIMAL = /^-?(\d{1,3}(\.\d{3})+|\d+)(,\d+)?$/;
/** Reais digitados: "9,90", "990", "1.490" ou "1.490,5". Sem sinal, sem ponto decimal. */
const MOEDA_REAIS = /^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/;

/**
 * Número digitado em português: "1.500" = 1500, "100.000" = 100000, "1,5" = 1.5.
 * Ponto só vale como separador de milhar; "1.5" é recusado para não virar 15 nem 1,5 sem aviso.
 */
export function numeroDoTexto(t: string): number {
  if (!t) throw new Error("Digite um número.");
  if (!MILHAR_OU_DECIMAL.test(t)) {
    if (t.includes(".")) throw new Error("Use ponto só para milhar, ex.: 1.500. Para decimal, use vírgula, ex.: 1,5.");
    throw new Error("Digite um número.");
  }
  return Number(t.replace(/\./g, "").replace(",", "."));
}

/** Texto do formulário → jsonb. Lança Error com mensagem amigável. */
export function valorDoForm(tipo: TipoValor, bruto: string): unknown {
  const t = bruto.trim();
  switch (tipo) {
    case "numero":
      return numeroDoTexto(t);
    case "centavos": {
      // A pessoa digita reais ("9,90" ou "1.490"); o banco guarda centavos inteiros (990 e 149000).
      // Ponto só vale como milhar: "9.9" seria lido como R$ 99, então é recusado.
      if (!MOEDA_REAIS.test(t)) throw new Error("Digite o valor em reais, com vírgula. Ex.: 9,90.");
      const n = centavosDe(t);
      if (n === null || !Number.isSafeInteger(n)) throw new Error("Digite o valor em reais, com vírgula. Ex.: 9,90.");
      return n;
    }
    case "lista_de_numeros": {
      const linhas = t.split("\n").map((s) => s.trim()).filter(Boolean);
      if (linhas.length === 0) throw new Error("Informe pelo menos um prazo em horas, um por linha.");
      return linhas.map((linha) => {
        if (!/^\d+$/.test(linha) || Number(linha) <= 0) {
          throw new Error(`Prazo inválido: "${linha}". Use horas inteiras maiores que zero, uma por linha.`);
        }
        return Number(linha);
      });
    }
    case "texto":
      return t === "" ? null : t;
    case "simnao":
      if (t !== "true" && t !== "false") throw new Error("Escolha Sim ou Não.");
      return t === "true";
    case "lista":
      return t
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
    case "mapa": {
      // uma linha por item: "veiculo = 5000000"
      const obj: Record<string, number> = {};
      for (const linha of t.split("\n").map((s) => s.trim()).filter(Boolean)) {
        const [k, v] = linha.split("=").map((s) => s.trim());
        let n: number;
        try {
          n = numeroDoTexto(v ?? "");
        } catch {
          throw new Error(`Linha inválida: "${linha}". Use: chave = número`);
        }
        if (!k) throw new Error(`Linha inválida: "${linha}". Use: chave = número`);
        obj[k] = n;
      }
      return obj;
    }
    default:
      try {
        return JSON.parse(t);
      } catch {
        throw new Error("JSON inválido.");
      }
  }
}

export function valorParaForm(tipo: TipoValor, valor: unknown): string {
  switch (tipo) {
    case "numero":
    case "simnao":
      return String(valor);
    case "centavos":
      return typeof valor === "number" ? paraReaisInput(valor) : "";
    case "texto":
      return (valor as string | null) ?? "";
    case "lista":
      return (valor as string[]).join("\n");
    case "lista_de_numeros":
      // Valor estragado no banco (mapa, por exemplo) abre como lista dos seus números, sem quebrar a tela.
      return (Array.isArray(valor) ? valor : valor && typeof valor === "object" ? Object.values(valor) : []).join("\n");
    case "mapa":
      return Object.entries(valor as Record<string, number>)
        .map(([k, v]) => `${k} = ${v}`)
        .join("\n");
    default:
      return JSON.stringify(valor, null, 2);
  }
}

export const NOMES_GRUPO: Record<string, string> = {
  anuncios: "Catálogo e fotos",
  vitrine: "Vitrine",
  verificacao: "Verificação de lojas",
  busca: "Busca",
  funil: "Captação",
  hoje: "Tarefas de hoje",
  visitas: "Medição de visitas",
  planos: "Planos e avulsos",
  radar: "Radar de Negócios",
  moderacao: "Moderação",
  cobranca: "Cobrança",
  robo: "Assistente Lia",
  ia: "Modelos de IA",
  aki_lojistas: "Lia para lojistas",
  conversas: "Conversas",
  geral: "Geral",
};

/** Dica exibida embaixo de campos em centavos. */
export const emCentavos = (chave: string) => chave.includes("centavos");

export type Opcao = { valor: string; nome: string };

/** Configurações que guardam o código de um plano: as opções vêm da tabela planos. */
export const CHAVES_DE_PLANO = new Set(["pf.plano_apos_teste", "pf.plano_inicial", "loja.plano_teste"]);
/** Configurações que guardam um modelo do catálogo do robô. */
export const CHAVES_DE_MODELO = new Set(["robo.modelo_conversa", "robo.modelo_foto"]);

/**
 * Chaves que mudam cobrança, mensagem a pessoas ou regra para todos: o formulário pede confirmação
 * mostrando o valor antigo e o novo. Lista candidata do mapa, a confirmar com o dono.
 */
export const CHAVES_COM_CONFIRMACAO = new Set<string>([
  "anuncio.fotos_minimo", "asaas.ambiente", "assinatura.aviso_vencimento_dias",
  "assinatura.periodos", "avulso.dias", "avulso.preco_centavos", "avulso.publico",
  "cobranca.cancelar_pendente_horas", "cobranca.pendentes_max", "cobranca.vencimento_dias",
  "compliance.email", "compliance.meses_historico", "conversas.ativa", "conversas.guarda_dias",
  "destaque.cancelar_pendente_horas", "destaque.pendentes_max", "destaque.reserva_minutos",
  "destaque.reserva_renovacoes_max", "destaque.reservas_max_por_vendedor",
  "destaque.subir_intervalo_horas", "fotos.origem", "funil.etapa_ao_cadastrar",
  "funil.etapa_ao_pagar", "hoje.msg_cobranca_vencida", "hoje.msg_loja_sem_anuncio",
  "hoje.msg_teste_acabando", "ia.modelo.categorizacao", "ia.modelo.melhoria", "ia.modelo.moderacao",
  "ia.modelo.radar", "ia.modelo.verificacao", "loja.plano_teste", "mensagens.vencido_dias_max",
  "moderacao.denuncias_para_ocultar", "moderacao.ia_ativa", "moderacao.palavras_bloqueadas",
  "moderacao.termos_sensiveis_anuncios", "pf.plano_apos_teste", "pf.plano_inicial",
  "radar.aviso.indicacao.texto", "radar.aviso.indicacao.titulo", "radar.aviso.pedido_novo.texto",
  "radar.aviso.pedido_novo.titulo", "radar.aviso.prazo_acabou.texto",
  "radar.aviso.prazo_acabou.titulo", "radar.aviso.prazo_sem_propostas.texto",
  "radar.aviso.proposta_escolhida.texto", "radar.aviso.proposta_escolhida.titulo",
  "radar.aviso.proposta_nova.texto", "radar.aviso.proposta_nova.titulo",
  "radar.aviso.radar_novidade.texto", "radar.aviso.radar_novidade.titulo",
  "radar.aviso.vai_vencer.texto", "radar.aviso.vai_vencer.titulo",
  "radar.aviso.vai_vencer_ultimo.texto", "radar.avisos_escolha", "radar.avisos_ligados",
  "radar.avisos_lojas_max_por_pedido", "radar.avisos_lojas_por_comprador_dia",
  "radar.avisos_lojas_por_dia", "radar.dias_pedido", "radar.extensoes_max",
  "radar.indicacoes_por_dia", "radar.lembrete_dias", "radar.max_propostas_padrao",
  "radar.pedidos_abertos_max", "radar.pedidos_por_dia", "radar.prazos_horas", "radar.whatsapp_ativo",
  "radar_ia.ativa", "radar_ia.ja_comprei_ativa", "radar_ia.novidades_ativa",
  "radar_ia.novidades_por_rodada", "radar_ia.orcamento_mensal_centavos", "radar_ia.parecidos_ativa",
  "radar_ia.perguntas_ativa", "radar_ia.usos_por_dia", "radar_ia.vitrine_ativa",
  "robo.anthropic_esforco", "robo.ativo", "robo.aviso_ia", "robo.boas_vindas", "robo.cotacao_dolar",
  "robo.limite_diario_pessoa", "robo.lojista_creditos_full", "robo.lojista_creditos_gratis",
  "robo.lojista_creditos_promocional", "robo.lojista_creditos_slim", "robo.lojista_modelo_imagem",
  "robo.lojista_modelo_texto", "robo.lojista_tentativas_dia", "robo.max_geracoes_imagem_mes",
  "robo.modelo_conversa", "robo.modelo_foto", "robo.orcamento_mensal_centavos",
  "robo.provedor_conversa", "robo.provedor_foto", "robo.temas_proibidos", "termos.aviso_novo_texto",
  "termos.aviso_novo_titulo", "termos.aviso_texto", "termos.aviso_titulo", "teste.dias",
  "verificacao.amostra", "verificacao.dias_revisao_total", "verificacao.ia_ativa",
  "verificacao.prazo_equipe_horas", "verificacao.reconferencia_ativa", "verificacao.whatsapp_equipe",
  "verificacao.whatsapp_loja", "vitrine_ia.ativa", "vitrine_ia.categorizacao_ativa",
  "vitrine_ia.categorizacao_por_dia", "vitrine_ia.melhoria_ativa", "vitrine_ia.melhorias_mes",
]);

/** Configurações que só aceitam valores fixos: aparecem como lista de escolha. */
export const OPCOES_FIXAS: Record<string, Opcao[]> = {
  ...MODELOS_LOJISTA,
  ...OPCOES_MODELOS_IA,
  "asaas.ambiente": [
    { valor: "sandbox", nome: "Teste (sandbox): não cobra de verdade" },
    { valor: "producao", nome: "Produção: cobra de verdade" },
  ],
  "avulso.publico": [
    { valor: "pf", nome: "Pessoa física" },
    { valor: "todos", nome: "Todos" },
  ],
  "robo.provedor_conversa": PROVEDORES(),
  "robo.provedor_foto": PROVEDORES(),
  "robo.anthropic_esforco": [
    { valor: "low", nome: "Baixo (mais barato e rápido)" },
    { valor: "medium", nome: "Médio" },
    { valor: "high", nome: "Alto (mais caro)" },
  ],
};

function PROVEDORES(): Opcao[] {
  return [
    { valor: "anthropic", nome: "Anthropic" },
    { valor: "openrouter", nome: "OpenRouter" },
    { valor: "openai", nome: "OpenAI" },
  ];
}

/** Limites da Lia para lojistas: o banco corta acima do teto e lê só a regra geral. */
const LIMITES_AKI_LOJISTA: Record<string, number> = {
  "robo.lojista_creditos_gratis": 1000,
  "robo.lojista_creditos_slim": 1000,
  "robo.lojista_creditos_full": 1000,
  "robo.lojista_creditos_promocional": 1000,
  "robo.lojista_tentativas_dia": 1000,
  "robo.max_geracoes_imagem_mes": 100000,
};

export function maximoAkiLojista(chave: string): number | undefined {
  return Object.hasOwn(LIMITES_AKI_LOJISTA, chave) ? LIMITES_AKI_LOJISTA[chave] : undefined;
}

export function akiLojistaGlobal(chave: string): boolean {
  return maximoAkiLojista(chave) !== undefined || Object.hasOwn(MODELOS_LOJISTA, chave);
}
