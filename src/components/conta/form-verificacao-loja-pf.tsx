"use client";

import { useRef, useState } from "react";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { CampoArquivo } from "@/components/ui/campo-arquivo";
import { MAX_ARQUIVO_VERIFICACAO_LOJA } from "@/lib/verificacao-loja/constantes";
import { mascaraData } from "@/lib/verificacao-loja/pessoa-fisica";
import { MAX_FOTO_ORIGINAL, reduzirFoto } from "@/lib/fotos";
import { AssistenteVerificacao, ResumoVerificacao } from "./assistente-verificacao";
import { ACEITA_ARQUIVO, erroArquivo, type NumeroPasso } from "./passos-verificacao-loja";
import {
  AVISO_PF, ERRO_SEM_FRENTE, NOMES_PASSOS_PF, PERGUNTAS_PF, enviarVerificacaoLojaPf, erroDoPassoPf, resumoPf, type DadosVerificacaoLojaPf,
} from "./passos-verificacao-loja-pf";

type LadoDocumento = "frente" | "verso";

/**
 * Toda foto é refeita no aparelho, mesmo a pequena: assim o local onde ela foi tirada (e o resto que a câmera grava
 * escondido) não vai junto. Também cabe em 2 MB sem perder a leitura das letras. PDF vai como está.
 */
export async function prepararDocumento(arquivo: File): Promise<File> {
  if (!arquivo.type.startsWith("image/")) return arquivo;
  let blob: Blob;
  for (const ladoMaximo of [2200, 1600]) {
    ({ blob } = await reduzirFoto(arquivo, { ladoMaximo, qualidade: 0.85, formato: "jpg" }));
    if (blob.size <= MAX_ARQUIVO_VERIFICACAO_LOJA) break;
  }
  // Se ainda passar de 2 MB, erroArquivo recusa. A foto original nunca é enviada.
  return new File([blob!], `${arquivo.name.replace(/\.[a-z0-9]{1,8}$/i, "")}.jpg`, { type: "image/jpeg" });
}

export function FormVerificacaoLojaPf({ focarAoAbrir = false, aoTerCnpj }: { focarAoAbrir?: boolean; aoTerCnpj?: () => void }) {
  const [dados, setDados] = useState<DadosVerificacaoLojaPf>({ nome: "", nascimento: "", frente: null, verso: null });
  const [preparando, setPreparando] = useState<LadoDocumento | null>(null);
  const [ladoErro, setLadoErro] = useState<LadoDocumento>("frente");
  const escolha = useRef(0);

  async function escolher(lado: LadoDocumento, arquivo: File, setErro: (erro: string | null) => void) {
    const vez = ++escolha.current;
    setErro(null);
    setLadoErro(lado);
    if (arquivo.type.startsWith("image/") && arquivo.size > MAX_FOTO_ORIGINAL) {
      setPreparando(null);
      return setErro(`Essa foto é grande demais. Escolha uma de até ${MAX_FOTO_ORIGINAL / 1024 / 1024} MB.`);
    }
    setPreparando(lado);
    try {
      const pronto = await prepararDocumento(arquivo);
      if (vez !== escolha.current) return;
      const problema = erroArquivo(pronto);
      if (problema) return setErro(problema);
      setDados((d) => ({ ...d, [lado]: pronto }));
    } catch {
      if (vez === escolha.current) setErro("Essa foto não abriu. Tente outra.");
    } finally {
      if (vez === escolha.current) setPreparando(null);
    }
  }

  return (
    <AssistenteVerificacao
      nomes={NOMES_PASSOS_PF}
      perguntas={PERGUNTAS_PF}
      erroDoPasso={(n) => erroDoPassoPf(n, dados)}
      enviarDados={(trava) => enviarVerificacaoLojaPf(dados, trava)}
      ocupado={preparando !== null}
      focarAoAbrir={focarAoAbrir}
    >
      {({ passo, erro, setErro, irPara }) => (
        <PassoVerificacaoLojaPf
          passo={passo}
          dados={dados}
          erro={erro}
          ladoErro={ladoErro}
          preparando={preparando}
          aoMudar={(campo, valor) => setDados((d) => ({ ...d, [campo]: valor }))}
          aoEscolher={(lado, a) => void escolher(lado, a, setErro)}
          aoRemover={(lado) => setDados((d) => ({ ...d, [lado]: null }))}
          aoTerCnpj={aoTerCnpj}
          irPara={irPara}
        />
      )}
    </AssistenteVerificacao>
  );
}

type PropsPassoPf = {
  passo: NumeroPasso;
  dados: DadosVerificacaoLojaPf;
  erro: string | null;
  /** Em qual arquivo o erro aconteceu. */
  ladoErro?: LadoDocumento;
  preparando?: LadoDocumento | null;
  aoMudar: (campo: "nome" | "nascimento", valor: string) => void;
  aoEscolher: (lado: LadoDocumento, arquivo: File) => void;
  aoRemover: (lado: LadoDocumento) => void;
  /** Volta para o caminho do CNPJ. */
  aoTerCnpj?: () => void;
  irPara: (n: NumeroPasso) => void;
};

/** O conteúdo de cada passo, sem estado próprio (serve também para os testes). */
export function PassoVerificacaoLojaPf({ passo, dados, erro, ladoErro = "frente", preparando = null, aoMudar, aoEscolher, aoRemover, aoTerCnpj, irPara }: PropsPassoPf) {
  if (passo === 1) {
    return (
      <div className="flex flex-col gap-4">
        <Campo
          tamanho="grande"
          rotulo="Nome completo"
          name="nome"
          autoComplete="name"
          autoCapitalize="words"
          maxLength={120}
          value={dados.nome}
          onChange={(e) => aoMudar("nome", e.target.value)}
          erro={erro}
          dica="Do jeito que está no seu documento."
        />
        {aoTerCnpj && (
          <Botao variante="texto" tamanho="grande" className="w-fit" onClick={aoTerCnpj}>
            Tenho CNPJ
          </Botao>
        )}
      </div>
    );
  }

  if (passo === 2) {
    return (
      <Campo
        tamanho="grande"
        rotulo="Data de nascimento"
        name="nascimento"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        value={dados.nascimento}
        onChange={(e) => aoMudar("nascimento", mascaraData(e.target.value))}
        erro={erro}
        dica="Dia, mês e ano, só os números. As barras entram sozinhas."
      />
    );
  }

  if (passo === 3) {
    const erroNoVerso = ladoErro === "verso" && erro !== ERRO_SEM_FRENTE;
    return (
      <div className="flex flex-col gap-6">
        <CampoArquivo
          tamanho="grande"
          rotulo="Frente do documento"
          name="frente"
          accept={ACEITA_ARQUIVO}
          required
          disabled={preparando !== null}
          textoBotao="Escolher frente"
          textoTrocar="Trocar frente"
          textoRemover="Tirar frente"
          nome={dados.frente?.name ?? null}
          onEscolher={(a) => aoEscolher("frente", a)}
          onRemover={() => aoRemover("frente")}
          erro={erroNoVerso ? null : erro}
          dica="RG, CNH ou outro documento oficial com foto. A foto, o nome e a data de nascimento precisam aparecer."
        />
        <CampoArquivo
          tamanho="grande"
          rotulo="Verso do documento"
          name="verso"
          opcional
          accept={ACEITA_ARQUIVO}
          disabled={preparando !== null}
          textoBotao="Escolher verso"
          textoTrocar="Trocar verso"
          textoRemover="Tirar verso"
          nome={dados.verso?.name ?? null}
          onEscolher={(a) => aoEscolher("verso", a)}
          onRemover={() => aoRemover("verso")}
          erro={erroNoVerso ? erro : null}
          dica="Mande também o verso se o nome ou o nascimento estiver nele, como no RG."
        />
        <p role="status" className="text-facil text-texto-suave empty:hidden">{preparando ? "Preparando a foto..." : ""}</p>
      </div>
    );
  }

  return <ResumoVerificacao linhas={resumoPf(dados)} aviso={AVISO_PF} irPara={irPara} />;
}
