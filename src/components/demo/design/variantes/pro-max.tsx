import type { DadosDemo } from "@/components/demo/design/dados";
import { PerguntaProMax } from "@/components/demo/design/variantes/pro-max/pergunta";

// Variante "pro-max": uma pergunta só (docs/design-novo-frontend/03-pedido-das-variantes.md).
// O desenho e a busca local ficam em ./pro-max/pergunta.tsx; as peças de apresentação em ./pro-max/partes.tsx.
export function VarianteProMax({ dados }: { dados: DadosDemo }) {
  return <PerguntaProMax dados={dados} />;
}
