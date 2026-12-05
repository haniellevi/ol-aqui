import type { DadosDemo } from "@/components/demo/design/dados";
import { TelaTastemaker } from "@/components/demo/design/variantes/tastemaker/tela";

// Variante "tastemaker" (Uma pergunta só). A tela interativa mora em ./tastemaker/tela.tsx.
export function VarianteTastemaker({ dados }: { dados: DadosDemo }) {
  return <TelaTastemaker dados={dados} />;
}
