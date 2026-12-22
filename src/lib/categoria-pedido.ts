import { semAcento, SEPARADOR_CAMINHO } from "@/lib/categorias-arvore";
import { PALAVRAS_CATEGORIA } from "@/lib/categorias-palavras";

export type OpcaoPedido = { id: string; nome: string; slug?: string; agrupa?: boolean };
export type GrupoPedido = OpcaoPedido & { filhas: OpcaoPedido[] };

// Complementa os exemplos da JEV para pedidos comuns. Só entram opções ativas vindas do painel.
const EXEMPLOS: Record<string, string[]> = {
  celulares: ["smartphone", "iphone", "galaxy", "redmi", "motorola"],
  "conserto-de-celular-e-informatica": ["conserto", "manutencao de celular", "reparo de celular"],
  "carregadores-e-cabos": ["fonte usb", "usb c"],
  ferramentas: ["trena"],
  "tintas-e-pintura": ["trincha", "rolo de pintura"],
};

const ignorar = new Set(["da", "das", "de", "do", "dos", "com", "sem", "em", "na", "no", "um", "uma", "para", "pra", "pro", "ou", "ate", "por", "compro", "comprar", "preciso", "procuro", "quero", "busco"]);

function palavras(texto: string) {
  return semAcento(texto).split(/[^a-z0-9]+/)
    .filter((p) => p.length > 1 && /[a-z]/.test(p) && !ignorar.has(p))
    .map((p) => p.replace(/oes$/, "ao").replace(/([rz])es$/, "$1").replace(/([^is])s$/, "$1"));
}

// Uma letra a mais, a menos, trocada ou invertida. Nunca basta para marcar automaticamente.
function erroDeDigitacao(a: string, b: string) {
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length < b.length) return a.slice(i) === b.slice(i + 1);
  if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
  return a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}

export function categoriasPedido(grupos: GrupoPedido[], texto: string, busca: string) {
  const filtro = busca.trim() !== "";
  const termos = palavras(filtro ? busca : texto);
  const todas = grupos.flatMap((grupo) => [grupo, ...grupo.filhas]);
  if (!termos.length) return { opcoes: filtro ? [] : todas, indicadas: [], sugestao: null };
  const raizes = new Set<OpcaoPedido>(grupos.filter((g) => g.filhas.length));
  const frase = " " + termos.join(" ") + " ";
  const resultados = todas.map((opcao) => {
    const nome = opcao.nome.split(SEPARADOR_CAMINHO).at(-1)!;
    const slug = opcao.slug ?? "";
    const exemplos = [PALAVRAS_CATEGORIA[slug], EXEMPLOS[slug]].filter(Array.isArray).flat();
    const nomes = [...nome.split(/ e |, /), ...exemplos].map(palavras);
    const proprias = nomes.flat();
    const caminho = filtro ? palavras(opcao.nome) : [];
    const pontos = termos.map<number>((t) => {
      if (proprias.includes(t)) return 4;
      if (proprias.some((p) => p.startsWith(t))) return 2;
      if (caminho.some((p) => p.startsWith(t)) || proprias.some((p) => erroDeDigitacao(t, p))) return 1;
      return 0;
    });
    // Um filtro manual restringe. Já no título os detalhes (marca, cor, preço) podem sobrar.
    const soma = filtro && pontos.includes(0) ? 0 : pontos.reduce((a, b) => a + b, 0);
    const exata = nomes.reduce<string[]>((maior, n) =>
      n.length > maior.length && frase.includes(" " + n.join(" ") + " ") ? n : maior, []);
    const inicio = pontos.indexOf(Math.max(...pontos));
    const grupo = opcao.agrupa || raizes.has(opcao);
    return { opcao, exata, soma, inicio, grupo };
  }).filter((r) => r.soma > 0)
    .sort((a, b) => b.exata.length - a.exata.length || b.soma - a.soma || a.inicio - b.inicio || Number(a.grupo) - Number(b.grupo));

  // Só pré-seleciona uma correspondência inequívoca. Uma expressão completa
  // ("máquina de lavar") vale mais que uma de suas palavras ("máquina").
  const [primeira, ...outras] = resultados.filter((r) => r.exata.length && !r.grupo);
  const sugestao = primeira && outras.every(({ exata }) =>
    exata.length < primeira.exata.length && exata.every((p) => primeira.exata.includes(p))) ? primeira.opcao : null;
  const indicadas = resultados.slice(0, 3).map((r) => r.opcao);
  return { opcoes: filtro ? resultados.map((r) => r.opcao) : todas, indicadas, sugestao };
}
