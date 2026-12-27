// Regra única de contato para o que sai para a IA: busca que entende, pedidos do Radar e sugestão de categoria.
// Telefone (com ou sem DDD, com ou sem espaços entre os grupos), CPF, CNPJ e sequências de 8 a 11 dígitos saem.
// Preços soltos ficam: "800 1000 1200" são três números de preço, não um telefone. Um DDD só conta se for DDD
// de verdade do Brasil (lista de DDDs válidos), então "10 1000 1200" também fica.

export const MARCA_CONTATO = "[numero]";
const MARCA_LINK = "[removido]";

export const RE_CONTATO = /(?<![\p{L}\d])(?:\(\d{2}\)\s?|\d{2}\s)?\d{4,5}-\d{4}(?!\d)|(?<![\p{L}\d])\(\d{2}\)\s?\d{4,5}[\s-]?\d{4}(?!\d)|(?<![\p{L}\d])(?:\+?55\s?)?(?:1[1-9]|2[12478]|3[1-578]|4[1-9]|5[1-5]|6[1-9]|7[13-579]|8[1-9]|9[1-9])\s?(?:9\s?\d{4}|\d{4,5})\s\d{4}(?!\d)|(?<!\d)\d{3}\.\d{3}\.\d{3}-\d{2}(?!\d)|(?<!\d)\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}(?!\d)|(?<!\d)\d{8,11}(?!\d)/giu;

/** Troca telefone, CPF e CNPJ pela marca [numero]. Não mexe em preços soltos. */
export function mascararContato(texto: string): string {
  return texto.replace(RE_CONTATO, ` ${MARCA_CONTATO} `);
}

/**
 * Texto de pedido que vai para a IA: link e e-mail viram [removido]; contato vira [numero] (regra da busca);
 * espaços juntos, até 300 letras.
 */
export function mascararPedidoIA(texto: string): string {
  return mascararContato(mascararLinkEEmail(texto)).replace(/\s+/g, " ").trim().slice(0, 300);
}

/** Link e e-mail viram [removido] (com http, com www, sem http como loja.com.br/x). Não mexe em espaços nem tamanho. */
export function mascararLinkEEmail(texto: string): string {
  return texto
    .replace(/https?:\/\/\S+/gi, MARCA_LINK)
    .replace(/www\.\S+/gi, MARCA_LINK)
    .replace(/[^\s@]+@[^\s@]+/g, MARCA_LINK)
    .replace(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/\S*)?/gi, MARCA_LINK);
}

/** true se, depois da máscara, não sobrou nenhuma letra nem número fora das marcas (ex.: só "[numero]"). */
export function soMarcas(texto: string): boolean {
  return !/[\p{L}\d]/u.test(texto.replaceAll(MARCA_CONTATO, "").replaceAll(MARCA_LINK, ""));
}
