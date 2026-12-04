import type { DadosDemo } from "@/components/demo/design/dados";
import { Apoio } from "@/components/demo/design/variantes/combinada/apoio";
import { LogoMercado, Navegacao } from "@/components/demo/design/variantes/combinada/navegacao";
import { Pergunta } from "@/components/demo/design/variantes/combinada/pergunta";
import { Botao } from "@/components/ui/botao";

// Variante "Combinada": o melhor de cada uma das quatro (docs/design-novo-frontend/04-notas-das-variantes.md).
// A tela gira em torno de "O que você procura?"; o resultado, ou o pedido no Radar, aparece no mesmo lugar.
// Celular: barra de baixo. Tablet: navegação no topo. Computador: coluna lateral, lista e detalhe lado a lado.
// Um laranja só: "Pedir no Radar", e só quando ele é a saída da tela.
export function VarianteCombinada({ dados }: { dados: DadosDemo }) {
  return (
    <div className="flex min-h-screen bg-fundo text-texto">
      <Navegacao tipo="lateral" />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex min-h-14 items-center justify-between gap-2 border-b border-borda bg-cartao px-4 md:px-6 lg:hidden">
          <LogoMercado />
          <Navegacao tipo="topo" />
          <Botao href="/entrar" variante="texto" tamanho="toque">
            Entrar
          </Botao>
        </header>

        <main className="flex-1 px-4 pb-8 pt-6 md:px-6 md:pb-10 md:pt-8 lg:px-8 lg:pt-10">
          <Pergunta dados={dados} apoio={<Apoio dados={dados} />} />
        </main>

        <footer className="border-t border-borda px-4 pb-reserva-nav pt-5 text-legenda text-texto-suave md:px-6 md:pb-6 lg:px-8">
          <p>Mercado da Região · aqui a sua cidade aparece. Dados de exemplo.</p>
        </footer>

        <Navegacao tipo="barra" />
      </div>
    </div>
  );
}
