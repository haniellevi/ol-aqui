"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Toast } from "@base-ui/react/toast";
import { marcarNumerosVistos } from "@/app/(conta)/minha-conta/numeros/actions";
import { classesBotao } from "@/components/ui/botao";
import { quantosNumeros } from "@/lib/premiado/regras";
import { LINK_NUMEROS } from "@/lib/rotas";

/**
 * "Você ganhou 5 números da sorte" (DESIGN.md, seção 9). `novos` vem da leitura do sino, um objeto por leitura:
 * zero é "nada novo", nulo é "não deu para saber".
 */
export function AvisoNumeros({ novos }: { novos: { quantos: number } | null }) {
  return <Toast.Provider limit={1} timeout={9000}><Avisar novos={novos} /></Toast.Provider>;
}

function Avisar({ novos }: { novos: { quantos: number } | null }) {
  const naLista = usePathname() === LINK_NUMEROS;
  const router = useRouter();
  const { toasts, add, close } = Toast.useToastManager();
  const marcando = useRef(false);
  /** Quantos já foram avisados e o banco ainda não guardou como vistos: não avisa os mesmos de novo. */
  const avisados = useRef(0);
  useEffect(() => {
    // O número que a pessoa acabou de pegar já apareceu para ela, na própria tela.
    const aoPegar = (e: Event) => { avisados.current += (e as CustomEvent<{ pegos?: number } | null>).detail?.pegos ?? 0; };
    window.addEventListener("olaki:avisos", aoPegar);
    return () => window.removeEventListener("olaki:avisos", aoPegar);
  }, []);
  useEffect(() => {
    if (!novos) return;
    if (novos.quantos === 0) { avisados.current = 0; return; }
    if (marcando.current) return;
    if (novos.quantos > avisados.current) {
      // Com Meus números aberta, a própria tela mostra o que chegou.
      if (naLista) router.refresh();
      else add({ id: "numeros", title: `Você ganhou ${quantosNumeros(novos.quantos)} da sorte` });
    }
    avisados.current = novos.quantos;
    marcando.current = true;
    marcarNumerosVistos()
      .then((guardou) => { if (guardou) avisados.current = 0; })
      .catch(() => undefined)
      .finally(() => { marcando.current = false; });
    // Só uma leitura nova avisa: trocar de tela com a mesma leitura, não.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [novos]);
  return <Toast.Portal>
    <Toast.Viewport aria-label="Avisos de números da sorte" className="fixed inset-x-4 bottom-reserva-nav z-50 mx-auto flex max-w-sm flex-col gap-2 md:bottom-4">
      {toasts.map((aviso) => (
        <Toast.Root key={aviso.id} toast={aviso} className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-borda bg-cartao px-3 py-2 text-sm">
          <Toast.Title className="min-w-0 flex-1 basis-32 [overflow-wrap:anywhere]" />
          <Link href={LINK_NUMEROS} prefetch={false} onClick={() => close(aviso.id)} className={classesBotao("texto", false, "px-2", "toque")}>Ver</Link>
        </Toast.Root>
      ))}
    </Toast.Viewport>
  </Toast.Portal>;
}
