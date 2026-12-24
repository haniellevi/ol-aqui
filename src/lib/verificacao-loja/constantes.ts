// Valores usados pela tela e pela rota de envio da verificação de loja.

export const API_VERIFICACAO_LOJA = "/api/verificacao-loja";
export const MAX_ARQUIVO_VERIFICACAO_LOJA = 2 * 1024 * 1024;
export const ERRO_CPF_NO_CNPJ = "Esse número é de CPF. Aqui vai o CNPJ da loja.";

/** Quem responde pela loja no pedido (como fica em verificacoes_loja.titular). */
export type TitularVerificacaoLoja = "cnpj" | "pf";

/** Motivo (como fica em vitrines_lojas.verificacao_motivo) -> texto em palavras simples para o lojista. */
export const MOTIVOS_VERIFICACAO_LOJA: Record<string, string> = {
  arquivo_ilegivel: "Não conseguimos ler o arquivo. Mande uma foto mais clara ou o PDF baixado do site da empresa.",
  comprovante_invalido: "Esse arquivo não parece um comprovante de endereço. Mande uma conta de luz, água ou internet.",
  cnpj_inativo: "O CNPJ não está ativo na Receita. Procure seu contador para regularizar.",
  cnpj_nao_encontrado: "Não achamos esse CNPJ na Receita. Confira o número.",
  dados_mudaram: "Seus dados mudaram durante a conferência. Envie de novo.",
  dados_inconsistentes: "Os dados da loja não batem entre si. Confira nome, endereço e contato e envie de novo.",
  link_invalido: "Um dos links da loja não abre ou não é da sua loja. Corrija e envie de novo.",
  contato_nao_confirmado: "Não conseguimos confirmar o contato da loja. Confira o WhatsApp e envie de novo.",
  titularidade: "Não conseguimos confirmar que a loja é sua. Envie um comprovante em nome da empresa.",
  documento_invalido: "Esse documento não serve. Mande RG, CNH ou outro documento oficial com foto.",
  dados_nao_batem: "O nome ou a data de nascimento não é igual ao do documento. Confira e envie de novo.",
  prazo_esgotado: "A conferência passou do prazo e apagamos seus documentos. Envie de novo.",
  outro: "Não foi possível verificar. Fale com a equipe pela Ajuda.",
};

/** Os mesmos motivos quando a loja é de pessoa física: nada de empresa nem de comprovante. */
const MOTIVOS_PESSOA_FISICA: Record<string, string> = {
  arquivo_ilegivel: "Não conseguimos ler o documento. Mande uma foto mais clara, sem cortar as bordas.",
  titularidade: "Não conseguimos confirmar que a loja é sua. Fale com a equipe pela Ajuda.",
};
const SO_CNPJ = ["comprovante_invalido", "cnpj_inativo", "cnpj_nao_encontrado"];
const SO_PESSOA_FISICA = ["documento_invalido", "dados_nao_batem"];

/** Motivos que a equipe pode escolher ao decidir. O prazo esgotado é só da limpeza automática. */
export function motivosDecisaoVerificacaoLoja(titular: TitularVerificacaoLoja): [string, string][] {
  const fora = ["prazo_esgotado", ...(titular === "pf" ? SO_CNPJ : SO_PESSOA_FISICA)];
  return Object.keys(MOTIVOS_VERIFICACAO_LOJA).filter((m) => !fora.includes(m))
    .map((m) => [m, textoMotivoVerificacaoLoja(m, titular)!]);
}

/** Texto do motivo; motivo novo e desconhecido cai no texto genérico; vazio devolve null. */
export function textoMotivoVerificacaoLoja(motivo: string | null | undefined, titular?: TitularVerificacaoLoja | null): string | null {
  const m = String(motivo ?? "").trim();
  if (!m) return null;
  if (titular === "pf" && Object.hasOwn(MOTIVOS_PESSOA_FISICA, m)) return MOTIVOS_PESSOA_FISICA[m];
  return Object.hasOwn(MOTIVOS_VERIFICACAO_LOJA, m) ? MOTIVOS_VERIFICACAO_LOJA[m] : MOTIVOS_VERIFICACAO_LOJA.outro;
}

/** Por que o pedido foi para a equipe (como fica em verificacoes_loja.motivos_equipe) -> texto para a equipe. */
export const MOTIVOS_EQUIPE_VERIFICACAO_LOJA: Record<string, string> = {
  ia_duvida: "A IA ficou em dúvida",
  ia_falhou: "A IA não conseguiu analisar",
  ia_desligada: "Conferência automática desligada",
  ia_sem_orcamento: "Sem orçamento da IA",
  nome_diferente: "Nome diferente do cadastro",
  endereco_diferente: "Endereço diferente do cadastro",
  cnpj_duplicado: "CNPJ já está em outra loja",
  cidade_fora_da_regiao: "Cidade fora da região",
  receita_fora_do_ar: "Receita fora do ar",
  fachada_estranha: "Fachada estranha",
  terceira_recusa: "Terceira recusa em 24 horas",
  pessoa_fisica: "Loja de pessoa física, sem CNPJ",
};

/** Item do parecer (verificacoes_loja.parecer[].item) -> o que foi conferido, em palavras da equipe. */
export const ITENS_PARECER_VERIFICACAO_LOJA: Record<string, string> = {
  receita: "Consulta na Receita",
  situacao_cnpj: "CNPJ ativo",
  comprovante: "Comprovante legível",
  leitura: "Leitura do documento",
  titular: "Nome do titular",
  endereco: "Endereço",
  cnpj_unico: "CNPJ só nesta loja",
  regiao: "Cidade na região",
  fachada: "Fachada",
  revisao_humana: "Revisão da equipe",
  analise: "Análise automática",
};

/** Texto do motivo para a equipe; código novo e desconhecido cai numa frase neutra. */
export function textoMotivoEquipeVerificacaoLoja(motivo: string): string {
  return Object.hasOwn(MOTIVOS_EQUIPE_VERIFICACAO_LOJA, motivo) ? MOTIVOS_EQUIPE_VERIFICACAO_LOJA[motivo] : "Conferir o pedido";
}

/** Nome do item do parecer; item novo e desconhecido cai numa frase neutra. */
export function textoItemParecerVerificacaoLoja(item: string): string {
  return Object.hasOwn(ITENS_PARECER_VERIFICACAO_LOJA, item) ? ITENS_PARECER_VERIFICACAO_LOJA[item] : "Outra conferência";
}
