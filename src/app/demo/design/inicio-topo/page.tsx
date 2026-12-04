import type { Metadata } from "next";
import estilos from "@/app/(publico)/inicio.module.css";
import { CampoBusca } from "@/components/busca/campo-busca";
import { MenuCategoriasInicio } from "@/components/categorias/menu-categorias-inicio";
import { dadosDemo } from "@/components/demo/design/dados";
import { CriarAnuncioInicio } from "@/components/paginas/acoes-inicio";

export const metadata: Metadata = { title: "Retrato: topo do Início", robots: { index: false, follow: false } };

// Retrato da região de cima do Início de verdade (parte 1a), só para conferir na tela nesta worktree,
// onde o Início não abre (falta o banco). O JSX da faixa é cópia de src/app/(publico)/page.tsx:
// se a faixa de lá mudar, esta precisa mudar junto. Sem cabeçalho e sem sugestões (as duas coisas pedem banco).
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
  const categorias = dadosDemo("cheio").categorias.map((c) => ({ id: c.slug, slug: c.slug, nome: c.nome, icone: ICONES[c.slug] ?? "" }));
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
          <div className="flex flex-col gap-2">
            <div className={`min-w-0 ${estilos.busca}`}>
              <CampoBusca id="busca-inicio" placeholder="Ex.: geladeira, sofá, trator" />
            </div>
            <div className="flex items-center justify-between gap-2">
              <MenuCategoriasInicio categorias={categorias} />
              <CriarAnuncioInicio />
            </div>
          </div>
        </div>
      </div>
      <p className="mx-auto w-full max-w-7xl px-4 py-3 text-legenda text-texto-suave">
        Exemplo: retrato do topo do Início. O cabeçalho, os anúncios e as lojas não aparecem aqui.
      </p>
    </div>
  );
}
