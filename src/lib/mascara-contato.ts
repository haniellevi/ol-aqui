// Regra única de contato para o que sai para a IA: busca que entende, pedidos do Radar e sugestão de categoria.
// Telefone (com ou sem DDD), CPF, CNPJ e sequências de 8 a 11 dígitos saem. Preços soltos ficam:
// "800 1000 1200" são três números de preço, não um telefone.

export const MARCA_CONTATO = "[numero]";
const MARCA_LINK = "[removido]";

export const RE_CONTATO = /(?<![\p{L}\d])(?:\(\d{2}\)\s?|\d{2}\s)?\d{4,5}-\d{4}(?!\d)|(?<![\p{L}\d])\(\d{2}\)\s?\d{4,5}[\s-]?\d{4}(?!\d)|(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)|(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?!\d)|(?<!\d)\d{8,11}(?!\d)/giu;

/** Troca telefone, CPF e CNPJ pela marca [numero]. Não mexe em preços soltos. */
export function mascararContato(texto: string): string {
  return texto.replace(RE_CONTATO, ` ${MARCA_CONTATO} `);
}

/**
 * Texto de pedido que vai para a IA: link e e-mail viram [removido]; contato vira [numero] (regra da busca);
 * espaços juntos, até 300 letras.
 */
export function mascararPedidoIA(texto: string): string {
  const semLinks = texto
    .replace(/https?:\/\/\S+/gi, MARCA_LINK)
    .replace(/www\.\S+/gi, MARCA_LINK)
    .replace(/[^\s@]+@[^\s@]+/g, MARCA_LINK)
    .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/gi, MARCA_LINK); // link sem http nem www (loja.com.br/x)
  return mascararContato(semLinks).replace(/\s+/g, " ").trim().slice(0, 300);
}

/** true se, depois da máscara, não sobrou nenhuma letra nem número fora das marcas (ex.: só "[numero]"). */
export function soMarcas(texto: string): boolean {
  return !/[\p{L}\d]/u.test(texto.replaceAll(MARCA_CONTATO, "").replaceAll(MARCA_LINK, ""));
}
