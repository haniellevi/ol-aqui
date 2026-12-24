import Link from "next/link";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ChartNoAxesColumn, ChevronRight, Clock, ExternalLink, History, Image as IconeImagem, LayoutList, Megaphone, Pin, Sparkles, Store, Tags } from "lucide-react";
import { listarCidades } from "@/lib/dados/regiao";
import { meusRecursosVitrine, minhaVitrineCompleta, planosPublicos, vitrineNovaAtiva } from "@/lib/dados/vitrine-completa";
import { minhasSugestoesCategoria } from "@/lib/dados/categorias-ia";
import { lerHistorico } from "@/lib/dados/historico";
import { fraseHistorico } from "@/lib/historico";
import { linkLoja, preco } from "@/lib/formato";
import { formatarNome } from "@/lib/formatar-nome";
import { LINK_DESTACAR_LOJA, LINK_LOJA_BANNER, LINK_LOJA_CATEGORIAS, LINK_LOJA_DESEMPENHO, LINK_LOJA_FIXADOS, LINK_LOJA_HISTORICO, LINK_LOJA_INFORMACOES, LINK_LOJA_SECOES, LINK_LOJA_VERIFICAR, linkDestacarLoja } from "@/lib/rotas";
import { LojaPronta } from "@/components/anunciar/loja-pronta";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { Aviso } from "@/components/conta/aviso";
import { FormMinhaLoja } from "@/components/conta/form-minha-loja";
import { DestaquesAtivos } from "@/components/destaques/destaques-ativos";
import { resultadosDestaques } from "@/lib/dados/destaques";
import { AvatarVitrine } from "@/components/vitrine/avatar-vitrine";
import { BannerLoja } from "@/components/vitrine/banner-loja";
import { textoDisponivelEm } from "@/components/vitrine/regras";
import { createClient } from "@/lib/supabase/server";
import { Alert } from "@/components/ui/alert";
import { ExcluirLoja, LojaNaLixeira } from "@/components/conta/excluir-loja";
import { lojaEscolhida, lojasQueCuido } from "@/lib/dados/loja-ativa";
import { SeletorLoja } from "@/components/conta/seletor-loja";
import { FormTerminarRecebimento } from "@/app/receber-loja/form-receber";
import { prontosPendentes } from "@/lib/dados/montagem";
import { textoMotivoVerificacaoLoja, type TitularVerificacaoLoja } from "@/lib/verificacao-loja/constantes";
import { LINK_LOJA_MARKETING } from "@/lib/rotas";

type ExclusaoLoja = { na_lixeira: boolean; apagar_apos: string | null; pode_restaurar: boolean | null; tem_pagamentos: boolean };

export const metadata: Metadata = { title: "Minha loja" };

// T38 · Minha loja (só para lojas): dados e logo aqui; banner, informações, seções próprias e
// produtos no topo em telas próprias (vitrine completa). O que o plano libera vem do banco.
export default async function PaginaMinhaLoja({ searchParams }: { searchParams: Promise<{ recebida?: string | string[] }> }) {
  const { recebida } = await searchParams;
  const v = await minhaVitrineCompleta(true);
  if (!v || v.tipo !== "loja") {
    return (
      <PaginaConta>
        <TopoConta comLia titulo="Minha loja" />
        <Vazio
          titulo="Você ainda não tem uma loja"
          texto="Com uma loja você ganha uma vitrine com seu nome e seu link no Mercado da Região."
        >
          <Botao href="/quero-vender/loja" tamanho="acao" larguraTotal>
            Abrir minha loja
          </Botao>
        </Vazio>
      </PaginaConta>
    );
  }
  // P5b-2b: o ajudante não vê verificação, Destacar, destaques, exclusão nem a revisão de categorias pela IA (são do dono).
  const ajudante = v.ajudante === true;
  const [cidades, recursos, planos, destaques, verificacaoR, envioR, exclusaoR, lojas, lojaAtual, prontos, vitrineNova, historico] = await Promise.all([
    listarCidades(v.microrregiao_id),
    meusRecursosVitrine(true),
    planosPublicos(),
    ajudante ? Promise.resolve([]) : resultadosDestaques(),
    ajudante ? Promise.resolve(null) : createClient().then((db) => db.rpc("minha_verificacao_loja")),
    ajudante ? Promise.resolve(null) : createClient().then((db) => db.rpc("minha_verificacao_loja_envio")),
    ajudante ? Promise.resolve(null) : createClient().then((db) => db.rpc("minha_loja_exclusao")),
    lojasQueCuido(),
    lojaEscolhida(),
    // P5c: o aceite pode ter parado depois de mudar as fotos e antes de publicar os prontos.
    ajudante || v.status !== "ativa" || v.pasta_montagem ? Promise.resolve(0) : prontosPendentes(v.id),
    vitrineNovaAtiva(v.microrregiao_id).catch(() => false),
    lerHistorico({ loja: v.id }, 1).catch(() => null),
  ]);
  const exclusao = !exclusaoR || exclusaoR.error ? null : (exclusaoR.data as ExclusaoLoja | null);
  if (exclusao?.na_lixeira) {
    return (
      <PaginaConta>
        <TopoConta comLia titulo="Minha loja" />
        <LojaNaLixeira apagarApos={exclusao.apagar_apos} podeRestaurar={exclusao.pode_restaurar === true} />
      </PaginaConta>
    );
  }
  const ultimaMudanca = historico?.[0];
  const sugestoesIA = vitrineNova && !ajudante ? await minhasSugestoesCategoria(v.id) : undefined;
  const seletorMostraNome = lojaAtual && (lojas.length > 1 || !lojaAtual.dono);
  const verificacao = verificacaoR && !verificacaoR.error && Array.isArray(verificacaoR.data)
    ? verificacaoR.data[0] as { estado: string; motivo: string | null } | undefined
    : undefined;
  // Situação do último envio de documentos (nao_enviada, conferindo, equipe, ...). Sem ela, não oferecemos o botão em "pendente".
  const envio = envioR && !envioR.error && Array.isArray(envioR.data)
    ? envioR.data[0] as { status?: string; titular?: TitularVerificacaoLoja | null; tem_cnpj?: boolean } | undefined
    : undefined;
  const envioStatus = envio?.status;
  const semPedido = envioStatus === "nao_enviada" || envioStatus === "obsoleta";
  // Fora do ar a página de verificação não aceita envio: não oferecemos o botão.
  const noAr = v.status === "ativa";
  const destaquesLoja = destaques.filter((d) => d.tipo === "loja");
  const lojaPendente = destaquesLoja.find((d) => d.status === "aguardando_pagamento" && d.pagamento_status === "pendente");
  const temImagem = v.banner_tipo === "foto" && !!v.banner_url;
  const capaDaLia = temImagem && v.banner_aki_posicao != null;
  const imagemGuardada = temImagem && !capaDaLia && !recursos.foto_fachada;
  const detalheCapa = capaDaLia ? "Criada pela Lia"
    : imagemGuardada ? "Modelo em uso. Imagem guardada."
    : temImagem ? "Trocar imagem de capa"
    : recursos.foto_fachada ? "Enviar imagem ou escolher modelo" : "Escolher modelo";

  const usoSecoes =
    recursos.secoes_max === 0
      ? textoDisponivelEm(planos, "secoes") ?? "Fora do seu plano"
      : recursos.secoes_max === null
        ? `${recursos.secoes_total} ${recursos.secoes_total === 1 ? "seção" : "seções"}`
        : `${recursos.secoes_total} de ${recursos.secoes_max} seções`;
  const usoFixados =
    recursos.fixados_max === 0
      ? textoDisponivelEm(planos, "fixados") ?? "Fora do seu plano"
      : recursos.fixados_max === null
        ? `${recursos.fixados_total} no topo`
        : `${recursos.fixados_total} de ${recursos.fixados_max} no topo`;

  return (
    <PaginaConta larga>
      <TopoConta comLia titulo="Minha loja" acao={v.status === "ativa" ? (
          <Botao href={linkLoja(v.slug)} variante="secundario" tamanho="toque" icone={<ExternalLink />} className="max-w-full">
            Ver vitrine
          </Botao>
      ) : undefined} />
      <div className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:justify-between">
        <SeletorLoja lojas={lojas} atual={lojaAtual} voltar="/minha-conta/loja" />
        {!seletorMostraNome && (
          <div className="flex min-w-0 items-center gap-3">
            <AvatarVitrine nome={v.nome} logo={v.logo_url} tamanho="md" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <h2 className="text-base font-semibold text-beringela md:text-lg">{formatarNome(v.nome)}</h2>
              <p className="text-sm text-texto-suave">{[v.bairro, v.cidade].filter(Boolean).join(", ")}</p>
            </div>
          </div>
        )}
        <div className="flex shrink-0 flex-wrap gap-2">
          {v.status === "ativa" && <Botao href="/minha-conta/anuncios" variante="secundario" tamanho="toque">Meus anúncios</Botao>}
          <Botao href="#dados-da-loja" variante="texto" tamanho="toque">Editar dados</Botao>
        </div>
      </div>

      {/* P5c: loja montada pela equipe (só ela vê) e loja recém-recebida pelo dono. */}
      {v.status === "montagem" ? (
        <Aviso tipo="info">Loja em montagem: só a equipe vê. Ela vai ao ar quando o dono aceitar o convite. Nome e endereço mudam no painel.</Aviso>
      ) : v.status !== "ativa" && (
        <Aviso tipo="atencao">
          {v.status === "suspensa"
            ? "Sua loja está suspensa e não aparece no site. Fale com o suporte."
            : "Sua loja está com pagamento atrasado. Veja em Meu plano."}
        </Aviso>
      )}
      {!ajudante && (v.pasta_montagem || prontos > 0) ? (
        <>
          <Aviso tipo="atencao">
            {v.pasta_montagem
              ? "Falta terminar de receber a loja: as fotos ainda não passaram para a sua conta."
              : "Falta terminar de receber a loja: os produtos prontos ainda não foram publicados."}
          </Aviso>
          <FormTerminarRecebimento loja={v.id} />
        </>
      ) : !ajudante && typeof recebida === "string" && fraseRecebida(recebida) && (
        <>
          <Aviso tipo="ok">{fraseRecebida(recebida)}</Aviso>
          <LojaPronta slug={v.slug} recebida />
        </>
      )}
      {v.status === "montagem" || ajudante ? null : verificacao?.estado === "aprovada" ? (
        <Aviso tipo="ok">Loja verificada.</Aviso>
      ) : verificacao?.estado === "pendente" ? (
        <Aviso tipo="info">
          {/* Sem CNPJ guardado e sem pedido, ninguém está conferindo nada: é a loja que precisa pedir. */}
          {semPedido && envio?.tem_cnpj === false
            ? noAr
              ? "Sua loja ainda não tem o selo. Para pedir, envie o CNPJ ou o seu documento."
              : "Sua loja ainda não tem o selo. Para pedir, ela precisa estar no ar e com o pagamento em dia."
            : envioStatus === "equipe" && envio?.titular === "pf"
              ? "Verificação pendente. A equipe vai conferir o seu documento, o nome e a data de nascimento."
              : "Verificação pendente. A equipe vai conferir os dados, os links e o contato da loja."}
          {semPedido && noAr && <BotaoVerificar />}
        </Aviso>
      ) : verificacao?.estado === "correcao" || verificacao?.estado === "recusada" ? (
        <Aviso tipo="atencao">
          <p>{verificacao.estado === "correcao" ? "A loja precisa de correções." : "A verificação da loja foi recusada."}</p>
          <p className="font-normal">{textoMotivoVerificacaoLoja(verificacao.motivo ?? "outro", envio?.titular)}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {noAr && <BotaoVerificar />}
            <Botao href="/ajuda" variante="texto" tamanho="toque" className="px-2">Ajuda</Botao>
          </div>
        </Aviso>
      ) : (
        <Aviso tipo="atencao">A situação da verificação está indisponível agora. Atualize a página para consultar novamente.</Aviso>
      )}
      {recursos.banner_moderado_motivo && (
        <Aviso tipo="atencao">
          <span>A equipe do Mercado da Região retirou a imagem de capa.</span>
          <span className="font-normal">Motivo: {recursos.banner_moderado_motivo}</span>
        </Aviso>
      )}

      <div className="grid items-start gap-2 md:grid-cols-2 md:gap-4">
        <section aria-labelledby="titulo-gestao-loja" className="flex min-w-0 flex-col gap-2">
          <h2 id="titulo-gestao-loja" className="text-base font-semibold text-beringela md:text-lg">Gestão da loja</h2>
          <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
            {vitrineNova && (
              <ItemMenu href={LINK_LOJA_DESEMPENHO} icone={<ChartNoAxesColumn />} titulo="Desempenho da loja" detalhe="Visitas, cliques no WhatsApp e dicas" />
            )}
            <ItemMenu href={LINK_LOJA_MARKETING} icone={<Megaphone />} titulo="Meu marketing" detalhe="Link, QR Code e artes para divulgar" />
            <ItemMenu href={LINK_LOJA_HISTORICO} icone={<History />} titulo="Histórico da loja"
              detalhe={ultimaMudanca ? fraseHistorico(ultimaMudanca, new Date(), "loja") : "Últimas alterações"} />
          </ul>
        </section>
        <section aria-labelledby="titulo-vitrine" className="flex min-w-0 flex-col gap-2">
          <h2 id="titulo-vitrine" className="text-base font-semibold text-beringela md:text-lg">
            Sua vitrine
          </h2>
          <ul className="divide-y divide-borda rounded-card border border-borda bg-cartao">
            <ItemMenu href={LINK_LOJA_BANNER} icone={<IconeImagem />} titulo="Capa da loja" detalhe={detalheCapa} />
            <ItemMenu href={LINK_LOJA_INFORMACOES} icone={<Store />} titulo="Horários e informações" detalhe={v.endereco ? "Endereço, redes sociais e entrega" : "Adicione endereço e horários"} />
            <ItemMenu href={LINK_LOJA_SECOES} icone={<LayoutList />} titulo="Seções próprias" detalhe={usoSecoes} />
            <ItemMenu href={LINK_LOJA_FIXADOS} icone={<Pin />} titulo="Produtos no topo" detalhe={usoFixados} />
            {sugestoesIA !== undefined && (
              <ItemMenu href={LINK_LOJA_CATEGORIAS} icone={<Tags />} titulo="Revise suas categorias"
                detalhe={sugestoesIA === null ? "Nicho e categorias sugeridos pela IA" : sugestoesIA.length === 0 ? "Tudo organizado" : sugestoesIA.length === 1 ? "1 sugestão da IA" : `${sugestoesIA.length} sugestões da IA`} />
            )}
          </ul>
          <details>
            <summary className="min-h-toque cursor-pointer rounded-campo py-3 text-sm font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">Prévia da capa</summary>
            <div className="overflow-hidden rounded-card border border-borda @max-3xs/conta:-mx-3">
              <BannerLoja
                tipo={temImagem && !imagemGuardada ? "foto" : "modelo"}
                url={v.banner_url}
                posicaoAki={capaDaLia ? v.banner_aki_posicao : null}
                modelo={v.banner_modelo}
                cor={v.banner_cor}
                nome={v.nome}
                logo={v.logo_url}
              />
            </div>
          </details>
        </section>
        <section aria-labelledby="dados-da-loja" className="flex min-w-0 flex-col gap-3">
          <h2 id="dados-da-loja" tabIndex={-1} className="scroll-mt-20 text-base font-semibold text-beringela md:text-lg">
            Dados da loja
          </h2>
          {ajudante && v.status !== "montagem" && (
            <p className="text-sm text-texto-suave">Você ajuda nesta loja. Pode trocar o logo, a cidade e o bairro.</p>
          )}
          {/* key: ao trocar de loja no seletor, o formulário recomeça com os dados da loja nova. */}
          <FormMinhaLoja
            key={v.id}
            loja={{
              id: v.id,
              nome: v.nome,
              whatsapp: v.whatsapp,
              cidade: v.cidade,
              bairro: v.bairro,
              logo_url: v.logo_url,
            }}
            cidades={cidades}
            ajudante={ajudante}
          />
        </section>
        {!ajudante && (
          <div className="flex min-w-0 flex-col gap-4">
            {v.status === "ativa" && (
              <section aria-labelledby="titulo-destacar-loja" className="flex flex-col gap-3 rounded-card border border-borda bg-cartao p-3 sm:p-4">
                <h2 id="titulo-destacar-loja" className="flex items-center gap-2 text-base font-semibold md:text-lg">
                  <Sparkles className="size-5 text-laranja-escuro" aria-hidden />
                  Destacar minha loja
                </h2>
                <p className="text-base text-texto-suave">Apareça em Destaques da Região na página inicial.</p>
                {lojaPendente ? (
                  <>
                    <Alert variant="warning" role="note" className="flex items-start gap-2">
                      <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
                      Pagamento pendente: {lojaPendente.tipo_nome} ({preco(lojaPendente.preco_centavos)})
                    </Alert>
                    <Botao href={linkDestacarLoja(lojaPendente.id)} variante="secundario" tamanho="toque" larguraTotal className="sm:w-fit">
                      Continuar o pagamento
                    </Botao>
                  </>
                ) : (
                  <Botao href={LINK_DESTACAR_LOJA} variante="secundario" tamanho="toque" larguraTotal icone={<Sparkles />} className="sm:w-fit">
                    Ver opções de destaque
                  </Botao>
                )}
              </section>
            )}
            <DestaquesAtivos lista={destaquesLoja} titulo="Destaques da loja" />
            {exclusao && v.status !== "suspensa" && (
              <details className="border-t border-borda">
                <summary className="min-h-toque cursor-pointer rounded-campo py-3 font-semibold text-perigo focus-visible:outline-3 focus-visible:outline-laranja-escuro">Excluir loja</summary>
                <p className="mb-3 text-base text-texto-suave">Tira a vitrine e os anúncios da loja do ar. Você tem 30 dias para desistir.</p>
                <ExcluirLoja temPagamentos={exclusao.tem_pagamentos} />
              </details>
            )}
          </div>
        )}
      </div>
    </PaginaConta>
  );
}

function BotaoVerificar() {
  return (
    <Botao href={LINK_LOJA_VERIFICAR} variante="secundario" tamanho="toque" className="w-fit max-w-full">
      Verificar minha loja
    </Botao>
  );
}

function ItemMenu({ href, icone, titulo, detalhe }: { href: string; icone: ReactNode; titulo: string; detalhe: string }) {
  return (
    <li>
      <Link
        href={href}
        prefetch={false}
        className="flex min-h-toque items-center gap-2 rounded-campo px-3 py-1 hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro md:gap-3 md:py-2 @max-2xs/conta:px-1"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-campo bg-selecao text-beringela @max-2xs/conta:hidden [&>svg]:size-4" aria-hidden>
          {icone}
        </span>
        <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
          <span className="text-base font-semibold">{titulo}</span>
          <span className="text-sm text-texto-suave">{detalhe}</span>
        </span>
        <ChevronRight className="size-5 shrink-0 text-texto-suave" aria-hidden />
      </Link>
    </li>
  );
}

/** P5c: "3-1-0" (no ar, em análise, rascunho) → frase do recebimento da loja. */
function fraseRecebida(recebida: string): string | null {
  const n = /^(\d{1,4})-(\d{1,4})-(\d{1,4})$/.exec(recebida)?.slice(1).map(Number);
  if (!n) return null;
  const [noAr, analise, rascunho] = n;
  const partes = [
    noAr && (noAr === 1 ? "1 produto foi ao ar" : `${noAr} produtos foram ao ar`),
    analise && (analise === 1 ? "1 está em análise" : `${analise} estão em análise`),
    rascunho && (rascunho === 1 ? "1 ficou como rascunho para você revisar" : `${rascunho} ficaram como rascunho para você revisar`),
  ].filter(Boolean);
  return `Loja recebida. Ela é sua e já está no ar.${partes.length ? ` ${partes.join(", ")}.` : ""}`;
}
