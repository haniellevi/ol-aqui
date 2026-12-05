"use client";

import Image from "next/image";
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { Search, ShieldCheck } from "lucide-react";
import { CardAnuncio } from "@/components/anuncio/card-anuncio";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cidadeUf, preco, quandoCard } from "@/lib/formato";
import type { AnuncioDemo, CategoriaDemo, DadosDemo } from "@/components/demo/design/dados";

// A parte com estado da variante Impeccable: a pergunta, os atalhos, o resultado, o pedido no Radar
// e o detalhe do anúncio. Tudo local, sem servidor: filtra os dados de exemplo.

// Cenário vazio: não há anúncio para contar, então os atalhos são estes, nesta ordem.
const CATEGORIAS_FIXAS = ["veiculos", "imoveis", "agro", "eletrodomesticos"];

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

type Props = { dados: DadosDemo; aside: ReactNode };

export function PainelInicio({ dados, aside }: Props) {
  const [texto, setTexto] = useState("");
  const [pedido, setPedido] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [categoria, setCategoria] = useState<string | null>(null);
  const [aberto, setAberto] = useState<string | null>(null);
  const [avisoContato, setAvisoContato] = useState(false);

  const nomeDe = new Map(dados.categorias.map((c) => [c.slug, c.nome]));
  const termos = normalizar(texto).split(/\s+/).filter(Boolean);

  const filtrados: AnuncioDemo[] = dados.anuncios
    .filter((a) => !categoria || a.categoria === categoria)
    .filter((a) => {
      if (termos.length === 0) return true;
      const alvo = normalizar(`${a.titulo} ${nomeDe.get(a.categoria) ?? ""} ${a.cidade}`);
      return termos.every((t) => alvo.includes(t));
    })
    .sort((x, y) => Date.parse(y.criado_em) - Date.parse(x.criado_em));

  const semAnuncios = dados.anuncios.length === 0;
  const mostrarAmostra = !semAnuncios && termos.length === 0 && !categoria;
  const lista = mostrarAmostra ? filtrados.slice(0, 6) : filtrados;
  const semResultado = !semAnuncios && filtrados.length === 0;
  const mostrarPedido = semAnuncios || semResultado;
  const detalhe = aberto ? dados.anuncios.find((a) => a.id === aberto) : undefined;

  const atalhos: CategoriaDemo[] =
    dados.cenario === "cheio"
      ? dados.categorias.filter((c) => c.anuncios > 0).slice(0, 6)
      : CATEGORIAS_FIXAS.map((s) => dados.categorias.find((c) => c.slug === s)).filter((c): c is CategoriaDemo => !!c);

  function mudarBusca(valor: string) {
    setTexto(valor);
    setPedido(valor); // o que a pessoa digitou já vai para o pedido no Radar
    setEnviado(false);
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
    setEnviado(true);
  }

  const tituloResultado = termos.length || categoria
    ? `${filtrados.length} ${filtrados.length === 1 ? "anúncio encontrado" : "anúncios encontrados"}`
    : "Perto de você";

  const resultados = (
    <div className="flex flex-col gap-6">
      {lista.length > 0 && (
        <section aria-labelledby="resultado-titulo" className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-3">
            <div className="flex flex-col">
              <h2 id="resultado-titulo" className="text-lg font-semibold text-beringela tabular-nums">
                {tituloResultado}
              </h2>
              {mostrarAmostra && <p className="text-base text-texto-suave">Anúncios recentes da região.</p>}
            </div>
            <Botao href="/busca" variante="texto" tamanho="toque">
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
                  className={`olaki-toque flex w-full cursor-pointer flex-col rounded-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro [&>article]:flex-1 ${
                    aberto === a.id ? "ring-2 ring-beringela" : ""
                  }`}
                >
                  <CardAnuncio anuncio={a} semLink prioridade={i < 2} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {mostrarPedido && (
        <section aria-labelledby="pedido-titulo" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-4 md:p-5">
          <h2 id="pedido-titulo" className="text-lg font-semibold text-beringela">
            {semResultado ? "Ainda não tem isso na região" : "Ainda não tem anúncio aqui"}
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
            <form onSubmit={enviarPedido} className="flex flex-col gap-3">
              <p className="text-base text-texto-suave">Conte o que procura. As lojas da região respondem pelo Radar.</p>
              <label htmlFor="pedido-radar" className="text-rotulo font-semibold text-texto">
                Seu pedido
              </label>
              <Textarea
                id="pedido-radar"
                rows={3}
                value={pedido}
                onChange={(e) => setPedido(e.target.value)}
                placeholder="Ex.: procuro geladeira usada de até R$ 1.000"
              />
              <Botao type="submit" tamanho="acao" larguraTotal>
                Pedir no Radar
              </Botao>
            </form>
          )}
        </section>
      )}
    </div>
  );

  return (
    <div className="lg:flex lg:items-start lg:gap-8">
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        <section className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <h1 className="text-vitrine font-bold text-beringela">O que você procura?</h1>
            <p className="text-base text-texto-suave">Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região.</p>
          </div>

          <form role="search" onSubmit={(e) => e.preventDefault()} className="flex flex-col gap-3">
            <label htmlFor="busca-inicio" className="sr-only">
              O que você procura?
            </label>
            <div className="relative">
              <Input
                id="busca-inicio"
                type="search"
                value={texto}
                onChange={(e) => mudarBusca(e.target.value)}
                placeholder="Ex.: geladeira, moto, terreno"
                autoComplete="off"
                className="pr-12"
              />
              <Search className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-beringela" aria-hidden />
            </div>

            <div role="group" aria-label="Atalhos de categoria" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
              <Chip ativo={!categoria} onClick={() => setCategoria(null)} className="shrink-0">
                Todas
              </Chip>
              {atalhos.map((c) => (
                <Chip
                  key={c.slug}
                  ativo={categoria === c.slug}
                  onClick={() => setCategoria(categoria === c.slug ? null : c.slug)}
                  className="shrink-0"
                >
                  {c.nome}
                </Chip>
              ))}
            </div>
          </form>
        </section>

        {detalhe && (
          <div className="lg:hidden">
            <DetalheAnuncio a={detalhe} avisoContato={avisoContato} onContato={() => setAvisoContato(true)} onFechar={() => setAberto(null)} />
          </div>
        )}

        <div className={detalhe ? "max-lg:hidden" : undefined}>{resultados}</div>
      </div>

      <aside className="mt-8 lg:mt-0 lg:w-96 lg:shrink-0">
        {detalhe && (
          <div className="hidden lg:block">
            <DetalheAnuncio a={detalhe} avisoContato={avisoContato} onContato={() => setAvisoContato(true)} onFechar={() => setAberto(null)} />
          </div>
        )}
        <div className={detalhe ? "lg:hidden" : undefined}>{aside}</div>
      </aside>
    </div>
  );
}

function DetalheAnuncio({
  a,
  avisoContato,
  onContato,
  onFechar,
}: {
  a: AnuncioDemo;
  avisoContato: boolean;
  onContato: () => void;
  onFechar: () => void;
}) {
  const ehLoja = a.vitrine_tipo === "loja";
  return (
    <article aria-labelledby="detalhe-titulo" className="flex flex-col gap-4 rounded-card border border-borda bg-cartao p-4">
      <div className="flex items-center justify-between gap-3">
        <Botao variante="texto" tamanho="toque" onClick={onFechar}>
          <span className="lg:hidden">Voltar aos resultados</span>
          <span className="max-lg:hidden">Fechar</span>
        </Botao>
      </div>

      <div className="relative aspect-4/3 overflow-hidden rounded-campo bg-selecao">
        {a.capa && (
          <Image src={a.capa} alt={`Foto de exemplo: ${a.titulo}`} fill unoptimized sizes="(min-width: 1024px) 384px, 100vw" className="object-cover" />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-3xl font-bold tabular-nums text-beringela">{a.preco_centavos == null ? "A combinar" : preco(a.preco_centavos)}</p>
        <h2 id="detalhe-titulo" className="text-titulo font-semibold text-beringela">
          {a.titulo}
        </h2>
        <p className="text-base text-texto-suave">
          {cidadeUf(a.cidade, a.uf)} · {quandoCard(a.criado_em)}
        </p>
        <p className="flex flex-wrap items-center gap-2 text-base text-texto">
          {ehLoja ? a.vitrine_nome : "Pessoa física"}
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
