import type { DadosDemo } from "@/components/demo/design/dados";
import { Pergunta } from "@/components/demo/design/variantes/frontend-design/pergunta";
import { NavegacaoBaixo, NavegacaoLateral, NavegacaoTopo } from "@/components/demo/design/variantes/frontend-design/navegacao";
import styles from "@/components/demo/design/variantes/frontend-design/frontend-design.module.css";

// Variante "frontend-design": uma pergunta só. A pergunta abre a tela; o resultado nasce na mesma tela;
// sem resultado, o pedido no Radar aparece com o texto já escrito. Celular: barra de baixo e uma coluna.
// Tablet: faixa no topo e anúncios em 3 colunas. Computador: coluna à esquerda, lista e detalhe lado a lado.
export function VarianteFrontendDesign({ dados }: { dados: DadosDemo }) {
  return (
    <div className="min-h-screen bg-fundo pb-24 text-texto md:pb-0">
      <NavegacaoTopo />
      <div className={styles.grade}>
        <NavegacaoLateral />
        <Pergunta dados={dados} />
      </div>
      <NavegacaoBaixo />
    </div>
  );
}
