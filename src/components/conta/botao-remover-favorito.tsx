"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Toast } from "@base-ui/react/toast";
import { Heart, Loader2 } from "lucide-react";
import { definirFavorito, removerFavorito } from "@/app/(conta)/minha-conta/favoritos/actions";
import { Botao } from "@/components/ui/botao";
import { useConfirmar } from "@/components/ui/confirmar";

export function BotaoRemoverFavorito({ anuncioId, titulo, ativo, voltarHref }: {
  anuncioId: string; titulo: string; ativo: boolean; voltarHref: string;
}) {
  const router = useRouter();
  const confirmar = useConfirmar();
  const { add, close } = Toast.useToastManager();
  const trava = useRef(false);
  const [pendente, setPendente] = useState(false);

  async function alterar(desfazer = false, aviso?: string) {
    if (trava.current) return;
    trava.current = true;
    if (aviso) close(aviso);
    function falha(mensagem: string, entrar = false) {
      const id = add({
        title: mensagem,
        actionProps: entrar ? {
          children: "Entrar novamente",
          onClick: () => router.push(`/entrar?redirect_url=${encodeURIComponent(voltarHref)}`),
        } : desfazer ? { children: "Tentar novamente", onClick: () => alterar(true, id) } : undefined,
      });
    }

    try {
      // O banco só deixa salvar de novo anúncios ativos.
      if (!ativo && !await confirmar({
        titulo: "Remover dos favoritos?",
        texto: "Enquanto este anúncio estiver indisponível, você não poderá salvá-lo de novo.",
        acao: "Remover", perigo: true,
      })) return;
      setPendente(true);
      // A ação já atualiza a página com revalidatePath, sem consultar a lista duas vezes.
      const r = desfazer ? await definirFavorito(anuncioId, true) : await removerFavorito(anuncioId);
      if (!r.ok) return falha(r.erro.mensagem, r.erro.codigo === "28000");
      const id = add({
        title: desfazer ? "Anúncio salvo de novo." : `Você removeu “${titulo}” dos favoritos.`,
        actionProps: ativo && !desfazer ? { children: "Desfazer", onClick: () => alterar(true, id) } : undefined,
      });
    } catch {
      falha("A conexão falhou. Tente novamente.");
    } finally {
      setPendente(false);
      trava.current = false;
    }
  }

  return (
    <Botao tamanho="toque" variante="texto" className="size-toque rounded-full bg-cartao/95 p-0"
      onClick={() => alterar()} disabled={pendente} aria-label={`Remover "${titulo}" dos favoritos`} aria-busy={pendente || undefined}>
      {pendente ? <Loader2 className="size-5 animate-spin text-texto-suave motion-reduce:animate-none" aria-hidden /> : (
        <Heart className="size-5 fill-coracao text-coracao" aria-hidden />
      )}
    </Botao>
  );
}
