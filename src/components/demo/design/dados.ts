import type { CardAnuncioProps } from "@/components/anuncio/card-anuncio";

// Dados de EXEMPLO da bancada de design (/demo/design). Nada aqui é real: os anúncios, as lojas e
// os pedidos foram inventados para todas as variantes receberem exatamente a mesma matéria-prima.
// Nomes de loja levam "Exemplo" de propósito, para ninguém confundir com comércio de verdade.

export type Cenario = "cheio" | "vazio";

export type AnuncioDemo = CardAnuncioProps["anuncio"] & { categoria: string };

export type LojaDemo = {
  slug: string;
  nome: string;
  ramo: string;
  cidade: string;
  uf: string;
  verificada: boolean;
  patrocinada: boolean;
  anuncios: number;
};

export type PedidoDemo = {
  id: string;
  titulo: string;
  valor: string; // como a pessoa fala: "até R$ 2 mil"
  cidade: string;
  uf: string;
  haHoras: number;
  propostas: number;
};

export type CategoriaDemo = { slug: string; nome: string; anuncios: number };

export type DadosDemo = {
  cenario: Cenario;
  lugar: string;
  cidade: string;
  uf: string;
  categorias: CategoriaDemo[];
  anuncios: AnuncioDemo[];
  lojas: LojaDemo[];
  pedidos: PedidoDemo[];
};

// Foto de exemplo: um quadro liso com o nome do item, desenhado aqui mesmo (sem baixar nada e sem
// banco de imagens). Os tons são os fundos claros do tema.
const TONS = ["#f0eaf5", "#ffe4d1", "#ecf8f1", "#fffbeb", "#e6e0e9"];

function fotoExemplo(rotulo: string, indice: number): string {
  const tom = TONS[indice % TONS.length];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">` +
    `<rect width="400" height="400" fill="${tom}"/>` +
    `<text x="200" y="196" text-anchor="middle" font-family="system-ui,sans-serif" font-size="34" font-weight="600" fill="#4b1248">${rotulo}</text>` +
    `<text x="200" y="236" text-anchor="middle" font-family="system-ui,sans-serif" font-size="20" fill="#5e5266">Exemplo</text>` +
    `</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

type Semente = {
  titulo: string;
  rotulo: string; // palavra curta que aparece na foto de exemplo
  preco: number | null; // em reais; null = "a combinar"
  antes?: number;
  cidade: string;
  uf: string;
  categoria: string;
  haHoras: number;
  loja?: string; // nome da loja; sem loja = pessoa física
  selo?: boolean;
  destaque?: boolean;
  semFoto?: boolean;
};

const ANUNCIOS: Semente[] = [
  { titulo: "Honda CG 160 Fan 2022, única dona", rotulo: "Moto", preco: 14500, cidade: "Corrente", uf: "PI", categoria: "veiculos", haHoras: 2, destaque: true, loja: "Moto Peças Exemplo", selo: true },
  { titulo: "Geladeira Consul frost free 340 litros", rotulo: "Geladeira", preco: 1200, antes: 1500, cidade: "Corrente", uf: "PI", categoria: "eletrodomesticos", haHoras: 3 },
  { titulo: "Novilhas nelore, lote com 12 cabeças", rotulo: "Gado", preco: null, cidade: "Formosa do Rio Preto", uf: "BA", categoria: "agro", haHoras: 5, loja: "Agro Exemplo", selo: true },
  { titulo: "Sofá de 3 lugares, cinza, pouco uso", rotulo: "Sofá", preco: 650, cidade: "Corrente", uf: "PI", categoria: "moveis", haHoras: 6 },
  { titulo: "iPhone 12 de 64 GB, bateria em 86%", rotulo: "Celular", preco: 1900, cidade: "Corrente", uf: "PI", categoria: "celulares-e-telefonia", haHoras: 8, loja: "Celulares Exemplo", destaque: true },
  { titulo: "Casa de 3 quartos no Centro", rotulo: "Casa", preco: 280000, cidade: "Corrente", uf: "PI", categoria: "imoveis", haHoras: 10 },
  { titulo: "Trator Massey Ferguson 275, ano 2010", rotulo: "Trator", preco: 85000, cidade: "Formosa do Rio Preto", uf: "BA", categoria: "agro", haHoras: 14, loja: "Agro Exemplo", selo: true },
  { titulo: "Bicicleta aro 29 com 21 marchas", rotulo: "Bicicleta", preco: 780, cidade: "Gilbués", uf: "PI", categoria: "esporte", haHoras: 20 },
  { titulo: "Fiat Strada Working 2019 cabine simples", rotulo: "Carro", preco: 62000, cidade: "Corrente", uf: "PI", categoria: "veiculos", haHoras: 26 },
  { titulo: "Guarda-roupa de casal com 6 portas", rotulo: "Guarda-roupa", preco: 890, antes: 1100, cidade: "Corrente", uf: "PI", categoria: "moveis", haHoras: 28, loja: "Móveis Exemplo" },
  { titulo: "Smart TV LG de 43 polegadas", rotulo: "TV", preco: 1450, cidade: "Parnaguá", uf: "PI", categoria: "tv-audio-e-foto", haHoras: 30 },
  { titulo: "Cimento, saco de 50 kg", rotulo: "Cimento", preco: 38, cidade: "Corrente", uf: "PI", categoria: "construcao", haHoras: 34, loja: "Casa e Construção Exemplo", selo: true },
  { titulo: "Filhotes de pastor alemão vacinados", rotulo: "Filhotes", preco: 700, cidade: "Corrente", uf: "PI", categoria: "animais-de-estimacao", haHoras: 40 },
  { titulo: "Notebook Lenovo i5 com 8 GB e SSD", rotulo: "Notebook", preco: 2100, cidade: "Cristalândia do Piauí", uf: "PI", categoria: "informatica", haHoras: 46, semFoto: true },
  { titulo: "Fogão de 4 bocas com forno", rotulo: "Fogão", preco: 420, cidade: "Corrente", uf: "PI", categoria: "eletrodomesticos", haHoras: 52 },
  { titulo: "Terreno de 10 por 25 no Nova Corrente", rotulo: "Terreno", preco: 45000, cidade: "Corrente", uf: "PI", categoria: "imoveis", haHoras: 60 },
  { titulo: "Vestidos de festa, vários tamanhos", rotulo: "Vestidos", preco: 120, cidade: "Corrente", uf: "PI", categoria: "moda-e-beleza", haHoras: 72, loja: "Moda Exemplo" },
  { titulo: "Roçadeira a gasolina Stihl", rotulo: "Roçadeira", preco: 950, cidade: "Formosa do Rio Preto", uf: "BA", categoria: "agro", haHoras: 80 },
  { titulo: "Conserto de ar-condicionado e geladeira", rotulo: "Serviço", preco: null, cidade: "Corrente", uf: "PI", categoria: "servicos", haHoras: 96 },
  { titulo: "Carrinho de bebê com capota", rotulo: "Carrinho", preco: 260, cidade: "Corrente", uf: "PI", categoria: "infantil", haHoras: 120 },
];

const LOJAS: LojaDemo[] = [
  { slug: "agro-exemplo", nome: "Agro Exemplo", ramo: "Agro e veterinária", cidade: "Formosa do Rio Preto", uf: "BA", verificada: true, patrocinada: true, anuncios: 14 },
  { slug: "moto-pecas-exemplo", nome: "Moto Peças Exemplo", ramo: "Motos e peças", cidade: "Corrente", uf: "PI", verificada: true, patrocinada: false, anuncios: 9 },
  { slug: "casa-e-construcao-exemplo", nome: "Casa e Construção Exemplo", ramo: "Material de construção", cidade: "Corrente", uf: "PI", verificada: true, patrocinada: false, anuncios: 22 },
  { slug: "celulares-exemplo", nome: "Celulares Exemplo", ramo: "Celulares e assistência", cidade: "Corrente", uf: "PI", verificada: false, patrocinada: false, anuncios: 7 },
  { slug: "moveis-exemplo", nome: "Móveis Exemplo", ramo: "Móveis e colchões", cidade: "Corrente", uf: "PI", verificada: false, patrocinada: false, anuncios: 11 },
  { slug: "moda-exemplo", nome: "Moda Exemplo", ramo: "Roupas e calçados", cidade: "Corrente", uf: "PI", verificada: false, patrocinada: false, anuncios: 5 },
];

const PEDIDOS: PedidoDemo[] = [
  { id: "pedido-1", titulo: "Procuro máquina de lavar de 11 kg", valor: "até R$ 1.500", cidade: "Corrente", uf: "PI", haHoras: 1, propostas: 2 },
  { id: "pedido-2", titulo: "Preciso de pneu aro 14 para Gol", valor: "até R$ 400 cada", cidade: "Corrente", uf: "PI", haHoras: 5, propostas: 3 },
  { id: "pedido-3", titulo: "Quero ração para gado, 30 sacos", valor: "a combinar", cidade: "Formosa do Rio Preto", uf: "BA", haHoras: 20, propostas: 0 },
];

const NOMES_CATEGORIA: Record<string, string> = {
  veiculos: "Veículos",
  imoveis: "Imóveis",
  agro: "Agro",
  "celulares-e-telefonia": "Celulares",
  eletrodomesticos: "Eletrodomésticos",
  moveis: "Móveis",
  construcao: "Construção",
  servicos: "Serviços",
  "tv-audio-e-foto": "TV e som",
  informatica: "Informática",
  "moda-e-beleza": "Moda",
  esporte: "Esporte",
  "animais-de-estimacao": "Animais",
  infantil: "Infantil",
};

function montarAnuncios(agora: number): AnuncioDemo[] {
  return ANUNCIOS.map((s, i) => ({
    id: `exemplo-${i + 1}`,
    slug: null,
    titulo: s.titulo,
    preco_centavos: s.preco == null ? null : s.preco * 100,
    preco_antes_centavos: s.antes ? s.antes * 100 : null,
    cidade: s.cidade,
    uf: s.uf,
    capa: s.semFoto ? null : fotoExemplo(s.rotulo, i),
    criado_em: new Date(agora - s.haHoras * 3_600_000).toISOString(),
    destaque: !!s.destaque,
    vitrine_nome: s.loja ?? "",
    vitrine_selo: !!s.selo,
    vitrine_tipo: s.loja ? "loja" : "pf",
    vendedor_pago: !!s.loja,
    vendedor_pf_verificado: false,
    aceita_troca: false,
    categoria: s.categoria,
  }));
}

function contarCategorias(anuncios: AnuncioDemo[]): CategoriaDemo[] {
  const total = new Map<string, number>();
  for (const a of anuncios) total.set(a.categoria, (total.get(a.categoria) ?? 0) + 1);
  return Object.entries(NOMES_CATEGORIA)
    .map(([slug, nome]) => ({ slug, nome, anuncios: total.get(slug) ?? 0 }))
    .sort((a, b) => b.anuncios - a.anuncios);
}

/**
 * A matéria-prima de toda variante.
 * "cheio" = 20 anúncios, 6 lojas e 3 pedidos. "vazio" = como o site está hoje: nenhum anúncio,
 * uma loja e nenhum pedido. A variante precisa fazer sentido nos dois.
 */
export function dadosDemo(cenario: Cenario, agora: number = Date.now()): DadosDemo {
  const cheio = cenario === "cheio";
  const anuncios = cheio ? montarAnuncios(agora) : [];
  return {
    cenario,
    lugar: "Corrente e região",
    cidade: "Corrente",
    uf: "PI",
    categorias: contarCategorias(anuncios),
    anuncios,
    lojas: cheio ? LOJAS : LOJAS.slice(1, 2),
    pedidos: cheio ? PEDIDOS : [],
  };
}

export function ehCenario(valor: string | undefined): valor is Cenario {
  return valor === "cheio" || valor === "vazio";
}
