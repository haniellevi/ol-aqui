import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Package, Store } from "lucide-react";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { Botao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { Vazio } from "@/components/ui/vazio";
import { BotaoVenderCoisas } from "@/components/anunciar/botao-vender-coisas";
import { planoInicialPf, testeGratis } from "./_dados";
import { dataPorExtenso } from "@/components/conta/resumo-plano";

export const metadata: Metadata = { title: "Quero vender" };

// T14 · Quero vender: duas escolhas grandes. Quem já vende vai direto para o Anunciar.
export default async function PaginaQueroVender() {
  const conta = await meuPerfilEVitrine();
  if (!conta) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6">
        <Vazio titulo="Algo deu errado" texto="Não conseguimos abrir sua conta agora. Tente de novo.">
          <Botao href="/quero-vender" larguraTotal tamanho="acao">Tentar de novo</Botao>
        </Vazio>
      </main>
    );
  }
  if (conta.vitrine) redirect("/anunciar");

  const regiao = conta.perfil.microrregiao_id;
  const [pf, teste] = await Promise.all([planoInicialPf(regiao), testeGratis(regiao)]);
  const textoPf =
    pf?.limite_anuncios != null
      ? `Até ${pf.limite_anuncios} anúncios grátis no ar.`
      : "Comece a anunciar com sua conta atual.";
  const partesTeste = [
    teste.dias ? `${teste.dias} ${teste.dias === 1 ? "dia grátis" : "dias grátis"} para testar` : "Teste grátis",
    teste.limite != null ? `até ${teste.limite} ${teste.limite === 1 ? "anúncio" : "anúncios"}` : null,
  ].filter(Boolean);

  return (
    <PaginaConta compacta>
      <TopoConta compacto titulo="Como você quer vender?" voltar="/" textoVoltar="Voltar ao início" />

      <Card className="gap-0 divide-y divide-borda py-0 wrap-anywhere">
        <section aria-labelledby="titulo-pf" className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
          <div className="flex min-w-0 items-start gap-2">
            <Package className="mt-0.5 size-5 shrink-0 text-beringela" aria-hidden />
            <div className="min-w-0">
              <h2 id="titulo-pf" className="text-lg font-semibold text-beringela">Venda particular</h2>
              <p className="mt-0.5 text-sm text-texto-suave">{textoPf}</p>
            </div>
          </div>
          <div className="sm:w-48 sm:shrink-0"><BotaoVenderCoisas /></div>
        </section>

        <section aria-labelledby="titulo-loja" className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
          <div className="flex min-w-0 items-start gap-2">
            <Store className="mt-0.5 size-5 shrink-0 text-beringela" aria-hidden />
            <div className="min-w-0">
              <h2 id="titulo-loja" className="text-lg font-semibold text-beringela">Loja ou negócio</h2>
              <p className="mt-0.5 text-sm text-texto-suave">
                Vitrine própria. {teste.fimCampanha ? `Plano com Radar grátis até ${dataPorExtenso(teste.fimCampanha)}` : partesTeste.join(", ")}.
              </p>
            </div>
          </div>
          <Botao href="/quero-vender/loja" variante="secundario" tamanho="toque" className="w-full sm:w-48 sm:shrink-0">
            Criar minha loja
          </Botao>
        </section>
      </Card>
      <p className="text-sm text-texto-suave">Você pode abrir a loja depois e manter seus anúncios.</p>
      <p className="text-legenda text-texto-suave">Para responder no Radar, a loja precisa ser verificada e ter acesso pelo plano ou por cortesia.</p>
    </PaginaConta>
  );
}
