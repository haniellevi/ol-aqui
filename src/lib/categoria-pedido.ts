import { semAcento } from "@/lib/categorias-arvore";

type Opcao = { id: string; nome: string };

export function categoriasPedido(grupos: (Opcao & { filhas: Opcao[] })[], texto: string, busca: string) {
  const termo = semAcento(texto);
  const filtro = semAcento(busca);
  const candidatas: Opcao[] = [];
  const opcoes = grupos.flatMap((grupo) => [grupo, ...grupo.filhas]).filter((opcao) => {
    const nome = semAcento(opcao.nome);
    if (termo.length >= 3 && nome.split(" › ").at(-1)?.split(/ e |, /).some((parte) =>
      parte === termo || parte === termo + "s" || termo === parte + "s")) candidatas.push(opcao);
    return nome.includes(filtro);
  });
  return { opcoes, sugestao: candidatas.length === 1 ? candidatas[0] : null };
}
