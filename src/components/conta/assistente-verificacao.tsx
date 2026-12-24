"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Send } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { NomeArquivo } from "@/components/ui/campo-arquivo";
import { Alert } from "@/components/ui/alert";
import { TOTAL_PASSOS, criarTrava, podeEnviar, type LinhaResumo, type NumeroPasso, type ResultadoEnvio, type Trava } from "./passos-verificacao-loja";

export type ControlePasso = {
  passo: NumeroPasso;
  /** Mensagem de erro do passo atual (aparece embaixo do campo). */
  erro: string | null;
  setErro: (erro: string | null) => void;
  irPara: (n: NumeroPasso) => void;
};

type Props = {
  nomes: readonly string[];
  perguntas: Record<NumeroPasso, string>;
  /** Mensagem do que falta no passo (null = pode seguir). */
  erroDoPasso: (passo: NumeroPasso) => string | null;
  enviarDados: (trava: Trava) => Promise<ResultadoEnvio>;
  /** Trabalho em andamento no passo (foto sendo preparada): segura "Continuar". */
  ocupado?: boolean;
  /** A pessoa acabou de trocar de caminho: leva o foco para a primeira pergunta. */
  focarAoAbrir?: boolean;
  children: (controle: ControlePasso) => ReactNode;
};

// Uma pergunta por tela (Modo fácil, docs/designs/verificacao-lojas-checklist-ui.md). Vale para a loja com CNPJ e para a pessoa física.
export function AssistenteVerificacao({ nomes, perguntas, erroDoPasso, enviarDados, ocupado = false, focarAoAbrir = false, children }: Props) {
  const router = useRouter();
  const pergunta = useRef<HTMLHeadingElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const trocouPasso = useRef(focarAoAbrir);
  const chegouNoPasso4 = useRef<number | null>(null);
  const trava = useRef(criarTrava());
  const passoNaTela = useRef<NumeroPasso>(1);
  const [passo, setPasso] = useState<NumeroPasso>(1);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  // Ao trocar de passo, o foco vai para a pergunta (o leitor de tela lê a tela nova).
  useEffect(() => {
    if (!trocouPasso.current) return;
    trocouPasso.current = false;
    pergunta.current?.focus();
  }, [passo]);

  // Com erro, o foco vai para o campo com problema ou para o aviso. `tentativa` faz valer também o mesmo erro repetido.
  useEffect(() => {
    if (!erro) return;
    const alvo = formulario.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]');
    alvo?.focus();
  }, [erro, tentativa]);

  function mostrarErro(mensagem: string | null) {
    setErro(mensagem);
    setTentativa((n) => n + 1);
  }

  function irPara(n: NumeroPasso) {
    trocouPasso.current = true;
    chegouNoPasso4.current = n === TOTAL_PASSOS ? Date.now() : null;
    setErro(null);
    passoNaTela.current = n;
    setPasso(n);
  }

  function continuar() {
    if (ocupado) return;
    const invalido = erroDoPasso(passo);
    if (invalido) return mostrarErro(invalido);
    irPara((passo + 1) as NumeroPasso);
  }

  async function enviar() {
    if (enviando || enviado || !podeEnviar(chegouNoPasso4.current, Date.now())) return;
    setErro(null);
    const invalido = erroDoPasso(4);
    if (invalido) {
      // Algo mudou para inválido: volta ao passo certo.
      const ruim = ([1, 2, 3] as const).find((n) => erroDoPasso(n));
      if (ruim) irPara(ruim);
      return mostrarErro(invalido);
    }
    setEnviando(true);
    try {
      const r = await enviarDados(trava.current);
      if (r.tipo === "ignorado") return;
      if (r.tipo === "erro") {
        mostrarErro(r.mensagem);
        if (r.atualizar) router.refresh();
        return;
      }
      setEnviado(true);
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  function aoEnviarFormulario(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (passo < TOTAL_PASSOS) continuar();
    else void enviar();
  }

  return (
    <form ref={formulario} onSubmit={aoEnviarFormulario} noValidate>
      <fieldset disabled={enviando || enviado} className="flex min-w-0 flex-col gap-6">
        <IndicadorPasso passo={passo} nomes={nomes} />
        <h2 ref={pergunta} tabIndex={-1} className="text-3xl font-semibold text-beringela outline-none">
          {perguntas[passo]}
        </h2>

        {children({
          passo,
          erro,
          // Trabalho que terminou depois de a pessoa sair deste passo (foto) não mostra erro no passo errado.
          setErro: (mensagem) => { if (passoNaTela.current === passo) mostrarErro(mensagem); },
          irPara,
        })}

        {passo === TOTAL_PASSOS && erro && (
          <Alert variant="destructive" role="alert" tabIndex={-1} className="text-facil">
            {erro}
          </Alert>
        )}
        {enviado && <p role="status" className="text-facil font-semibold text-verde-escuro">Documentos enviados para conferência.</p>}

        <div className={`grid grid-cols-1 gap-3 ${passo > 1 ? "@xs/conta:grid-cols-[auto_1fr]" : ""}`}>
          {passo > 1 && (
            <Botao variante="secundario" icone={<ArrowLeft />} onClick={() => irPara((passo - 1) as NumeroPasso)} tamanho="grande">
              Voltar
            </Botao>
          )}
          {passo < TOTAL_PASSOS ? (
            <Botao key="continuar" type="submit" disabled={ocupado} icone={<ArrowRight />} tamanho="grande" className="w-full">
              Continuar
            </Botao>
          ) : (
            <Botao key="enviar" type="submit" carregando={enviando} textoCarregando="Enviando..." disabled={enviado} icone={<Send />} tamanho="grande" className="w-full">
              Enviar para conferência
            </Botao>
          )}
        </div>
      </fieldset>
    </form>
  );
}

/** Passo 4: o que vai ser enviado, com "Alterar" em cada linha, e o aviso sobre os documentos. */
export function ResumoVerificacao({ linhas, aviso, irPara }: { linhas: LinhaResumo[]; aviso: string; irPara: (n: NumeroPasso) => void }) {
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="titulo-resumo" className="flex flex-col gap-3 rounded-card bg-cartao p-4 shadow-1 @max-3xs/conta:p-0 @max-3xs/conta:shadow-none">
        <h3 id="titulo-resumo" className="text-facil font-semibold text-beringela">Sua verificação</h3>
        <dl className="flex flex-col gap-3 text-facil">
          {linhas.map((l) => (
            <div key={l.rotulo} className="flex flex-wrap items-start justify-between gap-3 @max-xs/conta:flex-col @max-xs/conta:gap-1">
              <div className="flex max-w-full min-w-0 flex-col">
                <dt className="text-texto-suave">{l.rotulo}</dt>
                <dd className="font-semibold text-balance break-words text-texto">
                  {l.arquivo ? <NomeArquivo nome={l.valor} /> : l.valor || "—"}
                </dd>
              </div>
              <Botao variante="texto" tamanho="grande" onClick={() => irPara(l.passo)}>
                Alterar<span className="sr-only"> {l.rotulo.toLowerCase()}</span>
              </Botao>
            </div>
          ))}
        </dl>
      </section>
      <p className="text-facil text-texto">{aviso}</p>
    </div>
  );
}

/** "Passo N de 4 · Nome" com as barrinhas, como o assistente do Radar. */
function IndicadorPasso({ passo, nomes }: { passo: NumeroPasso; nomes: readonly string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-facil font-semibold text-texto-suave">
        Passo {passo} de {TOTAL_PASSOS} · {nomes[passo - 1]}
      </p>
      <ol className="flex gap-1" aria-hidden>
        {nomes.map((nome, i) => (
          <li key={nome} className={`h-1.5 flex-1 rounded-full ${i < passo ? "bg-laranja" : "bg-borda"}`} />
        ))}
      </ol>
    </div>
  );
}
