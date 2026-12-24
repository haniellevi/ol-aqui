// Regras puras do assistente "Verificar minha loja" para quem não tem CNPJ (servem no navegador e nos testes).
import {
  API_VERIFICACAO_LOJA_PF, arrumarNome, erroNascimento, erroNomeCompleto,
} from "@/lib/verificacao-loja/pessoa-fisica";
import {
  enviarDocumentos, erroArquivo, type ArquivoEscolhido, type Buscar, type LinhaResumo, type NumeroPasso, type ResultadoEnvio, type Trava,
} from "./passos-verificacao-loja";

export const NOMES_PASSOS_PF = ["Nome", "Nascimento", "Documento", "Conferir"] as const;

export const PERGUNTAS_PF: Record<NumeroPasso, string> = {
  1: "Qual é o seu nome completo?",
  2: "Qual é a sua data de nascimento?",
  3: "Mande uma foto do seu documento",
  4: "Confira e envie",
};

export const AVISO_PF = "Uma pessoa da nossa equipe confere o seu documento. O documento, o nome e a data de nascimento são apagados quando a conferência termina, em no máximo 7 dias. Eles não aparecem na sua loja.";

export const ERRO_SEM_FRENTE = "Escolha a foto do documento para continuar.";

export type DadosVerificacaoLojaPf = {
  nome: string;
  /** Como a pessoa digita: "10/05/1980". */
  nascimento: string;
  frente?: ArquivoEscolhido | null;
  verso?: ArquivoEscolhido | null;
};

/** Confere só o que o passo pergunta. Passo 4 confere tudo de novo antes de enviar. */
export function erroDoPassoPf(passo: NumeroPasso, d: DadosVerificacaoLojaPf): string | null {
  if (passo === 1) return erroNomeCompleto(d.nome);
  if (passo === 2) return erroNascimento(d.nascimento);
  if (passo === 3) {
    if (!d.frente) return ERRO_SEM_FRENTE;
    return erroArquivo(d.frente) ?? (d.verso ? erroArquivo(d.verso) : null);
  }
  return erroDoPassoPf(1, d) ?? erroDoPassoPf(2, d) ?? erroDoPassoPf(3, d);
}

export function resumoPf(d: DadosVerificacaoLojaPf): LinhaResumo[] {
  return [
    { rotulo: "Nome completo", valor: arrumarNome(d.nome), passo: 1 },
    { rotulo: "Data de nascimento", valor: d.nascimento, passo: 2 },
    { rotulo: "Frente do documento", valor: d.frente?.name ?? "Não enviada", passo: 3, arquivo: true },
    { rotulo: "Verso do documento", valor: d.verso?.name ?? "Não enviado", passo: 3, arquivo: true },
  ];
}

export async function enviarVerificacaoLojaPf(d: DadosVerificacaoLojaPf, trava: Trava, buscar?: Buscar): Promise<ResultadoEnvio> {
  return enviarDocumentos(API_VERIFICACAO_LOJA_PF, (corpo) => {
    corpo.set("nome", arrumarNome(d.nome));
    corpo.set("nascimento", d.nascimento);
    if (d.frente) corpo.set("frente", d.frente as unknown as Blob);
    if (d.verso) corpo.set("verso", d.verso as unknown as Blob);
  }, trava, buscar);
}
