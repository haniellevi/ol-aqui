import { caminhoInterno } from "@/lib/caminho-seguro";
import type { Cidade, Regiao } from "@/lib/tipos";

export type OpcaoCidade = Pick<Cidade, "id" | "nome" | "uf" | "microrregiao_id">;
export type CidadeComRegiao = Cidade & { microrregioes: { nome: string } };
export type Locais = ReturnType<typeof opcoesCidade>;

/** Destaque único, sem inferir a UF de uma sede ambígua ou alterar a lista em cache. */
export function opcoesCidade(cidades: CidadeComRegiao[], regiao: Regiao | null) {
  const local = regiao?.cidade ?? regiao?.cidadeSede;
  const candidatas = cidades.filter((c) => c.microrregiao_id === regiao?.id &&
    (regiao?.cidadeId ? c.id === regiao.cidadeId : c.nome === local));
  const atual = !regiao?.todaRegiao && candidatas.length === 1 ? candidatas[0] : null;
  const ordenadas = atual ? [atual, ...cidades.filter((c) => c.id !== atual.id)] : cidades;
  const regioes = new Map<string, string>();
  for (const c of cidades) {
    if (c.microrregioes?.nome) regioes.set(c.microrregiao_id, c.microrregioes.nome);
  }
  return {
    regiaoId: regiao?.id,
    todaRegiao: !!regiao?.todaRegiao,
    regioes: Array.from(regioes, ([id, nome]) => ({ id, nome }))
      .sort((a, b) => Number(b.id === regiao?.id) - Number(a.id === regiao?.id) || a.nome.localeCompare(b.nome, "pt-BR")),
    atualId: atual?.id,
    opcoes: ordenadas.map(({ id, nome, uf, microrregiao_id }) => ({ id, nome, uf, microrregiao_id })),
  };
}

/** Quem volta sem escolher mantém até a página. Ao trocar, o recorte local começa de novo. */
export function retornoCidade(valor?: string, modo: "voltar" | "trocar" = "trocar") {
  const caminho = caminhoInterno(valor);
  if (!caminho || caminho.length > 2048) return "/";
  const partes = caminho.match(/^(\/(?:busca|lojas|categorias|c\/[a-z0-9-]+(?:\/[a-z0-9-]+)?)?)(?:\?([^#]*))?(?:#.*)?$/);
  if (!partes) return "/";
  const [, rota, busca] = partes;
  const lojas = rota === "/lojas";
  const permitidos = rota === "/" ? ["ate", "ordem"] : lojas ? ["q", "nicho"] : ["q", "categoria", "preco_min", "preco_max", "ordem", "visualizacao", "ia", "sem_ia"];
  if (modo === "voltar") permitidos.push(...(lojas ? ["lojas", "produtos"] : ["cidade", "pagina"]));
  const filtros = new URLSearchParams();
  for (const [chave, valor] of new URLSearchParams(busca)) {
    if (permitidos.includes(chave) || (!lojas && rota !== "/" && /^c_[a-z0-9_]+$/.test(chave))) filtros.append(chave, valor);
  }
  return filtros.size ? `${rota}?${filtros}` : rota;
}

export function linkCidades(voltar: string, erro?: string) {
  const parametros = new URLSearchParams();
  if (erro) parametros.set("erro", erro);
  if (voltar !== "/") parametros.set("voltar", voltar);
  return parametros.size ? `/cidades?${parametros}` : "/cidades";
}
