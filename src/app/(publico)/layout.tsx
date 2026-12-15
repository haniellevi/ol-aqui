import { atalhoLoja } from "@/lib/dados/navegacao-lojista";
import { CabecalhoPublico } from "@/components/ui/cabecalho-publico";
import { BarraInferior } from "@/components/ui/barra-inferior";
import { BalaoAki } from "@/components/aki/balao-aki";
import { AvisoTermos } from "@/components/paginas/aviso-termos";

// Páginas abertas a todos (Início, busca, anúncio, loja...): cabeçalho + conteúdo + barra de baixo.
async function BarraPublica() {
  return <BarraInferior loja={await atalhoLoja()} />;
}

export default function LayoutPublico({ children }: { children: React.ReactNode }) {
  return (
    <div className="publico">
      <CabecalhoPublico />
      <div id="conteudo" className="pb-reserva-nav md:pb-0">
        <AvisoTermos />
        {children}
      </div>
      <BarraPublica />
      <div className="assistente-publico"><BalaoAki /></div>
    </div>
  );
}
