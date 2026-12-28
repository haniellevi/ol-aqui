"use client";

import { tentativaAssistente } from "@/lib/assistente";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Camera, ImagePlus, Loader2, RotateCw, Sparkles, X } from "lucide-react";
import { FotoProdutoAki } from "@/components/aki/foto-produto-aki";
import { MAX_FOTO_ORIGINAL } from "@/lib/fotos";
import { apagarFoto } from "@/lib/dados/fotos";
import { salvarFotos } from "@/app/(conta)/anunciar/actions";
import { BotaoNovoRascunho } from "./botao-novo-rascunho";
import { AvisoErro } from "./aviso-erro";
import { BarraContinuar, BotaoPasso } from "./barra-continuar";
import { DESTINO_SAIR, urlPasso } from "./passos";
import { EVENTO_FOTO_AKI, type FotoGuardadaAki } from "@/components/aki/abrir";
import { apagarLocal, filaExclusiva, guardarFotos, pendentes, type FotoLocal } from "./fila-local";
import { processarFoto } from "./processar-fotos";
import { Badge } from "@/components/ui/badge";

// Passo 1 · Fotos. Reduz cada foto no celular, envia uma por vez (com progresso e "Tentar de novo")
// e salva a lista no rascunho a cada mudança. A primeira foto é a capa.

type EstadoFoto = "fila" | "enviando" | "pronta" | "erro";

type Item = {
  chave: string;
  estado: EstadoFoto;
  url?: string; // endereço público (depois de enviada)
  previa?: string; // objectURL local para mostrar enquanto envia
  local?: FotoLocal;
  persistida?: boolean;
  erro?: string;
};

const BOTAO_FOTO =
  "flex min-h-acao min-w-0 flex-1 items-center justify-center gap-1.5 rounded-card border border-beringela bg-cartao px-2 py-2 text-center sm:gap-2 sm:px-3 " +
  "text-sm font-semibold text-beringela md:text-base hover:bg-fundo active:bg-borda disabled:cursor-not-allowed disabled:opacity-60 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro";

const BOTAO_MINI =
  "grid min-h-toque min-w-toque flex-1 place-items-center rounded-campo border border-borda bg-cartao text-beringela hover:bg-fundo active:bg-borda " +
  "disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-offset-1 focus-visible:outline-laranja-escuro";

let contador = 0;
const novaChave = () => `f${Date.now()}-${contador++}`;

export function EnvioFotos({
  id: idInicial,
  usuario, vitrine, rascunho,
  inicio,
  editar,
  daRevisao,
  fotosIniciais,
  maximo,
  minimo,
  podeEditarComAki = false,
  formId = "form-fotos",
}: {
  id: string;
  usuario: string;
  vitrine: string;
  rascunho: boolean;
  inicio?: { vitrine: string; assistente?: string };
  editar: boolean;
  daRevisao?: boolean;
  fotosIniciais: string[];
  maximo: number;
  minimo: number;
  podeEditarComAki?: boolean;
  formId?: string;
}) {
  const [itens, setItens] = useState<Item[]>(() => fotosIniciais.map((url) => ({ chave: novaChave(), estado: "pronta", url })));
  const [aviso, setAviso] = useState(""); // lido pelo leitor de tela (aria-live)
  const [erro, setErro] = useState<string | null>(null);
  const [fotoAki, setFotoAki] = useState<string | null>(null);
  const itensRef = useRef(itens);
  itensRef.current = itens;
  const confirmadas = useRef(fotosIniciais);
  const operacao = useRef(false);
  const [salvando, setSalvando] = useState(false);
  const [criado, setCriado] = useState("");
  const [restaurando, setRestaurando] = useState(true);
  const [semEspaco, setSemEspaco] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const id = idInicial || criado;
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  const prontas = itens.filter((i) => i.estado === "pronta");
  const falhou = itens.some((i) => i.estado === "erro");
  // Uma foto com erro fica parada na tela; as outras seguem na fila.
  const ocupado = itens.some((i) => i.estado === "enviando" || i.estado === "fila");
  const travado = ocupado || salvando || restaurando;
  const vagas = maximo - itens.length;

  const mudar = useCallback((fn: (atual: Item[]) => Item[]) => {
    const nova = fn(itensRef.current);
    itensRef.current = nova;
    setItens(nova);
  }, []);

  const salvar = useCallback(async (lista: Item[]) => {
    try {
      const urls = lista.filter((i) => i.estado === "pronta" && i.url).map((i) => i.url as string);
      const resultado = await salvarFotos(id, urls, confirmadas.current);
      if (resultado.ok) confirmadas.current = urls;
      else {
        setErro(resultado.erro.mensagem);
        if (resultado.fotosAtuais) {
          const atuais = resultado.fotosAtuais;
          confirmadas.current = atuais;
          mudar((l) => [
            ...atuais.map<Item>((url) => {
              const local = l.find((i) => i.url === url);
              return { chave: local?.chave ?? novaChave(), previa: local?.previa, url, estado: "pronta" };
            }),
            ...l.filter((i) => i.estado !== "pronta" && (!i.url || !atuais.includes(i.url))),
          ]);
        }
      }
      return resultado.ok;
    } catch {
      setErro("Não conseguimos confirmar o salvamento das fotos. Confira a conexão e tente de novo.");
      return false;
    }
  }, [id, mudar]);

  useEffect(() => {
    let ativo = true;
    pendentes(usuario).then((todas) => {
      if (!ativo) return;
      const candidatas = todas.filter((f) => f.vitrine === vitrine && f.rascunho === rascunho &&
        (idInicial ? f.anuncio === idInicial : f.iniciar));
      const destino = candidatas[0]?.anuncio;
      if (!destino) return;
      if (!idInicial) setCriado(destino);
      mudar((lista) => [...lista, ...candidatas.filter((f) => f.anuncio === destino)
        .map<Item>((local) => ({ chave: local.chave, local, persistida: true, estado: "fila" }))]);
    }).catch(() => { if (ativo) setSemEspaco(true); })
      .finally(() => { if (ativo) setRestaurando(false); });
    return () => { ativo = false; };
  }, [usuario, vitrine, rascunho, idInicial, mudar]);

  useEffect(() => {
    const retomar = () => {
      if (document.hidden || navigator.onLine === false) return;
      mudar((l) => l.map((i) => i.estado === "erro" ? { ...i, estado: "fila", erro: undefined } : i));
    };
    window.addEventListener("online", retomar);
    document.addEventListener("visibilitychange", retomar);
    return () => {
      window.removeEventListener("online", retomar);
      document.removeEventListener("visibilitychange", retomar);
    };
  }, [mudar]);

  useEffect(() => {
    if (operacao.current || restaurando) return;
    const proxima = itensRef.current.find((i) => i.estado === "fila");
    if (!proxima?.local) return;
    operacao.current = true;
    setSalvando(true);
    mudar((l) => l.map((i) => i.chave === proxima.chave ? { ...i, estado: "enviando", erro: undefined } : i));
    setAviso("Enviando e salvando a foto...");
    const falhar = (mensagem: string) => {
      mudar((l) => l.map((i) => i.chave === proxima.chave ? { ...i, estado: "erro", erro: mensagem } : i));
      setAviso(mensagem);
    };
    processarFoto(proxima.local, !!proxima.persistida, (arquivo) => {
      if (proxima.previa) return;
      const previa = URL.createObjectURL(arquivo);
      mudar((l) => l.map((i) => i.chave === proxima.chave ? { ...i, previa } : i));
    }).then((resultado) => {
      if ("erro" in resultado) return falhar(resultado.erro);
      confirmadas.current = resultado.fotos;
      mudar((lista) => [
        ...resultado.fotos.map<Item>((url) => {
          const item = lista.find((i) => i.url === url || (url === resultado.url && i.chave === proxima.chave));
          return { chave: item?.chave ?? novaChave(), previa: item?.previa, estado: "pronta", url };
        }),
        ...lista.filter((i) => i.estado !== "pronta" && i.chave !== proxima.chave),
      ]);
      setAviso("Foto salva no rascunho.");
    }).catch(() => falhar("Não foi possível enviar a foto. Confira a conexão e tente de novo."))
      .finally(() => {
        operacao.current = false;
        setSalvando(false);
      });
  }, [itens, salvando, restaurando, mudar]);

  // Evita sair sem perceber que ainda há arquivos sem confirmação de salvamento.
  const pendente = travado || falhou;
  const protegida = !guardando && itens.some((i) => i.persistida) && !itens.some((i) => i.local && !i.persistida);
  useEffect(() => {
    if (!pendente || protegida || restaurando) return;
    const antesDeSair = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const aoNavegar = (e: MouseEvent) => {
      const link = (e.target as Element)?.closest?.("a[href]");
      if (!link) return;
      e.preventDefault();
      e.stopPropagation();
      setErro("Antes de sair, espere o envio terminar e tente novamente ou remova as fotos com erro.");
    };
    window.addEventListener("beforeunload", antesDeSair);
    document.addEventListener("click", aoNavegar, true);
    return () => {
      window.removeEventListener("beforeunload", antesDeSair);
      document.removeEventListener("click", aoNavegar, true);
    };
  }, [pendente, protegida, restaurando]);

  // O Merc guardou no rascunho a foto que a pessoa mandou para ele: mostra aqui sem salvar de novo.
  useEffect(() => {
    const ouvir = (e: Event) => {
      const { anuncioId, url } = (e as CustomEvent<FotoGuardadaAki>).detail ?? {};
      if (!id || anuncioId !== id || !url) return;
      if (operacao.current) return; // a comparação no servidor reconcilia o envio em andamento
      confirmadas.current = confirmadas.current.includes(url) ? confirmadas.current : [...confirmadas.current, url];
      mudar((l) => (l.some((i) => i.url === url) ? l : [...l, { chave: novaChave(), estado: "pronta", url }]));
    };
    window.addEventListener(EVENTO_FOTO_AKI, ouvir);
    return () => window.removeEventListener(EVENTO_FOTO_AKI, ouvir);
  }, [id, mudar]);

  // Libera a memória das prévias ao sair da tela.
  useEffect(() => () => itensRef.current.forEach((i) => i.previa && URL.revokeObjectURL(i.previa)), []);

  async function escolher(arquivos: FileList | null) {
    if (operacao.current || restaurando) return;
    setErro(null);
    if (!arquivos?.length) return;
    const lista = Array.from(arquivos).filter((a) => (a.type.startsWith("image/") || a.type === "") && a.size > 0 && a.size <= MAX_FOTO_ORIGINAL);
    const cabe = lista.slice(0, Math.max(0, maximo - itensRef.current.length));
    if (lista.length < arquivos.length) setErro("Alguns arquivos não foram incluídos. Escolha fotos de até 20 MB cada.");
    else if (cabe.length < lista.length) setErro(`Cabem no máximo ${maximo} fotos. Foram incluídas ${cabe.length}.`);
    if (!cabe.length) return;
    const anuncio = id || crypto.randomUUID();
    const agora = Date.now();
    const fotos = cabe.map<FotoLocal>((arquivo, i) => ({
      chave: crypto.randomUUID(), usuario, vitrine, anuncio, iniciar: !!inicio,
      rascunho, ordem: agora + i, arquivo,
    }));
    operacao.current = true;
    setSalvando(true);
    setGuardando(true);
    let persistida = false;
    try {
      await guardarFotos(fotos);
      persistida = true;
    } catch {
      setSemEspaco(true);
    } finally {
      operacao.current = false;
      setSalvando(false);
    }
    setGuardando(false);
    if (!id) setCriado(anuncio);
    mudar((l) => [...l, ...fotos.map<Item>((local) => ({ chave: local.chave, estado: "fila", local, persistida }))]);
  }

  function tentarDeNovo(chave: string) {
    if (operacao.current) return;
    setErro(null);
    mudar((l) => l.map((i) => i.chave === chave ? { ...i, estado: "fila", erro: undefined } : i));
  }

  async function alterar(lista: Item[], mensagem: string) {
    if (operacao.current || ocupado) return false;
    operacao.current = true;
    setSalvando(true);
    setErro(null);
    try {
      if (!await salvar(lista)) return false;
      mudar(() => lista);
      setAviso(mensagem);
      return true;
    } finally {
      operacao.current = false;
      setSalvando(false);
    }
  }

  async function tirar(chave: string) {
    const item = itensRef.current.find((i) => i.chave === chave);
    if (!item || operacao.current || ocupado) return;
    const lista = itensRef.current.filter((i) => i.chave !== chave);
    if (!item.url) {
      if (item.persistida) {
        operacao.current = true;
        setSalvando(true);
        try {
          await filaExclusiva(id, () => apagarLocal(chave));
        } catch {
          setErro("Não foi possível remover a foto deste aparelho. Tente de novo.");
          return;
        } finally {
          operacao.current = false;
          setSalvando(false);
        }
      }
      mudar(() => lista);
      if (inicio && !lista.length) setCriado("");
      setErro(null);
      setAviso("Foto removida.");
    } else if (!await alterar(lista, "Foto removida do anúncio.")) return;
    if (item.previa) URL.revokeObjectURL(item.previa);
    if (item.url) void apagarFoto(item.url).catch(() => undefined);
  }

  async function mover(chave: string, passo: -1 | 1) {
    const lista = [...itensRef.current];
    const i = lista.findIndex((x) => x.chave === chave);
    const j = i + passo;
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    await alterar(lista, `Foto movida para a posição ${j + 1}${j === 0 ? ", agora é a capa" : ""}.`);
  }

  function continuar(acao: FormDataEntryValue | null) {
    const sair = acao === "sair";
    if (operacao.current || !id) return;
    setErro(null);
    const comErro = itensRef.current.findIndex((i) => i.estado === "erro");
    if (comErro >= 0) {
      setErro(`A foto ${comErro + 1} não foi enviada. Toque em Tentar de novo ou tire a foto antes de continuar.`);
      return;
    }
    if (itensRef.current.some((i) => i.estado !== "pronta")) {
      setErro("Espere o envio terminar. Tente novamente ou remova as fotos com erro antes de continuar.");
      return;
    }
    if (!sair && prontas.length < minimo) {
      setErro(`Coloque pelo menos ${minimo} ${minimo === 1 ? "foto" : "fotos"}.`);
      return;
    }
    // Cada foto pronta já está confirmada no rascunho.
    const assistente = tentativaAssistente(new URLSearchParams(window.location.search).get("assistente"));
    // Mantenha /anunciar nas ações de envio. Mudar a rota antes remonta a tela e perde a fila.
    // Só ao avançar, registre o rascunho para o botão Voltar abrir as fotos salvas.
    if (inicio && window.location.pathname === "/anunciar") {
      window.history.replaceState(null, "", urlPasso("fotos", id, false, false, inicio.assistente));
    }
    if (acao === "salvar-revisao") window.location.assign(urlPasso("revisar", id, editar, false, assistente));
    else if (acao === "salvar") window.location.assign(`${DESTINO_SAIR}?salvo=${encodeURIComponent(id)}`);
    else window.location.assign(sair ? DESTINO_SAIR : urlPasso("categoria", id, editar, false, assistente));
  }

  async function usarFotoAki(url: string) {
    if (!fotoAki || operacao.current || travado || !itensRef.current.some((i) => i.url === fotoAki && i.estado === "pronta")) return;
    operacao.current = true;
    setSalvando(true);
    setErro(null);
    try {
      const lista = itensRef.current.map((i) => i.url === fotoAki ? { ...i, url, previa: undefined } : i);
      if (await salvar(lista)) {
        const anterior = itensRef.current.find((i) => i.url === fotoAki);
        if (anterior?.previa) URL.revokeObjectURL(anterior.previa);
        mudar(() => lista);
        setFotoAki(null);
        setAviso("A versão da Lia foi salva no anúncio.");
      }
    } finally {
      operacao.current = false;
      setSalvando(false);
    }
  }

  return (
    <>
    <form data-fila-fotos={id} data-vitrine={vitrine} id={formId} action={async (dados) => continuar(dados.get("acao"))} onSubmit={(e) => {
      e.preventDefault();
      const botao = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
      continuar(botao?.value ?? null);
    }} aria-busy={travado} className="flex flex-col gap-2 md:gap-4">
      <div className="flex gap-2 md:gap-3 @max-3xs/anunciar:flex-col">
        <button type="button" className={BOTAO_FOTO} onClick={() => camera.current?.click()} disabled={vagas <= 0 || travado}>
          <Camera className="size-5 shrink-0" aria-hidden />
          Tirar foto
        </button>
        <button type="button" className={BOTAO_FOTO} onClick={() => galeria.current?.click()} disabled={vagas <= 0 || travado}>
          <ImagePlus className="size-5 shrink-0" aria-hidden />
          Escolher da galeria
        </button>
      </div>
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          escolher(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={galeria}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          escolher(e.target.files);
          e.target.value = "";
        }}
      />

      <div className="flex flex-col gap-1 text-sm text-texto-suave">
        <p>{itens.length} de {maximo} fotos{minimo > 0 && ` · Mín. ${minimo}`} · Até 20 MB por foto</p>
        <p>{itens.length ? "A prévia mostra o recorte da busca." : "Centralize o produto. Prefira fotos de 1080 × 1080 px."}</p>
      </div>

      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {aviso}
      </p>
      {guardando && <p role="status" className="text-base text-texto-suave">Guardando fotos neste aparelho. Aguarde antes de sair.</p>}
      {semEspaco && <AvisoErro mensagem="Não foi possível guardar fotos neste aparelho. Mantenha esta tela aberta até terminar o envio." />}
      {pendente && protegida && !semEspaco && (
        <p role="status" className="text-base text-texto-suave">Fotos guardadas neste aparelho. Se fechar o app, o envio continua quando você voltar.</p>
      )}
      <AvisoErro mensagem={erro} />

      {itens.length > 0 && (
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 @max-3xs/anunciar:grid-cols-1" aria-label="Fotos do anúncio">
          {itens.map((item, i) => {
            const src = item.previa ?? item.url;
            const nome = `Foto ${i + 1}${i === 0 ? " (capa)" : ""}`;
            return (
              <li key={item.chave} className="flex flex-col gap-2 rounded-card border border-borda bg-cartao p-2">
                <div className="relative aspect-4/3 overflow-hidden rounded-campo bg-borda">
                  {src && (
                    // eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) ou foto do Storage
                    <img src={src} alt={nome} className="absolute inset-0 size-full object-cover" />
                  )}
                  {i === 0 && (
                    <Badge variant="solid" className="absolute top-1.5 left-1.5">Capa</Badge>
                  )}
                  {(item.estado === "enviando" || item.estado === "fila") && (
                    <span className="absolute inset-0 grid place-items-center bg-beringela/70 text-center text-sm font-semibold text-white">
                      <span className="flex flex-col items-center gap-1">
                        <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-hidden />
                        {item.estado === "fila" ? "Na fila" : "Enviando..."}
                      </span>
                    </span>
                  )}
                  {item.estado === "erro" && (
                    <span className="absolute inset-0 grid place-items-center bg-cartao/90 p-2">
                      <button
                        type="button"
                        onClick={() => tentarDeNovo(item.chave)}
                        disabled={travado}
                        className="inline-flex min-h-toque min-w-toque items-center gap-2 rounded-card border-2 border-beringela bg-cartao px-3 text-sm font-semibold text-beringela hover:bg-fundo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro active:bg-borda"
                      >
                        <RotateCw className="size-4" aria-hidden />
                        Tentar de novo
                      </button>
                    </span>
                  )}
                </div>
                {item.erro && <p className="px-1 text-sm font-semibold text-perigo">{item.erro}</p>}
                <div className="grid grid-cols-2 gap-2">
                  {itens.length > 1 && (
                    <>
                      <button
                        type="button"
                        className={BOTAO_MINI}
                        onClick={() => mover(item.chave, -1)}
                        disabled={i === 0 || travado || item.estado !== "pronta"}
                        aria-label={`Mover ${nome} para antes`}
                      >
                        <ArrowLeft className="size-5" aria-hidden />
                      </button>
                      <button
                        type="button"
                        className={BOTAO_MINI}
                        onClick={() => mover(item.chave, 1)}
                        disabled={i === itens.length - 1 || travado || item.estado !== "pronta"}
                        aria-label={`Mover ${nome} para depois`}
                      >
                        <ArrowRight className="size-5" aria-hidden />
                      </button>
                    </>
                  )}
                  {podeEditarComAki && item.estado === "pronta" && item.url && (
                    <button type="button" className={`${BOTAO_MINI} col-span-2 flex items-center justify-center gap-1 text-sm font-semibold`}
                      disabled={travado || (fotoAki !== null && itens.some((f) => f.url === fotoAki))} onClick={() => setFotoAki(item.url ?? null)}
                      aria-label={`Melhorar ${nome} com a Lia`}>
                      <Sparkles className="size-4" aria-hidden /> Melhorar com a Lia
                    </button>
                  )}
                  <button
                    type="button"
                    className={`${BOTAO_MINI} col-span-2 flex items-center justify-center gap-1 text-perigo`}
                    onClick={() => tirar(item.chave)}
                    disabled={travado}
                    aria-label={`Tirar ${nome}`}
                  >
                    <X className="size-5" aria-hidden /> Remover
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {fotoAki && itens.some((i) => i.url === fotoAki && i.estado === "pronta") && (
        <FotoProdutoAki key={fotoAki} anuncio={id} original={fotoAki} travado={travado}
          aplicar={(url) => { void usarFotoAki(url); }} fechar={() => setFotoAki(null)} />
      )}

      {id && <BarraContinuar>
        <BotaoPasso editar={editar} daRevisao={daRevisao} salvando={false} disabled={travado} enviandoFotos={ocupado} />
      </BarraContinuar>}
    </form>
    {inicio && !id && !travado && <BotaoNovoRascunho variante="secundario" assistente={inicio.assistente} texto="Abrir rascunho sem fotos" />}
    </>
  );
}
