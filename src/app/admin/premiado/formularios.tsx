"use client";

import { ChevronDown } from "lucide-react";
import { startTransition, useActionState, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { criarExcecao, salvarConfig } from "@/app/admin/configuracoes/actions";
import { CampoBusca, type OpcaoBusca } from "@/components/admin/campo-busca";
import { CampoGestao, RetornoGestao, useGestaoForm } from "@/components/admin/form-gestao";
import { ImagemGestao } from "@/components/admin/imagem-gestao";
import { Alert } from "@/components/ui/alert";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { perguntaDoBotao, quantosNumeros } from "@/lib/premiado/regras";
import { confirmarSorteio, decidirIndicacao, digitarResultado, salvarEntrega, salvarPremio, type ResultadoVisto, type RetornoDecisao } from "./actions";

export type Premio = { titulo: string | null; texto: string | null; foto: string | null; loja: string | null };

/** Prêmio do período aberto. Sem prêmio, já abre; depois de salvar continua como estava, com o aviso à vista. */
export function FormPremio({ regiao, sabado, premio, lojas, avisoLojas }: {
  regiao: string; sabado: string; premio: Premio; lojas: OpcaoBusca[]; avisoLojas?: string;
}) {
  const [estado, enviar, pendente] = useGestaoForm(salvarPremio);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  const [abertoNoInicio] = useState(!premio.titulo);
  return (
    <details open={abertoNoInicio} className="group/premio">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo text-sm font-semibold text-laranja-escuro hover:bg-selecao [&::-webkit-details-marker]:hidden">
        {premio.titulo ? "Mudar o prêmio" : "Cadastrar o prêmio"}
        <ChevronDown aria-hidden className="size-4 shrink-0 group-open/premio:rotate-180" />
      </summary>
      <form method="post" onSubmit={enviar} aria-label="Prêmio do período" className="space-y-3 pt-1">
        <input type="hidden" name="regiao" value={regiao} />
        <input type="hidden" name="sabado" value={sabado} />
        <CampoGestao rotulo="Nome do prêmio" name="titulo" required maxLength={80} defaultValue={premio.titulo ?? ""} />
        <CampoGestao rotulo="Detalhes (opcional)" dica="Ex.: modelo, cor, tamanho." name="texto" maxLength={300} defaultValue={premio.texto ?? ""} />
        <div className="text-sm font-semibold">
          Loja do prêmio (opcional)
          <CampoBusca nome="loja" rotulo="Loja do prêmio" opcoes={lojas} valorInicial={premio.loja ?? ""} placeholder="Digite o nome da loja" />
          {avisoLojas && <p className="mt-1 text-legenda font-normal text-texto-suave">{avisoLojas}</p>}
        </div>
        <ImagemGestao tipo="premio" id={regiao} campo="premio_foto_url" rotulo="Foto do prêmio (opcional)" valor={premio.foto} onEnvio={setEnviandoFoto} />
        <Botao type="submit" tamanho="acao" larguraTotal disabled={enviandoFoto} carregando={pendente} textoCarregando="Salvando...">Salvar prêmio</Botao>
        <RetornoGestao estado={estado} />
      </form>
    </details>
  );
}

type NumerosDaIndicacao = { indicador: number; indicado: number; valendo: boolean };

/** Quantos números cada um tem pela indicação e, na que está valendo, por que alguém ficou sem. */
export function DadosIndicacao({ numeros, children }: { numeros: NumerosDaIndicacao; children?: ReactNode }) {
  const { indicador, indicado, valendo } = numeros;
  const semNumero = !indicador && !indicado ? "Os dois ficaram sem número." : !indicador ? "Quem indicou ficou sem número." : !indicado ? "O amigo ficou sem número." : null;
  return <>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
      <dt className="text-texto-suave">Quem indicou</dt><dd className="text-beringela tabular-nums">{quantosNumeros(indicador)}</dd>
      <dt className="text-texto-suave">O amigo</dt><dd className="text-beringela tabular-nums">{quantosNumeros(indicado)}</dd>
      {children}
    </dl>
    {valendo && semNumero && <p className="text-sm text-texto-suave">
      {semNumero} Acontece quando a pessoa já chegou ao máximo do período ou não pode participar, quando o programa está desligado na região dela ou quando os números do período acabaram.
    </p>}
  </>;
}

/** Aprovar ou recusar. Depois da decisão, os botões dão lugar ao que aconteceu e os números do cartão mudam junto. */
export function FormDecisao({ id, nomes, podeAprovar, numeros, children }: {
  id: string; nomes: string; podeAprovar: boolean; numeros: NumerosDaIndicacao; children?: ReactNode;
}) {
  const confirmar = useConfirmar();
  const [motivo, setMotivo] = useState("");
  const [retorno, setRetorno] = useState<RetornoDecisao | null>(null);
  const [decidindo, setDecidindo] = useState<"aprovar" | "recusar" | null>(null);
  const [pendente, comecar] = useTransition();
  const caixa = useRef<HTMLDivElement>(null);
  const encerrada = retorno?.encerrada === true;
  // O botão apertado some: o foco vai para o resultado, não para o começo da página.
  useEffect(() => { if (encerrada) caixa.current?.focus(); }, [encerrada]);

  async function decidir(aprovar: boolean) {
    if (pendente) return;
    if (!aprovar && !(await confirmar({
      titulo: "Recusar esta indicação?", texto: "Os números dela deixam de valer. Não dá para desfazer.", acao: "Recusar", perigo: true,
    }))) return;
    setDecidindo(aprovar ? "aprovar" : "recusar");
    comecar(async () => {
      try {
        setRetorno(await decidirIndicacao(id, aprovar, motivo));
      } catch {
        // A decisão pode ter sido gravada: não libera outra em cima.
        setRetorno({ erro: "Não foi possível confirmar a decisão. Atualize a página e confira a lista.", encerrada: true });
      }
    });
  }

  return <>
    <DadosIndicacao numeros={retorno?.numeros ?? numeros}>{children}</DadosIndicacao>
    {!podeAprovar && !encerrada && <p className="text-sm text-texto-suave">Dá para aprovar depois que o amigo confirmar o WhatsApp.</p>}
    <div ref={caixa} tabIndex={-1} className="space-y-2 rounded-campo">
      {!encerrada && <>
        <CampoGestao rotulo="Motivo (opcional)" dica="Fica registrado no painel." name="motivo" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          {podeAprovar && <Botao variante="secundario" tamanho="toque" className="flex-auto sm:flex-none" aria-label={`Aprovar: ${nomes}`}
            disabled={pendente} carregando={pendente && decidindo === "aprovar"} textoCarregando="Aprovando..." onClick={() => decidir(true)}>Aprovar</Botao>}
          <Botao variante="perigo" tamanho="toque" className="flex-auto sm:flex-none" aria-label={`Recusar: ${nomes}`}
            disabled={pendente} carregando={pendente && decidindo === "recusar"} textoCarregando="Recusando..." onClick={() => decidir(false)}>Recusar</Botao>
        </div>
      </>}
      {retorno?.atencao ? <Alert variant="warning" role="status">{retorno.atencao}</Alert> : <RetornoGestao estado={retorno} />}
    </div>
  </>;
}

/**
 * Liga e desliga o programa na região. É a exceção regional de "premiado.ligado", gravada pelas mesmas ações
 * de Configurações: a que já existe muda de valor, a que não existe é criada.
 */
export function FormLigar({ regiao, ligado, excecao }: {
  regiao: { id: string; nome: string }; ligado: boolean; excecao?: { id: string; versao: string };
}) {
  const confirmar = useConfirmar();
  const [estado, enviar, pendente] = useGestaoForm(excecao ? salvarConfig : criarExcecao);
  return (
    <form method="post" onSubmit={confirmarAntes(confirmar, perguntaDoBotao(regiao.nome, !ligado), enviar)} className="space-y-2">
      {excecao ? <>
        <input type="hidden" name="id" value={excecao.id} />
        <input type="hidden" name="versao" value={excecao.versao} />
      </> : <>
        <input type="hidden" name="chave" value="premiado.ligado" />
        <input type="hidden" name="microrregiao_id" value={regiao.id} />
      </>}
      <input type="hidden" name="valor" value={String(!ligado)} />
      <Botao type="submit" variante={ligado ? "perigo" : "primario"} tamanho="acao" larguraTotal
        carregando={pendente} textoCarregando={ligado ? "Desligando..." : "Ligando..."}>
        {ligado ? "Desligar" : "Ligar"} em {regiao.nome}
      </Botao>
      <RetornoGestao estado={estado} />
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sorteio
// ---------------------------------------------------------------------------

/**
 * Resultado da Loteria Federal escrito à mão. Fica montado quando o resultado chega, e o aviso fora do recolhido:
 * quem acabou de gravar continua vendo o que aconteceu. `atual`: já há resultado, e isto é uma correção.
 */
export function FormResultado({ edicao, primeiroDia, hoje, aberto, atual }: {
  edicao: string; primeiroDia: string; hoje: string; aberto: boolean; atual: ResultadoVisto | null;
}) {
  const [estado, enviar, pendente] = useGestaoForm(digitarResultado);
  return (
    <div className="space-y-2">
      <details key={atual ? `${atual.numero}:${atual.concurso}:${atual.data}` : "sem"} open={aberto} className="group/resultado">
        <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo text-sm font-semibold text-laranja-escuro hover:bg-selecao [&::-webkit-details-marker]:hidden">
          {atual ? "Corrigir o resultado" : "Digitar o resultado"}
          <ChevronDown aria-hidden className="size-4 shrink-0 group-open/resultado:rotate-180" />
        </summary>
        <form method="post" onSubmit={enviar} aria-label="Resultado da Loteria Federal" className="space-y-3 pt-1">
          <input type="hidden" name="edicao" value={edicao} />
          <input type="hidden" name="visto" value={JSON.stringify(atual)} />
          <CampoGestao rotulo="Número do 1º prêmio" dica="Copie da página da Caixa. Ex.: 033701 ou 33701." name="numero" required inputMode="numeric" autoComplete="off" maxLength={8} defaultValue={atual?.numero} />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoGestao rotulo="Concurso" name="concurso" required inputMode="numeric" autoComplete="off" maxLength={9} defaultValue={atual?.concurso} />
            <CampoGestao rotulo="Data da extração" name="data" type="date" required min={primeiroDia} max={hoje} defaultValue={atual?.data} />
          </div>
          <Botao type="submit" variante={atual ? "secundario" : "primario"} tamanho={atual ? "toque" : "acao"} larguraTotal carregando={pendente} textoCarregando="Salvando...">
            {atual ? "Salvar correção" : "Salvar resultado"}
          </Botao>
        </form>
      </details>
      <RetornoGestao estado={estado} />
    </div>
  );
}

/**
 * Confirma o ganhador. O número e o resultado são guardados no clique, antes da pergunta: se a tela se atualizar com a
 * janela aberta, vale o que a pessoa leu, e o banco recusa se não for mais aquele. Continua montado depois, para o aviso ficar.
 */
export function FormConfirmar({ edicao, numero, resultado, aberto }: { edicao: string; numero: string | null; resultado: ResultadoVisto; aberto: boolean }) {
  const confirmar = useConfirmar();
  const [estado, enviar, pendente] = useActionState(confirmarSorteio, null);
  const caixa = useRef<HTMLDivElement>(null);
  // O botão apertado some: o foco vai para o resultado, não para o começo da página.
  const pronto = !aberto && !!estado?.ok;
  useEffect(() => { if (pronto) caixa.current?.focus(); }, [pronto]);

  async function pedir() {
    if (pendente) return;
    const visto = { edicao, numero, resultado };
    const certeza = await confirmar({
      titulo: visto.numero ? `Confirmar o número ${visto.numero} como ganhador?` : "Encerrar este sorteio sem ganhador?",
      texto: "Depois de confirmar, o resultado aparece no site e não muda mais.",
      acao: visto.numero ? "Confirmar ganhador" : "Encerrar sem ganhador",
    });
    if (certeza) startTransition(() => enviar(visto));
  }

  return (
    <div ref={caixa} tabIndex={-1} className="space-y-2 rounded-campo">
      {aberto && (
        <Botao tamanho="acao" larguraTotal carregando={pendente} textoCarregando="Confirmando..." onClick={pedir}>
          {numero ? "Confirmar ganhador" : "Encerrar sem ganhador"}
        </Botao>
      )}
      <RetornoGestao estado={estado} />
    </div>
  );
}

const caixaDeMarcar = "flex min-h-toque cursor-pointer items-center gap-2 text-sm text-beringela";

/**
 * Entrega do prêmio e foto de quem ganhou. Sem a autorização marcada, o campo da foto nem aparece, e a foto guardada sai.
 * `temConta`: conta apagada não tem foto no site.
 */
export function FormEntrega({ edicao, temConta, entregue, foto, autorizada }: {
  edicao: string; temConta: boolean; entregue: boolean; foto: string | null; autorizada: boolean;
}) {
  const [estado, enviar, pendente] = useGestaoForm(salvarEntrega);
  const [autorizou, setAutorizou] = useState(autorizada);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  return (
    <form method="post" onSubmit={enviar} aria-label="Entrega do prêmio" className="space-y-2">
      <input type="hidden" name="edicao" value={edicao} />
      <label className={caixaDeMarcar}>
        <input type="checkbox" name="entregue" defaultChecked={entregue} className="size-5 shrink-0 accent-laranja-escuro" />
        Prêmio entregue
      </label>
      {temConta && <label className={caixaDeMarcar}>
        <input type="checkbox" name="autorizada" checked={autorizou} onChange={(e) => setAutorizou(e.target.checked)} className="size-5 shrink-0 accent-laranja-escuro" />
        A pessoa autorizou mostrar a foto no site
      </label>}
      {temConta && autorizou ? <ImagemGestao tipo="ganhador" id={edicao} campo="foto_ganhador_url" rotulo="Foto de quem ganhou" valor={foto} onEnvio={setEnviandoFoto} />
        : foto && <p className="text-sm text-texto-suave">Ao salvar, a foto sai do site.</p>}
      <Botao type="submit" tamanho="acao" larguraTotal disabled={autorizou && enviandoFoto} carregando={pendente} textoCarregando="Salvando...">Salvar entrega</Botao>
      <RetornoGestao estado={estado} />
    </form>
  );
}
