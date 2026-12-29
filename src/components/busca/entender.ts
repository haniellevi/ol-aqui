import "server-only";
import { headers } from "next/headers";
import { buscarAnuncios } from "@/lib/dados/anuncios";
import { regiaoAtual } from "@/lib/dados/regiao";
import { categoriaPorSlug, listarCategorias } from "@/lib/dados/categorias";
import { enxugarArvore, semAcento } from "@/lib/categorias-arvore";
import { centavosDoTexto } from "@/lib/formato";
import { arvoreParaIA, limparTextoBusca } from "@/lib/sugestao-categoria-ia";
import { dentroDoLimiteBusca, entenderBusca, frasesDaCategoria, textoRestante } from "@/lib/busca-entendida";
import { comParametros, type ParametrosUrl } from "@/components/busca/parametros";

// Liga a "busca que entende" na tela de busca. Não bloqueia a busca comum: a tela mostra os resultados
// de texto na hora, e um pedido separado (api/busca/entender) devolve o endereço com categoria, estado e
// preço máximo, que a tela oferece como filtros. Devolve null quando a IA não acha nada ou está fora.
// O endereço novo leva ia=<texto original> (a tela mostra o que a pessoa escreveu), limpo=<palavras que
// sobraram sem preço e estado> (Limpar usa esse texto) e, se uma palavra não achou anúncio, nao_achei=<palavra>.

const PERMITIDOS = new Set(["q", "cidade", "ordem", "visualizacao"]);

// Mesmo texto, mesma resposta: a IA não é chamada de novo por 10 minutos (e a memória tem teto).
const TEMPO_GUARDADO_MS = 10 * 60_000;
const MAX_GUARDADOS = 500;
const guardados = new Map<string, { ate: number; destino: string | null }>();

export function podeEntender(sp: ParametrosUrl): boolean {
  return Object.keys(sp).every((k) => PERMITIDOS.has(k) || (k === "pagina" && sp.pagina === "1"));
}

/** Quem pergunta: o mesmo critério do freio da busca que entende e das sugestões. */
export async function quemPergunta(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "anonimo").trim().slice(0, 64);
}

/** A busca usa a região escolhida (cookie): sem ela na chave, uma região receberia a resposta de outra. */
function chaveDoTexto(texto: string, sp: ParametrosUrl, regiao: string): string {
  const lugar = [regiao, sp.cidade, sp.ordem, sp.visualizacao].map((v) => (Array.isArray(v) ? v.join(",") : v ?? "")).join("|");
  return `${semAcento(texto).toLowerCase().replace(/\s+/g, " ")}|${lugar}`;
}

function guardar(chave: string, destino: string | null) {
  guardados.delete(chave);
  guardados.set(chave, { ate: Date.now() + TEMPO_GUARDADO_MS, destino });
  for (const quem of guardados.keys()) {
    if (guardados.size <= MAX_GUARDADOS) break;
    guardados.delete(quem);
  }
}

export async function enderecoEntendido(sp: ParametrosUrl, original: string): Promise<string | null> {
  const texto = limparTextoBusca(original);
  if (!texto || !process.env.TYPESAFE_API_KEY || !podeEntender(sp)) return null;
  const regiao = await regiaoAtual().catch(() => null);
  const chave = chaveDoTexto(texto, sp, `${regiao?.id ?? ""}/${regiao?.cidade ?? ""}`);
  const ja = guardados.get(chave);
  if (ja && ja.ate > Date.now()) return ja.destino;
  if (!dentroDoLimiteBusca(await quemPergunta())) return null;
  try {
    const destino = await descobrirEndereco(sp, texto);
    guardar(chave, destino);
    return destino;
  } catch {
    // falha da IA nunca tira a busca comum da tela: sem guardar, a próxima tentativa pode funcionar
    return null;
  }
}

async function descobrirEndereco(sp: ParametrosUrl, texto: string): Promise<string | null> {
  const arvore = enxugarArvore(await arvoreParaIA(async () => enxugarArvore(await listarCategorias())));
  const e = await entenderBusca(arvore, texto);
  // sem resposta da IA: erro, para não ficar guardado por 10 minutos
  if (!e) throw new Error("busca que entende sem resposta");
  const cat = e.categoriaSlug ? await categoriaPorSlug(e.categoriaSlug) : null;
  const folha = cat && !cat.filhas.length ? cat : null;
  const campo = e.estado && folha ? folha.categoria.campos.find((c) => c.chave === "estado" && c.tipo === "lista" && c.filtro) : undefined;
  const opcao = campo?.opcoes?.find((o) => semAcento(o) === e.estado);
  const estado = e.estado && opcao ? e.estado : null;
  const precoTexto = e.precoMaxReais != null ? String(e.precoMaxReais).replace(".", ",") : null;
  if (!folha && !estado && !precoTexto) return null;

  const palavras = folha ? frasesDaCategoria(folha.categoria.nome, folha.categoria.slug) : [];
  const numero = precoTexto ? e.numero : null;
  const restante = textoRestante(texto, { estado, numero }, palavras);
  // O que sobra para o campo (Limpar): sem preço e estado, mas com as palavras da categoria.
  const limpo = textoRestante(texto, { estado, numero }, []);
  const base = { cidade: sp.cidade, ordem: sp.ordem, visualizacao: sp.visualizacao };
  let q = restante;
  let naoAchei: string | null = null;
  // Com o texto que sobrou a busca pode ficar vazia (a busca por texto exige todas as palavras): confere antes.
  if (q) {
    const { total } = await buscarAnuncios({
      q, categoria: folha?.categoria.slug ?? null, cidade: typeof sp.cidade === "string" ? sp.cidade : null, precoMax: precoTexto ? centavosDoTexto(precoTexto) : null,
      filtros: estado && campo ? { estado: [opcao!] } : undefined, limite: 1,
    }, { resumida: true });
    if (total === 0) {
      naoAchei = q;
      q = "";
    }
  }
  return comParametros("/busca", base, {
    q: q || null,
    categoria: folha?.categoria.slug ?? null,
    preco_max: precoTexto,
    c_estado: estado ? opcao! : null,
    ia: texto,
    limpo: limpo || null,
    nao_achei: naoAchei,
  });
}
