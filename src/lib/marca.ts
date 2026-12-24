// Troque a versão junto com a arte para renovar as cópias guardadas pelo navegador.
const versao = "feira-01";
const versaoApp = "feira-01-v2";
const versaoFrase = "feira-01-anuncio";
export const marca = {
  horizontal: `/logo/mercado-da-regiao-marca.svg?v=${versao}`,
  comFrase: `/logo/mercado-da-regiao-logo.svg?v=${versaoFrase}`,
  simbolo: `/logo/mercado-da-regiao-simbolo.svg?v=${versao}`,
  favicon: `/favicon-${versao}.svg`,
  ico: `/favicon.ico?v=${versao}`,
  apple: `/apple-touch-icon.png?v=${versaoApp}`,
  pequena: `/icone-192.png?v=${versaoApp}`,
  grande: `/icone-512.png?v=${versaoApp}`,
  adaptavel: `/icone-maskable-512.png?v=${versaoApp}`,
};
