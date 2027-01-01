const EDICAO_AKI = new Set([
  "robo.ativo", "robo.provedor_conversa", "robo.modelo_conversa", "robo.provedor_foto", "robo.modelo_foto",
  "robo.limite_diario_pessoa", "robo.orcamento_mensal_centavos", "robo.alerta_percentual", "robo.cotacao_dolar",
  "robo.reserva_tokens_entrada", "robo.boas_vindas", "robo.aviso_ia", "robo.sugestoes", "robo.temas_proibidos",
]);
const SEM_EDICAO = new Set([
  "fotos.tamanho_max_bytes", "moderacao.preco_min_centavos", "moderacao.preco_max_centavos",
  "verificacao.ia_ligada_em", // data gravada pelo sistema
]);
const GLOBAIS = new Set([
  "asaas.ambiente", "moderacao.ia_ativa", "robo.orcamento_mensal_centavos", "robo.cotacao_dolar",
  "robo.alerta_percentual", "robo.reserva_tokens_entrada", "fotos.origem", "fotos.tamanho_max_bytes",
]);

// Chaves que o banco só lê na linha geral: exceção regional gravada não mudaria nada, então não se oferece.
const SO_LINHA_GERAL = [
  "busca.similaridade_minima", "categorias.campos_max", "categorias.opcoes_max", "conversas.ativa", "conversas.leitura_apos_decisao_dias",
  "conversas.radar_exige_plano", "documentos.acesso_restrito", "falhas.rotina_sem_rodar_horas", "radar.avisos_escolha",
  "radar.whatsapp_ativo", "radar.whatsapp_texto_versao", "whatsapp.exigir_confirmacao",
  "whatsapp.codigos_por_numero_dia", "whatsapp.codigos_por_conta_dia", "denuncia.exigir_whatsapp", "radar.contato_direto_aposentado",
  "radar_ia.ativa", "radar_ia.ja_comprei_ativa", "radar_ia.novidades_ativa",
  "radar_ia.novidades_por_rodada", "radar_ia.orcamento_mensal_centavos", "radar_ia.parecidos_ativa",
  "radar_ia.perguntas_ativa", "radar_ia.usos_por_dia", "radar_ia.vitrine_ativa",
  "robo.lojista_creditos_full", "robo.lojista_creditos_gratis", "robo.lojista_creditos_promocional",
  "robo.lojista_creditos_slim", "robo.lojista_tentativas_dia", "robo.max_geracoes_imagem_mes",
  "verificacao.amostra", "verificacao.dias_revisao_total", "verificacao.ia_ativa", "verificacao.prazo_equipe_horas",
  "verificacao.reconferencia_ativa", "verificacao.whatsapp_equipe", "verificacao.whatsapp_loja",
  "vitrine_ia.categorizacao_ativa", "vitrine_ia.categorizacao_por_dia",
];
for (const chave of SO_LINHA_GERAL) GLOBAIS.add(chave);

// Mercado Premiado: a tela /admin/premiado usa o mesmo formulário e a mesma gravação da tela genérica.
const TELA_PROPRIA = /^premiado\./;

/** O formulário genérico não concorre com editores especializados nem oferece valores sem efeito. */
export function configGenericaEditavel(chave: string, regional = false): boolean {
  if (SEM_EDICAO.has(chave) || EDICAO_AKI.has(chave) || chave.startsWith("hoje.msg_") || TELA_PROPRIA.test(chave)) return false;
  if (chave.startsWith("radar.aviso.")) return regional;
  return !regional || permiteExcecaoRegional(chave);
}

/** O que a gravação aceita: o que a tela genérica mostra e o que tem tela própria com o mesmo formulário. */
export function configSalvavel(chave: string, regional = false): boolean {
  return TELA_PROPRIA.test(chave) || configGenericaEditavel(chave, regional);
}

export function permiteExcecaoRegional(chave: string): boolean {
  return !GLOBAIS.has(chave) && !/^(hoje|funil|visitas|compliance|ia)\./.test(chave);
}
