import type { DadosDemo } from "@/components/demo/design/dados";
import { LojasEPedidos } from "@/components/demo/design/variantes/impeccable/lojas-pedidos";
import { LogoMercado, Navegacao } from "@/components/demo/design/variantes/impeccable/navegacao";
import { PainelInicio } from "@/components/demo/design/variantes/impeccable/painel";
import { Botao } from "@/components/ui/botao";

// Variante "Uma pergunta só", desenhada com a skill Impeccable.
// A tela gira em torno de "O que você procura?": a pergunta é o primeiro e mais forte elemento;
// o resultado (ou o pedido no Radar) aparece no mesmo lugar, sem trocar de tela.
// Celular: barra de baixo. Tablet: navegação no topo. Computador: coluna lateral + resultado e detalhe lado a lado.
export function VarianteImpeccable({ dados }: { dados: DadosDemo }) {
  return (
    <div className="flex min-h-screen bg-fundo text-texto">
      <Navegacao tipo="lateral" />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-13 items-center justify-between gap-2 border-b border-borda bg-cartao px-4 md:h-14 md:px-6 lg:hidden">
          <LogoMercado />
          <Navegacao tipo="topo" />
          <Botao href="/entrar" variante="texto" tamanho="toque">
            Entrar
          </Botao>
        </header>

        <main className="flex-1 px-4 pb-24 pt-6 md:px-6 md:pt-8 lg:px-8 lg:pb-10 lg:pt-10">
          <PainelInicio dados={dados} aside={<LojasEPedidos dados={dados} />} />
        </main>

        <footer className="border-t border-borda px-4 pb-24 pt-5 text-legenda text-texto-suave md:px-6 md:pb-6 lg:px-8">
          <p>Mercado da Região · aqui a sua cidade aparece. · {dados.lugar}</p>
        </footer>

        <Navegacao tipo="barra" />
      </div>
    </div>
  );
}
