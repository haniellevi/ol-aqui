"use client";

import { categoriasPedido } from "@/lib/categoria-pedido";
import { comAssistente } from "@/lib/assistente";
import { progressoAtual, salvarProgresso } from "@/components/assistente/progresso";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, ArrowRight, LogIn, Megaphone } from "lucide-react";
import { Campo } from "@/components/ui/campo";
import { Seletor } from "@/components/conta/seletor";
import { Chip } from "@/components/ui/chip";
import { Botao } from "@/components/ui/botao";
import { Alert } from "@/components/ui/alert";
import { criarPedido } from "@/app/radar/actions";
import { iaDoPedido } from "@/app/radar/ia-actions";
import { comPrazo } from "@/lib/radar-ia/prazo";
import type { ParecidoIA, PerguntaIA } from "@/lib/radar-ia/tipos";
import { linkMeuPedidoRadar, LINK_RADAR } from "@/lib/rotas";
import { guardarRascunho, lerRascunho, limparRascunho, LINK_RETOMAR_PEDIDO } from "@/lib/rascunho-radar";
import { centavosDoTexto } from "@/lib/formato";
import { useCampoTelefone } from "@/components/ui/use-campo-telefone";
import type { ModoContato, RegrasRadar, Visibilidade } from "@/lib/tipos-radar";
import type { EntradaPedido } from "./validacao";
import { dataHoraCurta, FOCO_LINK, faixaPreco, rotuloPrazo } from "./util";
import {
  NOMES_PASSOS_PEDIDO,
  TEXTO_VISIBILIDADE,
  TOTAL_PASSOS_PEDIDO,
  cidadesDoRascunho,
  estadoRetomada,
  type EstadoRetomada,
  cidadesParaEnvio,
  erroDoPasso,
  juntarFala,
  passoDoCampo,
  podePublicar,
  textoArea,
  type NumeroPasso,
} from "./passos-pedido";
import { BotaoFalar } from "./botao-falar";
import { EscolherArea } from "./escolher-area";
import { EscolherVisibilidade } from "./escolher-visibilidade";
import { PerguntasIA } from "./ia/perguntas-ia";
import { ParecidosIA } from "./ia/parecidos-ia";
import { juntarResposta, proximaEtapaIA, respostaAindaVale, type EtapaIA } from "./ia/fluxo-ia";

type Props = {
  textoInicial: string;
  geral?: { id: string; nome: string };
  categoriaInicial?: string | null;
  precoMinInicial?: string;
  precoMaxInicial?: string;
  /** "Pedir de novo": detalhes e quem vê do pedido antigo. */
  detalhesInicial?: string;
  visibilidadeInicial?: Visibilidade;
  categorias: { id: string; nome: string; filhas: { id: string; nome: string }[] }[];
  /** Cidades ativas da região do cadastro. */
  cidades: { id: string; nome: string }[];
  /** Cidades já marcadas (ex.: a cidade da busca). Vazio = toda a região. */
  cidadesIniciais?: string[];
  regras: RegrasRadar;
  /** Celular ainda não confirmado e o painel não exige o código: pede o WhatsApp aqui. */
  pedirWhatsapp?: boolean;
  whatsappInicial?: string;
  /** DDD da região: o exemplo do campo de WhatsApp usa ele. */
  ddd?: string | null;
  dono?: string;
  assistente?: string;
  confirmar?: string;
  /** Perguntas ou parecidos da IA ligados no painel. Desligado: o "Continuar" nem vai ao servidor. */
  iaNoPedido?: boolean;
  /** Sem login: o último botão guarda o rascunho no aparelho e manda entrar (não publica). */
  anonimo?: boolean;
  /** Voltou do login (?retomar=1): abre o rascunho guardado já no resumo. */
  retomar?: boolean;
};

// Uma pergunta por tela (Modo fácil, docs/designs/radar-v2.md).
const PERGUNTAS: Record<NumeroPasso, string> = {
  1: "O que você está procurando?",
  2: "Onde?",
  3: "Quem pode ver?",
  4: "Confira seu pedido",
};

// Erros que aparecem embaixo do próprio campo; o resto vai para o aviso geral.
const CAMPOS_COM_ERRO = ["titulo", "detalhes", "categoria", "preco", "preco_min_centavos", "preco_max_centavos", "cidade", "cidades", "visibilidade", "prazo", "whatsapp"];
const TITULO_PARECIDOS = "Achamos isso na região. Quer ver?";
const ESPERA_IA_MS = 5000;
const ROTULO_GRUPO = "text-facil font-semibold text-texto";
const TEXTO_ERRO = "text-facil font-semibold text-perigo";

export function FormPedido({ dono, assistente, confirmar, textoInicial, geral, categoriaInicial = null, precoMinInicial = "", precoMaxInicial = "", detalhesInicial = "", visibilidadeInicial = "lojas", categorias, cidades, cidadesIniciais = [], regras, pedirWhatsapp = false, whatsappInicial = "", ddd = null, iaNoPedido = false, anonimo = false, retomar = false }: Props) {
  const router = useRouter();
  const formulario = useRef<HTMLFormElement>(null);
  const pergunta = useRef<HTMLHeadingElement>(null);
  const trocouPasso = useRef(false);
  /** Quando o passo 4 apareceu: o toque duplo em "Continuar" não pode publicar sem a pessoa ver o resumo. */
  const chegouNoPasso4 = useRef<number | null>(null);
  const trava = useRef(false);
  const chaveEnvio = useRef<string | null>(null);
  const [passo, setPasso] = useState<NumeroPasso>(1);
  const [titulo, setTitulo] = useState(textoInicial);
  const [detalhes, setDetalhes] = useState(detalhesInicial.slice(0, 1000));
  const [escolha, setCategoriaId] = useState<string | null | undefined>(categoriaInicial ?? undefined);
  const [filtro, setFiltro] = useState("");
  const { opcoes, sugestao } = categoriasPedido(categorias, titulo, filtro);
  const categoriaId = escolha === undefined ? sugestao?.id ?? null : escolha;
  const [precoMin, setPrecoMin] = useState(precoMinInicial);
  const [precosAbertos, setPrecosAbertos] = useState(Boolean(precoMinInicial || precoMaxInicial));
  const [precoMax, setPrecoMax] = useState(precoMaxInicial);
  const [area, setArea] = useState<string[]>(cidadesIniciais);
  const [visibilidade, setVisibilidade] = useState<Visibilidade>(visibilidadeInicial);
  const whatsapp = useCampoTelefone(whatsappInicial, { obrigatorio: pedirWhatsapp, ddd });
  // Só um jeito de receber: propostas por prazo (o contato direto por WhatsApp saiu do formulário).
  const modo: ModoContato = "propostas_prazo";
  const [prazo, setPrazo] = useState<number | null>(regras.prazosHoras[1] ?? regras.prazosHoras[0] ?? null);
  const [erro, setErro] = useState<{ texto: string; campo?: string; celular?: boolean } | null>(null);
  const [enviando, iniciar] = useTransition();
  // IA do Radar (fase 3): perguntas para pedido vago e anúncios parecidos, entre o passo 1 e o 2.
  // Sem IA (desligada, teto, demora, erro) as ações devolvem null e o pedido segue direto para "Onde?".
  const [etapaIA, setEtapaIA] = useState<EtapaIA>(null);
  const [perguntasIA, setPerguntasIA] = useState<PerguntaIA[]>([]);
  const [parecidosIA, setParecidosIA] = useState<ParecidoIA[]>([]);
  const [pensando, setPensando] = useState(false);
  const pedidoIA = useRef(0);
  const tituloComIA = useRef<string | null>(null);
  // A data final depende da hora do aparelho: calculada só no navegador (evita diferença com o servidor).
  const [agora, setAgora] = useState<number | null>(null);
  // Volta do login: o rascunho só existe no aparelho, então é lido depois de montar.
  const [retomado, setRetomado] = useState<EstadoRetomada | null>(null);

  const temPrazos = regras.prazosHoras.length > 0;
  const fimPrazo = agora && prazo ? dataHoraCurta(new Date(agora + prazo * 3600_000)) : null;
  const idsValidos = cidades.map((c) => c.id);

  useEffect(() => {
    const r = lerRascunho();
    // O ?retomar=1 sai do endereço: recarregar ou voltar depois de publicar não mostra "não achamos".
    if (retomar) window.history.replaceState(null, "", window.location.pathname);
    const area = r ? cidadesDoRascunho(r.cidadesIds, cidades.map((c) => c.id)) : null;
    const estado = estadoRetomada({ retomar, anonimo, temRascunho: !!r, perdeuCidades: !!area?.perdeu });
    setRetomado(estado);
    if (!r || !area || !estado || estado === "sem_rascunho") return;
    setTitulo(r.titulo);
    setDetalhes(r.detalhes);
    setCategoriaId(r.categoriaId);
    setPrecoMin(r.precoMin);
    setPrecoMax(r.precoMax);
    setPrecosAbertos(Boolean(r.precoMin || r.precoMax));
    setArea(area.ids);
    setVisibilidade(r.visibilidade);
    if (r.prazoHoras != null && regras.prazosHoras.includes(r.prazoHoras)) setPrazo(r.prazoHoras);
    irPara(area.perdeu ? 2 : TOTAL_PASSOS_PEDIDO);
    // Só na montagem: o rascunho é lido uma vez (e só sai do aparelho ao publicar).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Ao trocar de passo, o foco vai para a pergunta (leitor de tela lê a tela nova).
  useEffect(() => {
    if (!trocouPasso.current) return;
    trocouPasso.current = false;
    pergunta.current?.focus();
  }, [passo, etapaIA]);

  // Com erro, o foco vai para o campo do erro (ou para o aviso).
  useEffect(() => {
    if (!erro) return;
    if (erro.campo?.startsWith("preco") && !precosAbertos) { setPrecosAbertos(true); return; }
    const campos: Record<string, string> = { preco_min_centavos: "preco_min", preco_max_centavos: "preco_max", preco: "preco_max" };
    const nome = campos[erro.campo ?? ""] ?? erro.campo;
    const alvo = nome ? formulario.current?.elements.namedItem(nome) : null;
    if (alvo instanceof HTMLElement) alvo.focus();
    else formulario.current?.querySelector<HTMLElement>('[role="alert"]')?.focus();
  }, [erro, precosAbertos]);

  function irPara(n: NumeroPasso) {
    trocouPasso.current = true;
    chegouNoPasso4.current = n === TOTAL_PASSOS_PEDIDO ? Date.now() : null;
    setAgora(chegouNoPasso4.current);
    setPasso(n);
  }

  function entrada(): EntradaPedido {
    return {
      chaveEnvio: (chaveEnvio.current ??= assistente ?? crypto.randomUUID()),
      titulo,
      detalhes,
      categoriaId,
      precoMin,
      precoMax,
      cidadesIds: cidadesParaEnvio(area),
      visibilidade,
      modo,
      prazoHoras: prazo,
      whatsapp: pedirWhatsapp ? whatsapp.campo.value : undefined,
    };
  }

  function mostrarErro(texto: string, campo?: string, celular?: boolean) {
    const destino = campo && CAMPOS_COM_ERRO.includes(campo) ? passoDoCampo(campo) : passo;
    if (destino !== passo) {
      chegouNoPasso4.current = null;
      setPasso(destino);
    }
    setErro({ texto, campo, celular });
  }

  function continuar() {
    setErro(null);
    const invalida = erroDoPasso(passo, entrada(), idsValidos);
    if (invalida) return mostrarErro(invalida.erro, invalida.campo);
    if (passo === 1) return perguntarIA();
    if (passo < TOTAL_PASSOS_PEDIDO) irPara((passo + 1) as NumeroPasso);
  }

  /** Depois do passo 1: a IA olha o pedido uma vez por título (voltar e continuar de novo não gasta outra vez). */
  function perguntarIA() {
    if (pensando) return;
    const t = titulo.trim();
    if (!iaNoPedido || tituloComIA.current === t) return irPara(2);
    const n = ++pedidoIA.current;
    setPensando(true);
    // O servidor corta em 3,5 s; aqui esperamos no máximo 5 s (rede lenta) e seguimos sem IA.
    comPrazo(iaDoPedido(titulo, detalhes), ESPERA_IA_MS).then((r) => {
      if (!respostaAindaVale(n, pedidoIA.current)) return;
      setPensando(false);
      // Estourou o tempo: não marca o título, para o próximo "Continuar" tentar de novo.
      if (r) tituloComIA.current = t;
      const perguntas = r?.perguntas ?? [];
      const parecidos = r?.parecidos ?? [];
      setPerguntasIA(perguntas);
      setParecidosIA(parecidos);
      const proxima = proximaEtapaIA(null, perguntas, parecidos);
      if (proxima) {
        trocouPasso.current = true;
        setEtapaIA(proxima);
      } else irPara(2);
    });
  }

  function avancarIA() {
    const proxima = proximaEtapaIA(etapaIA, perguntasIA, parecidosIA);
    trocouPasso.current = true;
    if (proxima) return setEtapaIA(proxima);
    setEtapaIA(null);
    irPara(2);
  }

  function responderIA(opcao: string) {
    if (etapaIA?.tipo !== "pergunta") return;
    const p = perguntasIA[etapaIA.indice];
    if (p) setDetalhes((d) => juntarResposta(d, p.rotulo, opcao));
    avancarIA();
  }

  function voltar() {
    setErro(null);
    if (etapaIA) {
      trocouPasso.current = true;
      setEtapaIA(null);
      return;
    }
    if (passo > 1) irPara((passo - 1) as NumeroPasso);
  }

  function enviar() {
    if (trava.current || !podePublicar(chegouNoPasso4.current, Date.now())) return;
    setErro(null);
    const dados = entrada();
    const invalida = erroDoPasso(4, dados, idsValidos);
    if (invalida) return mostrarErro(invalida.erro, invalida.campo);
    if (modo === "propostas_prazo" && !regras.prazosHoras.includes(prazo ?? 0)) return mostrarErro("Escolha um prazo da lista.", "prazo");
    if (pedirWhatsapp && !whatsapp.valido) return mostrarErro("Digite seu WhatsApp com DDD, por exemplo (89) 99999-0000.", "whatsapp");
    trava.current = true;
    if (anonimo) {
      // Só o pedido: sem chave de envio nem telefone.
      guardarRascunho({ titulo, detalhes, categoriaId, precoMin, precoMax, cidadesIds: dados.cidadesIds ?? [], visibilidade, modo, prazoHoras: prazo });
      router.push(`/entrar?redirect_url=${encodeURIComponent(LINK_RETOMAR_PEDIDO)}`);
      return;
    }
    iniciar(async () => {
      try {
        const r = await criarPedido(dados);
        if (!r.ok) {
          mostrarErro(r.erro, r.campo, r.precisaCelular);
          return;
        }
        limparRascunho();
        if (dono && assistente) {
          const atual = progressoAtual(dono);
          if (atual?.tentativa === assistente) salvarProgresso(dono, { ...atual, pedidoId: r.id });
        }
        router.push(comAssistente(`${linkMeuPedidoRadar(r.id)}?novo=1`, assistente));
      } catch {
        setErro({ texto: "Não conseguimos confirmar o envio. Seus dados continuam aqui; tente novamente." });
      } finally {
        trava.current = false;
      }
    });
  }

  function aoEnviarFormulario(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (etapaIA) return;
    if (passo < TOTAL_PASSOS_PEDIDO) continuar();
    else enviar();
  }

  const erroDe = (...campos: string[]) => (erro && campos.includes(erro.campo ?? "") ? erro.texto : null);
  const erroGeral = erro && !CAMPOS_COM_ERRO.includes(erro.campo ?? "") ? erro : null;
  const precoTexto = faixaPreco(centavosDoTexto(precoMin), centavosDoTexto(precoMax));

  return (
    <form ref={formulario} onSubmit={aoEnviarFormulario} noValidate className="flex min-h-0 min-w-0 flex-1 flex-col">
      <fieldset disabled={enviando || pensando} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto pb-2 [overflow-wrap:anywhere]">
        {retomado === "sem_rascunho" ? (
          <Alert variant="warning" role="status" className="text-facil">Não achamos o pedido que você começou. Escreva de novo, é rápido.</Alert>
        ) : retomado === "perdeu_cidades" && passo === 2 ? (
          <Alert variant="warning" role="status">A área mudou. Confira as cidades antes de continuar.</Alert>
        ) : retomado && passo === TOTAL_PASSOS_PEDIDO ? (
          <Alert variant="success" role="status" className="text-facil">
            {retomado === "continua" ? "Seu pedido continua aqui. Confira e toque em Entrar para publicar." : "Pronto, você entrou. Confira seu pedido e toque em Publicar."}
            {retomado === "perdeu_cidades" && " Algumas cidades ficam fora da sua região e saíram do pedido."}
          </Alert>
        ) : null}
        <IndicadorPasso passo={passo} />
        <h1 ref={pergunta} id="pergunta-passo" tabIndex={-1} className="text-facil-titulo font-semibold text-beringela outline-none">
          {etapaIA?.tipo === "pergunta" ? perguntasIA[etapaIA.indice]?.pergunta : etapaIA?.tipo === "parecidos" ? TITULO_PARECIDOS : PERGUNTAS[passo]}
        </h1>

        {etapaIA?.tipo === "pergunta" && perguntasIA[etapaIA.indice] && (
          <PerguntasIA pergunta={perguntasIA[etapaIA.indice]} onResponder={responderIA} onPular={avancarIA} />
        )}
        {etapaIA?.tipo === "parecidos" && <ParecidosIA parecidos={parecidosIA} onContinuar={avancarIA} />}

        {passo === 1 && !etapaIA && (
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-base text-texto-suave">As propostas dependem das lojas da região. Pode não haver ofertas.</p>
            <Campo
              tamanho="grande"
              rotulo="Em poucas palavras"
              name="titulo"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={120}
              placeholder="Ex.: Geladeira frost free usada"
              erro={erroDe("titulo")}
              autoComplete="off"
            />
            <BotaoFalar
              onTexto={(fala) => {
                const r = juntarFala(titulo, detalhes, fala);
                setTitulo(r.titulo);
                setDetalhes(r.detalhes);
              }}
            />
            <Seletor
              tamanho="grande"
              rotulo={escolha === undefined && sugestao ? "Categoria sugerida" : "Categoria"}
              name="categoria"
              value={categoriaId ?? ""}
              onChange={(e) => setCategoriaId(e.target.value || null)}
              erro={erroDe("categoria")}
              dica={opcoes.length ? undefined : "Nenhuma categoria encontrada. Troque ou limpe o filtro."}
            >
              <option value="">Escolha uma categoria</option>
              {opcoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
            </Seletor>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <details className="min-w-0 open:w-full">
                <summary className="min-h-acao cursor-pointer content-center rounded-campo text-base font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">
                  Filtrar categorias{filtro && ` · ${filtro}`}
                </summary>
                <Campo tamanho="grande" rotulo="Nome da categoria" name="filtro-categoria" value={filtro}
                  onChange={(e) => { setFiltro(e.target.value); setCategoriaId(null); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      formulario.current?.querySelector<HTMLSelectElement>('select[name="categoria"]')?.focus();
                    }
                  }} autoComplete="off" />
              </details>
              {geral && !categoriaId && (
                <Botao type="button" variante="texto" tamanho="toque" className="min-h-acao max-w-full px-2" onClick={() => { setFiltro(""); setCategoriaId(geral.id); }}>
                  Usar {geral.nome}
                </Botao>
              )}
            </div>
            <Campo
              tamanho="grande"
              rotulo="Detalhes"
              name="detalhes"
              multilinha
              opcional
              value={detalhes}
              onChange={(e) => setDetalhes(e.target.value)}
              maxLength={1000}
              placeholder="Cor, tamanho, marca, se aceita usado..."
              erro={erroDe("detalhes")}
            />
            <details open={precosAbertos} onToggle={(e) => setPrecosAbertos(e.currentTarget.open)}>
              <summary className="min-h-acao cursor-pointer content-center rounded-campo text-facil font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">{precoMin || precoMax ? `Preço · ${precoTexto}` : "Preço (opcional)"}</summary>
              <fieldset className="@container flex flex-col gap-2">
                <legend className="sr-only">Quanto quer pagar?</legend>
                <div className="grid gap-2 @2xs:grid-cols-2">
                  <Campo tamanho="grande" rotulo="De" name="preco_min" prefixo="R$" inputMode="decimal" value={precoMin} onChange={(e) => setPrecoMin(e.target.value)} placeholder="0" erro={erroDe("preco_min_centavos")} />
                  <Campo tamanho="grande" rotulo="Até" name="preco_max" prefixo="R$" inputMode="decimal" value={precoMax} onChange={(e) => setPrecoMax(e.target.value)} placeholder="0" erro={erroDe("preco_max_centavos", "preco")} />
                </div>
              </fieldset>
            </details>
          </div>
        )}

        {passo === 2 && (
          <div role="radiogroup" aria-labelledby="pergunta-passo" className="flex flex-col gap-2">
            <EscolherArea cidades={cidades} valor={area} onChange={setArea} />
            {erroDe("cidades", "cidade") && <p role="alert" tabIndex={-1} className={TEXTO_ERRO}>{erroDe("cidades", "cidade")}</p>}
          </div>
        )}

        {passo === 3 && (
          <div role="radiogroup" aria-labelledby="pergunta-passo" className="flex flex-col gap-2">
            <EscolherVisibilidade valor={visibilidade} onChange={setVisibilidade} />
            {erroDe("visibilidade") && <p role="alert" tabIndex={-1} className={TEXTO_ERRO}>{erroDe("visibilidade")}</p>}
          </div>
        )}

        {passo === 4 && (
          <div className="flex flex-col gap-3">
            {temPrazos ? (
              <fieldset className="flex min-w-0 flex-col gap-2">
                <legend className={`${ROTULO_GRUPO} mb-2`}>Receber propostas por</legend>
                <div className="flex flex-wrap gap-2">
                  {regras.prazosHoras.map((h) => (
                    <Chip key={h} ativo={prazo === h} onClick={() => setPrazo(h)} tamanho="grande" className="max-w-full px-3 whitespace-normal">
                      {rotuloPrazo(h)}
                    </Chip>
                  ))}
                </div>
                {fimPrazo && <p role="status" className="text-base text-texto-suave">Até {fimPrazo}, se publicar agora.</p>}
                {erroDe("prazo") && <p role="alert" tabIndex={-1} className={TEXTO_ERRO}>{erroDe("prazo")}</p>}
              </fieldset>
            ) : (
              <Alert variant="warning" role="alert">Não há prazos disponíveis para publicar. Tente novamente mais tarde.</Alert>
            )}

            {pedirWhatsapp ? (
              <Campo
                tamanho="grande"
                rotulo="Seu WhatsApp"
                name="whatsapp"
                {...whatsapp.campo}
                erro={whatsapp.erro ?? erroDe("whatsapp")}
                dica="Use o DDD. Seu número fica oculto. Você decide com quem falar."
              />
            ) : (
              <p className="text-facil text-texto-suave">Seu número fica oculto. Você escolhe com quem conversar.</p>
            )}

            <section aria-label="Seu pedido" className="rounded-card border border-borda bg-cartao px-3">
              <dl className="divide-y divide-borda">
                <LinhaResumo rotulo="Pedido" valor={titulo.trim()} passo={1} irPara={irPara} />
                <LinhaResumo rotulo="Preço" valor={precoTexto} passo={1} irPara={() => { setPrecosAbertos(true); irPara(1); }} />
                <LinhaResumo rotulo="Onde" valor={textoArea(area, cidades)} passo={2} irPara={irPara} />
                <LinhaResumo rotulo="Quem vê" valor={TEXTO_VISIBILIDADE[visibilidade].titulo} passo={3} irPara={irPara} />
              </dl>
            </section>
          </div>
        )}

        {erroGeral && (
          <Alert variant="destructive" role="alert" tabIndex={-1} className="flex flex-col gap-2 text-facil">
            <span>{erroGeral.texto}</span>
            {erroGeral.celular && (
              <Link href={confirmar ?? "/confirmar-celular?destino=%2Fradar%2Fpedir"} className={`min-h-12 content-center underline underline-offset-4 ${FOCO_LINK}`}>
                Confirmar meu celular
              </Link>
            )}
          </Alert>
        )}

      </fieldset>
      <fieldset disabled={enviando || pensando} className="min-w-0 shrink-0 border-t border-borda bg-fundo pt-2 pb-[env(safe-area-inset-bottom)]">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2 [&>*]:min-w-0 [&>*]:flex-auto [&>*]:px-2">
            {passo === 1 && !etapaIA ? <Botao href={LINK_RADAR} variante="secundario" icone={<ArrowLeft />} tamanho="grande">Voltar</Botao> : (
              <Botao variante="secundario" icone={<ArrowLeft />} onClick={voltar} tamanho="grande">
                Voltar
              </Botao>
            )}
            {etapaIA ? null : passo < TOTAL_PASSOS_PEDIDO ? (
              <Botao key="continuar" type="submit" icone={<ArrowRight />} tamanho="grande" carregando={pensando} textoCarregando="Um momento...">
                Continuar
              </Botao>
            ) : anonimo ? (
              <Botao key="entrar" type="submit" disabled={!temPrazos} icone={<LogIn />} tamanho="grande">
                Entrar para publicar
              </Botao>
            ) : (
              <Botao key="publicar" type="submit" disabled={!temPrazos} carregando={enviando} textoCarregando="Publicando..." icone={<Megaphone />} tamanho="grande">
                Publicar pedido
              </Botao>
            )}
          </div>
          {passo === TOTAL_PASSOS_PEDIDO && anonimo && (
            <p className="text-center text-base text-texto-suave">Ao entrar, você retoma este pedido.</p>
          )}
          {passo === TOTAL_PASSOS_PEDIDO && !anonimo && regras.pedidosAbertosMax != null && (
            <p className="text-center text-base text-texto-suave">Limite de {regras.pedidosAbertosMax} {regras.pedidosAbertosMax === 1 ? "pedido ativo" : "pedidos ativos"}.</p>
          )}
        </div>
      </fieldset>
    </form>
  );
}

/** "Passo N de 4 · Nome" com as barrinhas, como no assistente do anúncio (cabecalho-passo.tsx). */
function IndicadorPasso({ passo }: { passo: NumeroPasso }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-texto-suave">
        Passo {passo} de {TOTAL_PASSOS_PEDIDO} · {NOMES_PASSOS_PEDIDO[passo - 1]}
      </p>
      <ol className="flex gap-1" aria-hidden>
        {NOMES_PASSOS_PEDIDO.map((nome, i) => (
          <li key={nome} className={`h-1.5 flex-1 rounded-full ${i < passo ? "bg-laranja" : "bg-borda"}`} />
        ))}
      </ol>
    </div>
  );
}

function LinhaResumo({ rotulo, valor, passo, irPara }: { rotulo: string; valor: string; passo: NumeroPasso; irPara: (n: NumeroPasso) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 py-1">
      <div className="flex min-w-0 flex-1 basis-24 flex-col">
        <dt className="text-rotulo text-texto-suave">{rotulo}</dt>
        <dd className="text-facil leading-tight font-semibold text-texto">{valor}</dd>
      </div>
      <Botao variante="texto" onClick={() => irPara(passo)} tamanho="grande" className="ml-auto shrink-0 px-1">
        Alterar<span className="sr-only"> {rotulo.toLowerCase()}</span>
      </Botao>
    </div>
  );
}
