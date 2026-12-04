import type { AnuncioDemo, CategoriaDemo, DadosDemo } from "@/components/demo/design/dados";

// Funções puras da variante "frontend-design": busca local (sem acento, sem maiúscula) e ordem
// dos anúncios. Nada aqui chama servidor nem guarda dado; tudo sai de `dados`.

export function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

export function nomeDaCategoria(dados: DadosDemo, slug: string): string {
  return dados.categorias.find((c) => c.slug === slug)?.nome ?? "";
}

/** Anúncios que batem com o texto: cada palavra (com 2 letras ou mais) precisa aparecer em título, categoria, cidade ou loja. */
export function acharAnuncios(dados: DadosDemo, busca: string): AnuncioDemo[] {
  const palavras = semAcento(busca).split(/\s+/).filter((p) => p.length >= 2);
  if (palavras.length === 0) return [];
  return dados.anuncios.filter((a) => {
    const texto = semAcento([a.titulo, nomeDaCategoria(dados, a.categoria), a.cidade, a.vitrine_nome].join(" "));
    return palavras.every((p) => texto.includes(p));
  });
}

/** Anúncios mais novos primeiro. */
export function maisRecentes(anuncios: AnuncioDemo[], quantos: number): AnuncioDemo[] {
  return [...anuncios].sort((a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em)).slice(0, quantos);
}

/** Atalhos de categoria: no cenário cheio, as com mais anúncios; no vazio, uma escolha fixa e curta. */
export const ATALHOS_VAZIO = ["veiculos", "imoveis", "agro", "celulares-e-telefonia", "moveis"];

export function atalhosDeCategoria(dados: DadosDemo): CategoriaDemo[] {
  if (dados.anuncios.length > 0) return dados.categorias.filter((c) => c.anuncios > 0).slice(0, 6);
  return ATALHOS_VAZIO.map((slug) => dados.categorias.find((c) => c.slug === slug)).filter((c): c is CategoriaDemo => !!c);
}

/** Ícone (nome do ícone de categoria em `icone-categoria.tsx`) de cada categoria. */
export const ICONE_DA_CATEGORIA: Record<string, string> = {
  veiculos: "car",
  imoveis: "house",
  agro: "wheat",
  "celulares-e-telefonia": "smartphone",
  eletrodomesticos: "refrigerator",
  moveis: "sofa",
  construcao: "brick-wall",
  servicos: "wrench",
  "tv-audio-e-foto": "tv",
  informatica: "laptop",
  "moda-e-beleza": "shirt",
  esporte: "bike",
  "animais-de-estimacao": "paw-print",
  infantil: "baby",
};
