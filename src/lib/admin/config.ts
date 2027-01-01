import { MODELOS_LOJISTA } from "@/lib/aki/lojista";
import { OPCOES_MODELOS_IA } from "@/lib/ia-modelos";
import { centavosDe, paraReaisInput } from "@/lib/admin/formato";

// Converte valores das configurações entre o banco (jsonb) e os campos do painel.
export type TipoValor = "numero" | "centavos" | "lista_de_numeros" | "dias_da_semana" | "texto" | "lista" | "mapa" | "json" | "simnao";

/** Chaves com tipo fixo. Chave fora daqui usa tipoDe(valor atual). */
export const CATALOGO: Record<string, TipoValor> = {
  "radar.prazos_horas": "lista_de_numeros",
  "avulso.preco_centavos": "centavos",
  "busca.atalho_centavos": "centavos",
  "robo.orcamento_mensal_centavos": "centavos",
  "radar_ia.orcamento_mensal_centavos": "centavos",
  "conversas.leitura_apos_decisao_dias": "numero",
  "falhas.rotina_sem_rodar_horas": "numero",
  "documentos.acesso_restrito": "simnao",
  "robo.exigir_sem_retencao": "simnao",
  "conversas.radar_exige_plano": "simnao",
  "whatsapp.exigir_confirmacao": "simnao",
  "whatsapp.codigos_por_numero_dia": "numero",
  "whatsapp.codigos_por_conta_dia": "numero",
  "denuncia.exigir_whatsapp": "simnao",
  "radar.contato_direto_aposentado": "simnao",
  "radar.whatsapp_texto_versao": "texto",
  // Mercado Premiado: editado em /admin/premiado.
  "premiado.ligado": "simnao",
  "premiado.exigir_acao_real": "simnao",
  "premiado.dias_captura": "dias_da_semana",
  "premiado.limite_periodo": "numero",
  "premiado.numeros_captura": "numero",
  "premiado.numeros_indicou": "numero",
  "premiado.numeros_indicado": "numero",
  "premiado.numeros_anuncio_primeiro": "numero",
  "premiado.numeros_anuncio_outros": "numero",
  "premiado.numeros_loja": "numero",
  "premiado.loja_anuncios_minimo": "numero",
  "premiado.numeros_radar": "numero",
  "premiado.numeros_vendido": "numero",
  "premiado.vendidos_maximo": "numero",
  "premiado.anuncio_dias_minimo": "numero",
  "premiado.indicacoes_dia_alerta": "numero",
  // Listas de texto: um item por linha. Se o valor guardado vier estragado (objeto), a tela abre como lista.
  "moderacao.palavras_bloqueadas": "lista",
  "moderacao.termos_sensiveis_anuncios": "lista",
  "planos.perguntas_frequentes": "lista",
  "radar.avisos_escolha": "lista",
  "radar.avisos_ligados": "lista",
  "robo.sugestoes": "lista",
  "robo.temas_proibidos": "lista",
  "vitrine.banner_cores": "lista",
  "vitrine.formas_pagamento": "lista",
};

/** Inteiros que o banco usa como dias ou horas. Fração e negativo são recusados; o teto segue o que o banco aplica. */
export const INTEIROS_DA_CHAVE: Record<string, { minimo: number; maximo?: number }> = {
  // O banco limita a 0..3650 (config_inteiro): acima disso cortaria em silêncio.
  "conversas.leitura_apos_decisao_dias": { minimo: 0, maximo: 3650 },
  // O banco trata valor menor que 1 como 48 em silêncio: zero não é gravado.
  "falhas.rotina_sem_rodar_horas": { minimo: 1 },
  // Zero = sem teto. O dia é o de Fortaleza. O banco só aplica até 9999: acima disso ficaria sem teto em silêncio.
  "whatsapp.codigos_por_numero_dia": { minimo: 0, maximo: 9999 },
  "whatsapp.codigos_por_conta_dia": { minimo: 0, maximo: 9999 },
  // Mercado Premiado. Zero desliga a ação (ou, no limite por pessoa, quer dizer sem limite).
  "premiado.limite_periodo": { minimo: 0, maximo: 100000 },
  "premiado.numeros_captura": { minimo: 0, maximo: 100 },
  "premiado.numeros_indicou": { minimo: 0, maximo: 100 },
  "premiado.numeros_indicado": { minimo: 0, maximo: 100 },
  "premiado.numeros_anuncio_primeiro": { minimo: 0, maximo: 100 },
  "premiado.numeros_anuncio_outros": { minimo: 0, maximo: 100 },
  "premiado.numeros_loja": { minimo: 0, maximo: 100 },
  "premiado.loja_anuncios_minimo": { minimo: 0, maximo: 100 },
  "premiado.numeros_radar": { minimo: 0, maximo: 100 },
  "premiado.numeros_vendido": { minimo: 0, maximo: 100 },
  "premiado.vendidos_maximo": { minimo: 0, maximo: 100 },
  "premiado.anuncio_dias_minimo": { minimo: 0, maximo: 100 },
  "premiado.indicacoes_dia_alerta": { minimo: 0, maximo: 100 },
};

/** Textos que não podem ficar vazios (o nome da versão vai junto de cada confirmação). */
export const TEXTOS_OBRIGATORIOS = new Set<string>(["radar.whatsapp_texto_versao"]);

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
    case "dias_da_semana": {
      // Um dia por linha, de 0 (domingo) a 6 (sábado), como o banco conta.
      const dias = t.split("\n").map((s) => s.trim()).filter(Boolean);
      if (dias.length === 0) throw new Error("Escolha pelo menos um dia da semana.");
      if (!dias.every((d) => /^[0-6]$/.test(d))) throw new Error("Escolha só dias da semana, de domingo a sábado.");
      return Array.from(new Set(dias.map(Number))).sort();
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
      // Valor estragado (objeto) ou vazio abre como lista dos seus itens, sem quebrar a tela.
      return (Array.isArray(valor) ? valor : valor && typeof valor === "object" ? Object.values(valor) : []).join("\n");
    case "lista_de_numeros":
    case "dias_da_semana":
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

/** Dias da semana como o banco conta: 0 é domingo e 6 é sábado. */
export const DIAS_DA_SEMANA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

/** [1, 5] → "segunda e sexta". O que não for dia é ignorado. */
export function nomesDosDias(valor: unknown): string {
  const nomes = Array.isArray(valor) ? valor.flatMap((d) => DIAS_DA_SEMANA[d as number] ?? []) : [];
  return nomes.length ? new Intl.ListFormat("pt-BR").format(nomes) : "nenhum dia";
}

/** Para a janela de confirmação: o valor que o servidor gravaria, lido do mesmo jeito que ele lê. Null se ele recusaria. */
export function valorGravadoLegivel(tipo: TipoValor, bruto: string): string | null {
  if (tipo !== "centavos") return null;
  try {
    return paraReaisInput(valorDoForm(tipo, bruto) as number);
  } catch {
    return null;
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
  falhas: "Falhas",
  privacidade: "Privacidade",
  whatsapp: "WhatsApp",
  premiado: "Mercado Premiado",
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
  "anuncio.fotos_minimo", "asaas.ambiente", "assinatura.aviso_vencimento_dias", "conversas.radar_exige_plano",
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
  "documentos.acesso_restrito", "robo.anthropic_esforco", "robo.ativo", "robo.aviso_ia", "robo.boas_vindas", "robo.cotacao_dolar", "robo.exigir_sem_retencao",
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
  "whatsapp.exigir_confirmacao", "whatsapp.codigos_por_numero_dia", "whatsapp.codigos_por_conta_dia",
  "denuncia.exigir_whatsapp", "radar.contato_direto_aposentado",
]);

/** Só o administrador principal altera: a regra de quem pode trocar fica também no banco (gatilho). */
export const CHAVES_SO_ADMIN_PRINCIPAL = new Set<string>(["asaas.ambiente", "documentos.acesso_restrito"]);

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

/** Chaves em que zero desliga o recurso: a confirmação diz isso com clareza. */
const ZERO_DESLIGA: Record<string, string> = {
  "avulso.preco_centavos": "Com zero, o anúncio avulso deixa de ser oferecido.",
  "busca.atalho_centavos": "Com zero, o filtro rápido some do início.",
  "robo.lojista_tentativas_dia": "Com zero, a Lia fica desligada para a conta.",
  "robo.max_geracoes_imagem_mes": "Com zero, a Lia para de gerar imagens.",
};

/**
 * Frase com o efeito real da mudança, para a janela de confirmação. Sem frase, o texto padrão vale.
 * `digitado` é o texto do formulário; `tipo` é o tipo da chave.
 */
export function efeitoDaMudanca(chave: string, tipo: TipoValor, digitado: string): string | undefined {
  if (chave === "asaas.ambiente") {
    return digitado.trim() === "producao" ? "Produção cobra de verdade." : "Teste (sandbox) não cobra de verdade.";
  }
  if (!Object.hasOwn(ZERO_DESLIGA, chave)) return undefined;
  try {
    return valorDoForm(tipo, digitado) === 0 ? ZERO_DESLIGA[chave] : undefined;
  } catch {
    return undefined;
  }
}
