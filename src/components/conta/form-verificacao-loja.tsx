"use client";

import { useState } from "react";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { CampoArquivo } from "@/components/ui/campo-arquivo";
import { mascaraDocumento } from "@/lib/cpf-cnpj";
import { AssistenteVerificacao, ResumoVerificacao } from "./assistente-verificacao";
import {
  ACEITA_ARQUIVO,
  AVISO_IA,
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

export function FormVerificacaoLoja({ focarAoAbrir = false, aoNaoTerCnpj }: { focarAoAbrir?: boolean; aoNaoTerCnpj?: () => void }) {
  const [dados, setDados] = useState<DadosVerificacaoLoja>({ cnpj: "", comprovante: null, fachada: null });

  function escolher(campo: CampoArquivoLoja, arquivo: File, setErro: (erro: string | null) => void) {
    const problema = erroArquivo(arquivo);
    if (problema) return setErro(problema);
    setErro(null);
    setDados((d) => ({ ...d, [campo]: arquivo }));
  }

  return (
    <AssistenteVerificacao
      nomes={NOMES_PASSOS}
      perguntas={PERGUNTAS}
      erroDoPasso={(n) => erroDoPasso(n, dados)}
      enviarDados={(trava) => enviarVerificacaoLoja(dados, trava)}
      focarAoAbrir={focarAoAbrir}
    >
      {({ passo, erro, setErro, irPara }) => (
        <PassoVerificacaoLoja
          passo={passo}
          dados={dados}
          erro={erro}
          aoMudar={(cnpj) => setDados((d) => ({ ...d, cnpj }))}
          aoEscolher={(campo, a) => escolher(campo, a, setErro)}
          aoRemover={(campo) => setDados((d) => ({ ...d, [campo]: null }))}
          aoNaoTerCnpj={aoNaoTerCnpj}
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
  aoMudar: (cnpj: string) => void;
  aoEscolher: (campo: CampoArquivoLoja, arquivo: File) => void;
  aoRemover: (campo: CampoArquivoLoja) => void;
  /** Troca para o caminho da pessoa física. Sem isso, o botão não aparece. */
  aoNaoTerCnpj?: () => void;
  irPara: (n: NumeroPasso) => void;
};

/** O conteúdo de cada passo, sem estado próprio (serve também para os testes). */
export function PassoVerificacaoLoja({ passo, dados, erro, aoMudar, aoEscolher, aoRemover, aoNaoTerCnpj, irPara }: PropsPasso) {
  if (passo === 1) {
    return (
      <div className="flex flex-col gap-4">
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
        {aoNaoTerCnpj && (
          <Botao variante="texto" tamanho="grande" className="w-fit" onClick={aoNaoTerCnpj}>
            Não tenho CNPJ
          </Botao>
        )}
      </div>
    );
  }

  if (passo === 2) {
    return (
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
        <Botao variante="secundario" tamanho="grande" className="w-fit" onClick={() => { aoRemover("fachada"); irPara(4); }}>
          Pular
        </Botao>
      </div>
    );
  }

  return <ResumoVerificacao linhas={resumo(dados)} aviso={AVISO_IA} irPara={irPara} />;
}
