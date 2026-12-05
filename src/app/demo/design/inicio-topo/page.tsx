import type { Metadata } from "next";
import estilos from "@/app/(publico)/inicio.module.css";
import { EntradaAssistente } from "@/components/assistente/entrada";
import { CampoBusca } from "@/components/busca/campo-busca";
import { FaixaCategorias } from "@/components/categorias/faixa-categorias";
import { dadosDemo } from "@/components/demo/design/dados";
import { CriarAnuncioInicio } from "@/components/paginas/acoes-inicio";

export const metadata: Metadata = { title: "Retrato: topo do Início", robots: { index: false, follow: false } };

// Retrato da região de cima do Início de verdade (partes 1a e 1b), só para conferir na tela nesta worktree,
// onde o Início não abre (falta o banco). O JSX da faixa e da linha do título é cópia de
// src/app/(publico)/page.tsx: se lá mudar, aqui precisa mudar junto.
// Sem cabeçalho e sem sugestões de busca (as duas coisas pedem banco).
const ICONES: Record<string, string> = {
  veiculos: "car",
  imoveis: "house",
  agro: "tractor",
  "celulares-e-telefonia": "smartphone",
  eletrodomesticos: "refrigerator",
  moveis: "sofa",
  construcao: "hammer",
  servicos: "hand-helping",
};

export default function RetratoTopoInicio() {
  const dados = dadosDemo("cheio");
  const categorias = dados.categorias.map((c) => ({ id: c.slug, slug: c.slug, nome: c.nome, icone: ICONES[c.slug] ?? "", filhas: [] }));
  const total = dados.anuncios.length;
  return (
    <div data-comprador data-inicio className={estilos.fundo}>
      <div className="border-b border-borda bg-cartao">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-4 md:py-6">
          <div className="flex flex-col gap-1">
            <h1 className="text-vitrine font-bold text-balance text-beringela">O que você procura?</h1>
            <p className="text-base text-texto-suave">
              Encontre o que precisa por perto ou peça e receba ofertas das lojas da sua região.
            </p>
          </div>
          <div className={`min-w-0 ${estilos.busca}`}>
            <CampoBusca id="busca-inicio" placeholder="Ex.: geladeira, sofá, trator" />
          </div>
          <FaixaCategorias arvore={categorias} soComAnuncios />
        </div>
      </div>

      {/* Assistente de primeiros passos, como no Início: o "Continuar" (só aparece com progresso salvo) é secundário. */}
      <div className="mx-auto w-full max-w-7xl px-4 [&:not(:empty)]:pt-2">
        <EntradaAssistente dono={null} destacarContinuar={false} />
      </div>

      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 id="titulo-inicio" className="text-titulo font-semibold text-balance text-beringela [overflow-wrap:anywhere]">
              Anúncios em {dados.lugar}
            </h2>
            {total > 0 && <p className="text-legenda text-texto-suave">{total.toLocaleString("pt-BR")} {total === 1 ? "anúncio" : "anúncios"}</p>}
          </div>
          <CriarAnuncioInicio />
        </div>
        <p className="text-legenda text-texto-suave">
          Exemplo: retrato do topo do Início. O cabeçalho, os filtros, os anúncios e as lojas não aparecem aqui.
        </p>
      </div>
    </div>
  );
}
