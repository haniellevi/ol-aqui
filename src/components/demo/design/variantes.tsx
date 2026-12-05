import type { ReactNode } from "react";
import type { DadosDemo } from "@/components/demo/design/dados";
import { VarianteBase } from "@/components/demo/design/variantes/base";
import { VarianteCombinada } from "@/components/demo/design/variantes/combinada";
import { VarianteFrontendDesign } from "@/components/demo/design/variantes/frontend-design";
import { VarianteImpeccable } from "@/components/demo/design/variantes/impeccable";
import { VarianteProMax } from "@/components/demo/design/variantes/pro-max";
import { VarianteTastemaker } from "@/components/demo/design/variantes/tastemaker";

// Lista das variantes que a bancada (/demo/design) mostra. Para entrar com uma variante nova:
// 1) crie o arquivo em ./variantes/<nome>.tsx recebendo { dados }; 2) acrescente uma linha aqui.

type Comum = {
  slug: string;
  nome: string;
  /** Skill que desenhou (ou de onde veio). */
  origem: string;
  /** Uma frase para quem olha a bancada. */
  nota: string;
};

/** Desenhada aqui, com os dados de exemplo: funciona nos cenários cheio e vazio. */
export type VarianteLocal = Comum & { tipo: "local"; render: (dados: DadosDemo) => ReactNode };
/** Um endereço de fora (o site no ar): mostra o que existe lá, sem cenário. */
export type VarianteExterna = Comum & { tipo: "externa"; url: string };
export type Variante = VarianteLocal | VarianteExterna;

export const VARIANTES: Variante[] = [
  {
    tipo: "externa",
    slug: "atual",
    nome: "Atual",
    origem: "Site no ar",
    nota: "O Início de verdade, como está publicado hoje. Serve de comparação.",
    url: "https://mercadodaregiao.com.br/",
  },
  {
    tipo: "local",
    slug: "base",
    nome: "Base",
    origem: "Sem skill",
    nota: "A matéria-prima sem desenho: os mesmos dados que toda variante recebe.",
    render: (dados) => <VarianteBase dados={dados} />,
  },
  {
    tipo: "local",
    slug: "impeccable",
    nome: "1 · Impeccable",
    origem: "Skill Impeccable",
    nota: "Uma pergunta só, desenhada com a Impeccable (planejar, enxugar, adaptar, acabar).",
    render: (dados) => <VarianteImpeccable dados={dados} />,
  },
  {
    tipo: "local",
    slug: "frontend-design",
    nome: "2 · frontend-design",
    origem: "Skill oficial da Anthropic",
    nota: "Uma pergunta só, com a skill frontend-design em pedido direto. É a linha de base.",
    render: (dados) => <VarianteFrontendDesign dados={dados} />,
  },
  {
    tipo: "local",
    slug: "tastemaker",
    nome: "3 · Tastemaker",
    origem: "Skill Tastemaker",
    nota: "Uma pergunta só, com a Tastemaker apoiada na própria marca (sem referências de fora).",
    render: (dados) => <VarianteTastemaker dados={dados} />,
  },
  {
    tipo: "local",
    slug: "pro-max",
    nome: "4 · UI/UX Pro Max",
    origem: "Skill UI/UX Pro Max",
    nota: "Uma pergunta só, com as recomendações da UI/UX Pro Max para marketplace.",
    render: (dados) => <VarianteProMax dados={dados} />,
  },
  {
    tipo: "local",
    slug: "combinada",
    nome: "5 · Combinada",
    origem: "O melhor das quatro",
    nota: "Base da Impeccable, com o campo e os atalhos da frontend-design, os detalhes da Tastemaker e os textos da Pro Max.",
    render: (dados) => <VarianteCombinada dados={dados} />,
  },
];

export function acharVariante(slug: string | undefined): Variante | undefined {
  return VARIANTES.find((v) => v.slug === slug);
}

export const TELAS = [
  { chave: "celular", nome: "Celular", largura: 360, altura: 740 },
  { chave: "tablet", nome: "Tablet", largura: 768, altura: 1024 },
  { chave: "computador", nome: "Computador", largura: 1280, altura: 800 },
] as const;
