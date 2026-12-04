"use client";

import Image from "next/image";
import { useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { MapPin, Search, ShieldCheck } from "lucide-react";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { buttonVariants } from "@/components/ui/button-variants";
import { Chip } from "@/components/ui/chip";
import { IconeCategoria } from "@/components/ui/icone-categoria";
import { classesEntradaGrupo, classesGrupoCampo } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cidadeUf, preco, quandoCard } from "@/lib/formato";
import { cn } from "@/lib/utils";
import type { AnuncioDemo, CategoriaDemo, DadosDemo } from "@/components/demo/design/dados";

// A parte com estado da variante Combinada. De onde veio cada escolha:
// - Impeccable: a estrutura (resultado e pedido no mesmo lugar; detalhe ao lado no computador), o pedido
//   no Radar já aberto no site vazio e o botão "Chamar no WhatsApp" com aviso de exemplo.
// - frontend-design: campo de 48 px com a lupa como botão, o atalho que escreve na própria pergunta
//   (um mecanismo só, em vez de busca + filtro) e o título que repete o que a pessoa escreveu.
// - Tastemaker: "Limpar" escrito (em vez de um X), ícone e contagem em cada atalho.
// - UI/UX Pro Max: "Pode mudar o texto antes de pedir" e o selo "Patrocinado" no detalhe.
// Tudo local, sem servidor: filtra os dados de exemplo.

const ICONE_DA_CATEGORIA: Record<string, string> = {
  veiculos: "car",
  imoveis: "house",
  agro: "tractor",
  eletrodomesticos: "refrigerator",
  moveis: "sofa",
  "celulares-e-telefonia": "smartphone",
  construcao: "hammer",
  servicos: "wrench",
  "tv-audio-e-foto": "tv",
  informatica: "laptop",
  "moda-e-beleza": "shirt",
  esporte: "bike",
  "animais-de-estimacao": "paw-print",
  infantil: "baby",
};

// Site vazio: não há anúncio para contar, então os atalhos são estes, nesta ordem.
const ATALHOS_VAZIO = ["veiculos", "imoveis", "agro", "servicos"];

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function Pergunta({ dados, apoio }: { dados: DadosDemo; apoio: ReactNode }) {
  const [texto, setTexto] = useState("");
  const [pedido, setPedido] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [faltaPedido, setFaltaPedido] = useState(false);
  const [aberto, setAberto] = useState<string | null>(null);
  const [avisoContato, setAvisoContato] = useState(false);
  const resultado = useRef<HTMLDivElement>(null);
  const campoPedido = useRef<HTMLTextAreaElement>(null);

  const chave = semAcento(texto);
  const termos = chave.split(/\s+/).filter(Boolean);
  const buscando = termos.length > 0;
  const nomeDe = new Map(dados.categorias.map((c) => [c.slug, c.nome]));
  // Escrever (ou tocar) o nome exato de uma categoria mostra a categoria inteira: o número do atalho bate com o resultado.
  const categoriaExata = dados.categorias.find((c) => semAcento(c.nome) === chave);

  const achados: AnuncioDemo[] = dados.anuncios
    .filter((a) => {
      if (!buscando) return true;
      if (categoriaExata) return a.categoria === categoriaExata.slug;
      const alvo = semAcento(`${a.titulo} ${nomeDe.get(a.categoria) ?? ""} ${a.cidade}`);
      return termos.every((t) => alvo.includes(t));
    })
    .sort((x, y) => Date.parse(y.criado_em) - Date.parse(x.criado_em));

  const siteVazio = dados.anuncios.length === 0;
  const lista = buscando ? achados : achados.slice(0, 6);
  const semResultado = !siteVazio && achados.length === 0;
  const mostrarPedido = siteVazio || semResultado;
  const detalhe = aberto ? dados.anuncios.find((a) => a.id === aberto) : undefined;

  const atalhos: CategoriaDemo[] = siteVazio
    ? ATALHOS_VAZIO.map((s) => dados.categorias.find((c) => c.slug === s)).filter((c): c is CategoriaDemo => !!c)
    : dados.categorias.filter((c) => c.anuncios > 0).slice(0, 6);

  function mudarBusca(valor: string) {
    setTexto(valor);
    setPedido(valor); // o que a pessoa escreveu já vai para o pedido no Radar: ela não digita de novo
    setEnviado(false);
    setFaltaPedido(false);
    setAberto(null);
  }

  function irParaResultado(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    resultado.current?.focus(); // no celular, recolhe o teclado e leva a leitura para o resultado
  }

  function abrir(id: string) {
    setAberto(id);
    setAvisoContato(false);
  }

  function teclarCard(e: KeyboardEvent<HTMLDivElement>, id: string) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      abrir(id);
    }
  }

  function enviarPedido(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pedido.trim()) {
      setFaltaPedido(true);
      campoPedido.current?.focus();
      return;
    }
    setEnviado(true);
  }

  const tituloResultado = buscando
    ? `${achados.length} ${achados.length === 1 ? "anúncio" : "anúncios"} para “${texto.trim()}”`
    : "Perto de você";
  const tituloPedido = semResultado ? `Ainda não tem “${texto.trim()}” por aqui` : "Peça o que você procura";

  const resultados = (
    <div ref={resultado} tabIndex={-1} className="flex flex-col gap-6 outline-none">
      <p role="status" className="sr-only">
        {!buscando ? "" : semResultado || siteVazio ? "Nenhum anúncio encontrado. Você pode pedir no Radar." : tituloResultado}
      </p>
      {lista.length > 0 && (
        <section aria-labelledby="combinada-resultado" className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <h2 id="combinada-resultado" className="text-lg font-semibold tabular-nums text-beringela">
                {tituloResultado}
              </h2>
              {!buscando && <p className="text-base text-texto-suave">Anúncios recentes da região.</p>}
            </div>
            <Botao href="/busca" variante="texto" tamanho="toque" className="shrink-0">
              Ver todos
            </Botao>
          </div>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {lista.map((a, i) => (
              <li key={a.id} className="flex">
                <div
                  role="button"
                  tabIndex={0}
                  aria-pressed={aberto === a.id}
                  onClick={() => abrir(a.id)}
                  onKeyDown={(e) => teclarCard(e, a.id)}
                  className={cn(
                    "olaki-toque flex w-full cursor-pointer flex-col rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro [&>article]:flex-1",
                    aberto === a.id && "ring-2 ring-beringela",
                  )}
                >
                  <CardAnuncio anuncio={a} semLink prioridade={i < 2} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mostrarPedido && (
        <section aria-labelledby="combinada-pedido" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4 md:p-5">
          <h2 id="combinada-pedido" className="text-lg font-semibold text-beringela">
            {tituloPedido}
          </h2>
          {enviado ? (
            <div className="flex flex-col gap-3">
              <p role="status" className="rounded-campo bg-sucesso-fundo p-3 text-base text-verde-escuro">
                Exemplo: nada foi enviado. Num pedido de verdade, as lojas da região recebem este texto e mandam ofertas.
              </p>
              <Botao variante="texto" tamanho="toque" onClick={() => setEnviado(false)} className="self-start">
                Escrever outro pedido
              </Botao>
            </div>
          ) : (
            <form onSubmit={enviarPedido} noValidate className="flex flex-col gap-3">
              <p className="text-base text-texto-suave">
                {siteVazio && !buscando ? "Ainda não tem anúncio por aqui. " : ""}
                Peça no Radar: as lojas da região leem o seu pedido e mandam ofertas.
              </p>
              <div className="flex flex-col gap-1">
                <label htmlFor="combinada-pedido-campo" className="text-rotulo font-semibold text-texto">
                  Seu pedido
                </label>
                <Textarea
                  ref={campoPedido}
                  id="combinada-pedido-campo"
                  rows={3}
                  maxLength={300}
                  value={pedido}
                  onChange={(e) => {
                    setPedido(e.target.value);
                    setFaltaPedido(false);
                  }}
                  placeholder="Ex.: procuro geladeira usada de até R$ 1.000"
                  aria-invalid={faltaPedido || undefined}
                  aria-describedby="combinada-pedido-ajuda"
                />
                <p id="combinada-pedido-ajuda" role={faltaPedido ? "alert" : undefined} className={cn("text-base", faltaPedido ? "text-perigo" : "text-texto-suave")}>
                  {faltaPedido ? "Escreva o que você procura." : "Pode mudar o texto antes de pedir."}
                </p>
              </div>
              <Botao type="submit" tamanho="acao" larguraTotal>
                Pedir no Radar
              </Botao>
            </form>
          )}
        </section>
      )}
    </div>
  );

  const painelDetalhe = detalhe && (
    <Detalhe a={detalhe} avisoContato={avisoContato} onContato={() => setAvisoContato(true)} onFechar={() => setAberto(null)} />
  );

  return (
    <div className="max-w-6xl lg:flex lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <section aria-labelledby="combinada-pergunta" className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <p className="inline-flex items-center gap-1 text-rotulo font-semibold text-texto-suave">
              <MapPin className="size-4 shrink-0" aria-hidden />
              {dados.lugar}
            </p>
            <h1 id="combinada-pergunta" className="text-vitrine font-bold text-beringela">
              O que você procura?
            </h1>
            <p className="max-w-xl text-base text-texto-suave">Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região.</p>
          </div>

          <form role="search" onSubmit={irParaResultado}>
            <label htmlFor="combinada-busca" className="sr-only">
              O que você procura?
            </label>
            <div className={cn(classesGrupoCampo, "h-acao")}>
              <input
                id="combinada-busca"
                type="text"
                inputMode="search"
                enterKeyHint="search"
                autoComplete="off"
                maxLength={120}
                value={texto}
                onChange={(e) => mudarBusca(e.target.value)}
                placeholder="Ex.: geladeira, moto, trator"
                className={classesEntradaGrupo}
              />
              {texto && (
                <Botao variante="texto" tamanho="toque" onClick={() => mudarBusca("")}>
                  Limpar
                </Botao>
              )}
              <button type="submit" aria-label="Buscar" className={cn(buttonVariants({ variant: "ghost", size: "icon-lg" }), "aspect-square size-auto h-full")}>
                <Search className="size-5" aria-hidden />
              </button>
            </div>
          </form>

          <div role="group" aria-label="Categorias" className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            {atalhos.map((c) => {
              const ativo = buscando && chave === semAcento(c.nome);
              return (
                <Chip
                  key={c.slug}
                  tamanho="toque"
                  ativo={ativo}
                  icone={<IconeCategoria nome={ICONE_DA_CATEGORIA[c.slug]} />}
                  onClick={() => mudarBusca(ativo ? "" : c.nome)}
                  className="shrink-0 snap-start"
                >
                  {c.nome}
                  {c.anuncios > 0 && <span className="ml-1.5 tabular-nums text-texto-suave">{c.anuncios}</span>}
                </Chip>
              );
            })}
          </div>
        </section>

        {painelDetalhe && <div className="lg:hidden">{painelDetalhe}</div>}
        <div className={detalhe ? "max-lg:hidden" : undefined}>{resultados}</div>
      </div>

      <aside className="mt-8 lg:mt-0 lg:w-96 lg:shrink-0">
        {painelDetalhe && <div className="max-lg:hidden">{painelDetalhe}</div>}
        <div className={detalhe ? "lg:hidden" : undefined}>{apoio}</div>
      </aside>
    </div>
  );
}

function Detalhe({ a, avisoContato, onContato, onFechar }: { a: AnuncioDemo; avisoContato: boolean; onContato: () => void; onFechar: () => void }) {
  return (
    <article aria-label={`Anúncio: ${a.titulo}`} className="flex flex-col gap-4 rounded-card border border-borda bg-cartao p-4">
      <Botao variante="texto" tamanho="toque" onClick={onFechar} className="self-start">
        <span className="lg:hidden">Voltar aos resultados</span>
        <span className="max-lg:hidden">Fechar</span>
      </Botao>

      <div className="relative aspect-4/3 overflow-hidden rounded-campo bg-selecao">
        {a.capa && <Image src={a.capa} alt={`Foto de exemplo: ${a.titulo}`} fill unoptimized sizes="(min-width: 1024px) 384px, 100vw" className="object-cover" />}
        {a.destaque && (
          <Badge variant="featured" className="absolute left-2 top-2">
            Patrocinado
          </Badge>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-3xl font-bold tabular-nums text-beringela">{a.preco_centavos == null ? "A combinar" : preco(a.preco_centavos)}</p>
        <h2 className="text-titulo font-semibold text-beringela">{a.titulo}</h2>
        <p className="text-base text-texto-suave">
          {cidadeUf(a.cidade, a.uf)} · {quandoCard(a.criado_em)}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-base text-texto">
          {a.vitrine_tipo === "loja" ? a.vitrine_nome : "Pessoa física"}
          {a.vitrine_selo && (
            <span className="inline-flex items-center gap-1 text-legenda text-texto-suave">
              <ShieldCheck className="size-4 text-verde-escuro" aria-hidden />
              Loja verificada
            </span>
          )}
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <Botao variante="whatsapp" tamanho="acao" larguraTotal onClick={onContato}>
          Chamar no WhatsApp
        </Botao>
        {avisoContato && (
          <p role="status" className="rounded-campo bg-aviso-fundo p-3 text-base text-texto">
            Exemplo: aqui abriria o WhatsApp do vendedor, e nada foi enviado. Combine a entrega e o pagamento só depois de ver o produto.
          </p>
        )}
      </div>
    </article>
  );
}
