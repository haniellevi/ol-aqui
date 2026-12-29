"use client";

import { useRef, useState } from "react";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { CampoArquivo } from "@/components/ui/campo-arquivo";
import { mascaraDocumento } from "@/lib/cpf-cnpj";
import { MAX_FOTO_ORIGINAL } from "@/lib/fotos";
import { AssistenteVerificacao, ResumoVerificacao } from "./assistente-verificacao";
import { prepararDocumento } from "./form-verificacao-loja-pf";
import {
  ACEITA_ARQUIVO,
  AVISO_IA,
  ERRO_TIPO_ARQUIVO,
  NOMES_PASSOS,
  PERGUNTAS,
  enviarVerificacaoLoja,
  erroArquivo,
  erroDoPasso,
  resumo,
  type DadosVerificacaoLoja,
  type NumeroPasso,
} from "./passos-verificacao-loja";

type CampoArquivoLoja = "comprovante" | "fachada";

// Foto que o aparelho consegue abrir e refazer em JPG. HEIC e outros formatos recebem a mensagem de tipo.
const FOTO_ACEITA = /^image\/(jpeg|png|webp)$/;

export function FormVerificacaoLoja({ focarAoAbrir = false }: { focarAoAbrir?: boolean }) {
  const [dados, setDados] = useState<DadosVerificacaoLoja>({ cnpj: "", comprovante: null, fachada: null });
  const [preparando, setPreparando] = useState<CampoArquivoLoja | null>(null);
  const escolha = useRef(0);

  // Foto grande demais ou de tipo que não abre: mensagem própria. Foto que cabe é refeita em JPG antes de guardar.
  async function escolher(campo: CampoArquivoLoja, arquivo: File, setErro: (erro: string | null) => void) {
    const vez = ++escolha.current;
    setErro(null);
    if (!arquivo.type.startsWith("image/")) {
      const problema = erroArquivo(arquivo);
      if (problema) return setErro(problema);
      setDados((d) => ({ ...d, [campo]: arquivo }));
      return;
    }
    if (!FOTO_ACEITA.test(arquivo.type)) return setErro(ERRO_TIPO_ARQUIVO);
    if (arquivo.size > MAX_FOTO_ORIGINAL) return setErro(`Essa foto é grande demais. Escolha uma de até ${MAX_FOTO_ORIGINAL / 1024 / 1024} MB.`);
    setPreparando(campo);
    try {
      const pronto = await prepararDocumento(arquivo);
      if (vez !== escolha.current) return;
      const problema = erroArquivo(pronto);
      if (problema) return setErro(problema);
      setDados((d) => ({ ...d, [campo]: pronto }));
    } catch {
      if (vez === escolha.current) setErro("Essa foto não abriu. Tente outra.");
    } finally {
      if (vez === escolha.current) setPreparando(null);
    }
  }

  return (
    <AssistenteVerificacao
      nomes={NOMES_PASSOS}
      perguntas={PERGUNTAS}
      erroDoPasso={(n) => erroDoPasso(n, dados)}
      enviarDados={(trava) => enviarVerificacaoLoja(dados, trava)}
      ocupado={preparando !== null}
      focarAoAbrir={focarAoAbrir}
    >
      {({ passo, erro, setErro, irPara }) => (
        <PassoVerificacaoLoja
          passo={passo}
          dados={dados}
          erro={erro}
          preparando={preparando}
          aoMudar={(cnpj) => setDados((d) => ({ ...d, cnpj }))}
          aoEscolher={(campo, a) => void escolher(campo, a, setErro)}
          aoRemover={(campo) => setDados((d) => ({ ...d, [campo]: null }))}
          irPara={irPara}
        />
      )}
    </AssistenteVerificacao>
  );
}

type PropsPasso = {
  passo: NumeroPasso;
  dados: DadosVerificacaoLoja;
  /** Mensagem de erro do passo atual (aparece embaixo do campo). */
  erro: string | null;
  /** Foto que está sendo refeita no aparelho (aparece "Preparando a foto..."). */
  preparando?: CampoArquivoLoja | null;
  aoMudar: (cnpj: string) => void;
  aoEscolher: (campo: CampoArquivoLoja, arquivo: File) => void;
  aoRemover: (campo: CampoArquivoLoja) => void;
  irPara: (n: NumeroPasso) => void;
};

/** O conteúdo de cada passo, sem estado próprio (serve também para os testes). */
export function PassoVerificacaoLoja({ passo, dados, erro, preparando = null, aoMudar, aoEscolher, aoRemover, irPara }: PropsPasso) {
  if (passo === 1) {
    return (
      <Campo
        tamanho="grande"
        rotulo="CNPJ da loja"
        name="cnpj"
        inputMode="numeric"
        autoComplete="off"
        maxLength={18}
        placeholder="00.000.000/0000-00"
        value={mascaraDocumento(dados.cnpj)}
        onChange={(e) => aoMudar(e.target.value)}
        erro={erro}
        dica="Digite só os números. Os pontos e a barra entram sozinhos."
      />
    );
  }

  if (passo === 2) {
    return (
      <div className="flex flex-col gap-4">
        <CampoArquivo
          tamanho="grande"
          rotulo="Comprovante de endereço"
          name="comprovante"
          accept={ACEITA_ARQUIVO}
          required
          textoBotao="Escolher comprovante"
          textoTrocar="Trocar comprovante"
          textoRemover="Tirar comprovante"
          nome={dados.comprovante?.name ?? null}
          onEscolher={(a) => aoEscolher("comprovante", a)}
          onRemover={() => aoRemover("comprovante")}
          erro={erro}
          dica="Conta de luz, água ou internet, no nome da empresa ou de um sócio. PDF, JPG ou PNG, até 2 MB."
        />
        <p role="status" className="text-facil text-texto-suave empty:hidden">{preparando === "comprovante" ? "Preparando a foto..." : ""}</p>
      </div>
    );
  }

  if (passo === 3) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-facil text-texto-suave">Esse passo é opcional.</p>
        <CampoArquivo
          tamanho="grande"
          rotulo="Foto da frente da loja"
          name="fachada"
          accept={ACEITA_ARQUIVO}
          textoBotao="Escolher foto"
          textoTrocar="Trocar foto"
          textoRemover="Tirar foto"
          nome={dados.fachada?.name ?? null}
          onEscolher={(a) => aoEscolher("fachada", a)}
          onRemover={() => aoRemover("fachada")}
          erro={erro}
          dica="Uma foto em que se vê a fachada e o nome da loja. PDF, JPG ou PNG, até 2 MB."
        />
        <p role="status" className="text-facil text-texto-suave empty:hidden">{preparando === "fachada" ? "Preparando a foto..." : ""}</p>
        <Botao variante="secundario" tamanho="grande" className="w-fit" disabled={preparando !== null} onClick={() => { aoRemover("fachada"); irPara(4); }}>
          Pular
        </Botao>
      </div>
    );
  }

  return <ResumoVerificacao linhas={resumo(dados)} aviso={AVISO_IA} irPara={irPara} />;
}
