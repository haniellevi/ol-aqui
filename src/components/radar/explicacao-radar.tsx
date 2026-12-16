import { MessageCircle, Megaphone, PenLine, Store } from "lucide-react";
import { Voltar } from "@/components/ui/voltar";
import { Botao } from "@/components/ui/botao";
import { linkPedirRadar } from "@/lib/rotas";

const PASSOS = [
  { icone: <PenLine />, titulo: "1. Diga o que você procura." },
  { icone: <Store />, titulo: "2. Lojas da região podem mandar ofertas." },
  { icone: <MessageCircle />, titulo: "3. Escolha com quem conversar." },
];

export function ExplicacaoRadar({ textoBusca, visitante = true }: { textoBusca?: string | null; visitante?: boolean }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-2 px-4 py-2 md:gap-3 md:py-4">
      <header className="flex items-center gap-2">
        <Voltar compacto />
        <h1 className="text-titulo font-semibold text-beringela">Como funciona o Radar</h1>
      </header>
      <ol className="divide-y divide-borda rounded-card border border-borda bg-cartao px-3">
        {PASSOS.map((p) => (
          <li key={p.titulo} className="flex items-center gap-2 py-2 text-base">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-selecao text-beringela [&>svg]:size-4" aria-hidden>
              {p.icone}
            </span>
            {p.titulo}
          </li>
        ))}
      </ol>
      <Botao href={linkPedirRadar(textoBusca)} larguraTotal tamanho="acao" icone={<Megaphone />}>
        Pedir no Radar
      </Botao>
      {visitante && <p className="text-sm text-texto-suave">Entre na sua conta para fazer um pedido grátis.</p>}
    </main>
  );
}
