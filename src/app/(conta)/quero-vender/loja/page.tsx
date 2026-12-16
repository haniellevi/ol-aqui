import { comAssistente, linkAssistente, tentativaAssistente } from "@/lib/assistente";
import { Sparkles, PenLine } from "lucide-react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { listarCidades } from "@/lib/dados/regiao";
import { telefone } from "@/lib/formato";
import { Botao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { BotaoEnviar } from "@/components/radar/botao-enviar";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { Aviso } from "@/components/conta/aviso";
import { Vazio } from "@/components/ui/vazio";
import { FormLoja } from "@/components/anunciar/form-loja";
import { testeGratis } from "../_dados";
import { createClient } from "@/lib/supabase/server";
import { abrirRascunho } from "./criar-com-ia/actions";

export const metadata: Metadata = { title: "Criar minha loja" };

// T15 · Dados da loja. Pessoa física que já vende pode virar loja aqui sem perder os anúncios.
export default async function PaginaDadosLoja({ searchParams }: { searchParams: Promise<{ manual?: string; assistente?: string; aviso?: string }> }) {
  const { manual, aviso, assistente: tentativa } = await searchParams;
  const assistente = tentativaAssistente(tentativa);
  const opcoes = comAssistente("/quero-vender/loja", assistente);
  const formulario = comAssistente("/quero-vender/loja?manual=1", assistente);
  const conta = await meuPerfilEVitrine();
  if (!conta) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6">
        <Vazio titulo="Algo deu errado" texto="Não conseguimos abrir sua conta agora. Tente de novo.">
          <Botao href={manual === "1" ? formulario : opcoes} tamanho="acao" larguraTotal>Tentar de novo</Botao>
        </Vazio>
      </main>
    );
  }
  if (conta.vitrine?.tipo === "loja") redirect(comAssistente("/anunciar", assistente)); // já é loja (dados da loja ficam em Minha conta)

  const volta = assistente ? linkAssistente("loja", assistente) : conta.vitrine ? "/anunciar" : "/quero-vender";
  const textoVolta = assistente ? "Voltar ao assistente" : conta.vitrine ? "Voltar ao anúncio" : "Como vender";
  const db = await createClient();
  const { data: autorizado } = await db.rpc("loja_ia_piloto_autorizado");
  if (autorizado === true && manual !== "1") {
    return (
      <PaginaConta compacta>
        <TopoConta compacto titulo="Criar minha loja" voltar={volta} textoVoltar={textoVolta} />
        {aviso === "ia" && <Aviso tipo="erro">Não foi possível abrir o cadastro com IA. Tente novamente ou preencha manualmente.</Aviso>}
        <Card className="gap-0 divide-y divide-borda py-0 wrap-anywhere">
          <section aria-labelledby="criar-loja-ia" className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
            <div className="flex min-w-0 items-start gap-2">
              <Sparkles className="mt-0.5 size-5 shrink-0 text-beringela" aria-hidden />
              <div>
                <h2 id="criar-loja-ia" className="text-lg font-semibold text-beringela">Rascunho com a Lia</h2>
                <p className="mt-0.5 text-sm text-texto-suave">A Lia usa IA para montar a vitrine. Você revisa antes de publicar.</p>
              </div>
            </div>
            <form action={abrirRascunho.bind(null, assistente)} className="sm:w-48 sm:shrink-0">
              <BotaoEnviar variante="primario" textoCarregando="Abrindo..." className="min-h-acao! w-full">Começar com IA</BotaoEnviar>
            </form>
          </section>
          <section aria-labelledby="criar-loja-manual" className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-4">
            <div className="flex min-w-0 items-start gap-2">
              <PenLine className="mt-0.5 size-5 shrink-0 text-beringela" aria-hidden />
              <div>
                <h2 id="criar-loja-manual" className="text-lg font-semibold text-beringela">Cadastro manual</h2>
                <p className="mt-0.5 text-sm text-texto-suave">Informe nome, WhatsApp e cidade. Confira o link sugerido.</p>
              </div>
            </div>
            <Botao href={formulario} variante="secundario" tamanho="toque" className="w-full sm:w-48 sm:shrink-0">Abrir formulário</Botao>
          </section>
        </Card>
        <Botao href="/minha-conta/lojas" variante="texto" tamanho="toque" className="self-center">Agora não</Botao>
      </PaginaConta>
    );
  }
  const regiao = conta.perfil.microrregiao_id;
  const planoPago = (conta.plano?.preco_centavos ?? 0) > 0;
  const [cidades, teste] = await Promise.all([listarCidades(regiao), planoPago ? null : testeGratis(regiao)]);
  const sugerida = conta.vitrine?.cidade ?? conta.perfil.cidade ?? "";
  const cidadeInicial = !cidades.length || cidades.some((c) => c.nome === sugerida) ? sugerida : "";
  const avisoTeste = !teste
    ? null
    : teste.dias
      ? `Seu teste grátis de ${teste.dias} dias começa ao criar a loja.${teste.limite != null ? ` Até ${teste.limite} anúncios no ar.` : ""}`
      : "O teste grátis começa assim que você criar a loja.";

  return (
    <PaginaConta compacta>
      <TopoConta compacto titulo="Dados da loja" voltar={autorizado === true ? opcoes : volta}
        textoVoltar={autorizado === true ? "Opções de cadastro" : textoVolta} />
      <FormLoja
        cidades={cidades.map((c) => ({ nome: c.nome, uf: c.uf }))}
        cidadeInicial={cidadeInicial}
        whatsappInicial={conta.perfil.whatsapp ? telefone(conta.perfil.whatsapp) : ""}
        nomeInicial=""
        manterAnuncios={Boolean(conta.vitrine)}
        avisoTeste={avisoTeste}
        assistente={assistente}
      />
    </PaginaConta>
  );
}
