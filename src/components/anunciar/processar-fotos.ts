import { abrirFilaFotos, confirmarFotoFila } from "@/app/(conta)/anunciar/actions";
import { criarUrlEnvioFoto } from "@/lib/dados/fotos";
import { enviarFoto, reduzirFoto } from "@/lib/fotos";
import { apagarLocal, filaExclusiva, guardarFotos, lerFoto, pendentes, type FotoLocal } from "./fila-local";

type Retorno = { fotos: string[]; url?: string } | { erro: string };

export function processarFoto(original: FotoLocal, persistida: boolean, previa?: (arquivo: Blob) => void): Promise<Retorno> {
  return filaExclusiva(original.anuncio, async (): Promise<Retorno> => {
    // Outra aba pode ter terminado ou cancelado enquanto esperávamos a trava.
    const foto = persistida ? await lerFoto(original.chave) : original;
    const { anuncio, usuario, vitrine, rascunho, chave } = original;
    if (!foto) {
      const fotos = await abrirFilaFotos(anuncio, usuario, vitrine, false, rascunho);
      return fotos ? { fotos } : { erro: "Confira o anúncio antes de continuar." };
    }
    if (foto.usuario !== usuario || foto.anuncio !== anuncio || foto.vitrine !== vitrine) {
      return { erro: "Confira a conta e o anúncio antes de continuar." };
    }
    if (!foto.formato) {
      const reduzida = await reduzirFoto(foto.arquivo).catch(() => null);
      if (!reduzida) return { erro: "Não foi possível preparar a foto. Tente outra em JPG, PNG ou WebP." };
      foto.arquivo = reduzida.blob;
      foto.formato = reduzida.formato;
      if (persistida) await guardarFotos([foto]);
    }
    previa?.(foto.arquivo);
    if (navigator.onLine === false) return { erro: "Sem internet. O envio continua quando a conexão voltar." };
    const antes = await abrirFilaFotos(anuncio, usuario, vitrine, foto.iniciar, rascunho);
    if (!antes) return { erro: "Confira a conta, a loja e o anúncio para retomar o envio." };
    let url = foto.url;
    // Um fechamento entre o PUT e a gravação local pode ter deixado o arquivo no servidor.
    if (!url && foto.destino && foto.destino.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL + "/storage/v1/object/public/anuncios/") &&
      foto.destino.endsWith(`/${anuncio}/${chave}.${foto.formato}`)) {
      if (antes.includes(foto.destino) || (await fetch(foto.destino, {
        method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(10000),
      })).ok) url = foto.destino;
    }
    if (!url) {
      const envio = await criarUrlEnvioFoto(anuncio, { formato: foto.formato, usuario, chave });
      if (!envio.ok) return { erro: envio.erro.mensagem };
      url = envio.dados.urlPublica;
      foto.destino = url;
      if (persistida) await guardarFotos([foto]);
      if (!antes.includes(url) && !await enviarFoto(foto.arquivo, envio.dados.urlEnvio)) {
        // Se a resposta do PUT se perdeu, o mesmo caminho pode já existir.
        const existe = await fetch(url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(10000) }).catch(() => null);
        if (!existe?.ok) return { erro: "A foto não foi enviada. Confira a internet e tente de novo." };
      }
      foto.url = url;
      if (persistida) await guardarFotos([foto]);
    }
    const fotos = antes.includes(url) ? antes : await confirmarFotoFila(anuncio, usuario, vitrine, rascunho, url, antes);
    if (!fotos?.includes(url)) return { erro: "A foto foi enviada, mas falta salvá-la no anúncio. Toque em Tentar de novo." };
    if (persistida) await apagarLocal(chave);
    return { fotos, url };
  });
}

export async function retomarFila(usuario: string, ativo: () => boolean) {
  const falhas = new Set<string>();
  for (const foto of await pendentes(usuario)) {
    if (!ativo() || navigator.onLine === false) break;
    if (falhas.has(foto.anuncio)) continue;
    const tela = document.querySelector<HTMLFormElement>("form[data-fila-fotos]");
    if (tela && (tela.dataset.filaFotos === foto.anuncio || (!tela.dataset.filaFotos && tela.dataset.vitrine === foto.vitrine))) continue;
    const resultado = await processarFoto(foto, true).catch(() => null);
    if (!resultado || "erro" in resultado) falhas.add(foto.anuncio);
  }
}
