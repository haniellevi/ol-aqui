import { formatarNome } from "@/lib/formatar-nome";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { BarChart3, Clock, Eye, Heart, MessageCircle, Pin, Plus } from "lucide-react";
import { contaDaLoja } from "@/lib/dados/conta";
import { lojaEscolhida, lojasQueCuido } from "@/lib/dados/loja-ativa";
import { SeletorLoja } from "@/components/conta/seletor-loja";
import { anunciosDaLoja, contagensDaLoja, statusDaLoja } from "@/lib/dados/anuncios";
import { ultimasMudancas } from "@/lib/dados/historico";
import { fraseHistorico, type LinhaHistorico } from "@/lib/historico";
import { fraseResultado, resultadosDestaques } from "@/lib/dados/destaques";
import type { ResultadoDestaque } from "@/lib/tipos-destaques";
import { LINK_ATENDIMENTO, LINK_LOJA_CATEGORIAS, LINK_PLANOS, linkAdminAnuncio, linkDestacar, linkHistoricoAnuncio } from "@/lib/rotas";
import { edicaoAdmin } from "@/lib/dados/edicao-admin";
import { ehUuid, inteiro, linkAnuncio, preco, tempoRelativo } from "@/lib/formato";
import type { MeuAnuncio } from "@/lib/tipos";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { Vazio } from "@/components/ui/vazio";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { AcoesAnuncio } from "@/components/conta/acoes-anuncio";
import { Aviso } from "@/components/conta/aviso";
import { resumoPlano } from "@/components/conta/resumo-plano";
import { BotaoFixar } from "@/components/vitrine/botao-fixar";
import { meusRecursosVitrine, planosPublicos } from "@/lib/dados/vitrine-completa";
import { minhasSugestoesCategoria } from "@/lib/dados/categorias-ia";
import { textoDisponivelEm } from "@/components/vitrine/regras";

import { ABAS_ANUNCIOS as ABAS, ROTULO_ANUNCIO as ROTULO, RESULTADOS_ANUNCIO, abaDoStatus } from "@/components/conta/situacao-anuncios";
import { FiltroMeusAnuncios } from "@/components/conta/filtro-meus-anuncios";
import { FotoMeuAnuncio } from "@/components/conta/foto-meu-anuncio";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "Meus anúncios" };

export default async function PaginaMeusAnuncios({ searchParams }: { searchParams: Promise<{ pagina?: string; aba?: string | string[]; resultado?: string; anuncio?: string; salvo?: string }> }) {
  const inicio = Date.now();
  const tamanho = 24;
  const sp = await searchParams;
  const pedida = Array.isArray(sp.aba) ? sp.aba[0] : sp.aba;
  const salvo = await statusDaLoja(sp.salvo);
  const aba = ABAS.find((a) => a.chave === pedida) ?? ABAS.find((a) => salvo && salvo !== "excluido" && a.chave === abaDoStatus(salvo)) ?? ABAS[0];
  const pagina = typeof sp.pagina === "string" && /^[1-9]\d{0,7}$/.test(sp.pagina) ? Number(sp.pagina) : 1;
  const [conta, lista, totais, alterado, lojas, lojaAtual] = await Promise.all([
    contaDaLoja(true), anunciosDaLoja(aba.status, pagina, tamanho), contagensDaLoja(), statusDaLoja(sp.anuncio),
    lojasQueCuido(), lojaEscolhida(),
  ]);

  const base = Date.now();
  // P5b-2a: super admin que salvou o anúncio de outra pessoa volta para a ficha do anúncio no painel.
  if (typeof sp.salvo === "string" && ehUuid(sp.salvo) && !salvo && (await edicaoAdmin(sp.salvo))) {
    redirect(`${linkAdminAnuncio(sp.salvo)}?${new URLSearchParams({ ok: "Anúncio salvo. A mudança foi para o histórico." })}`);
  }
  if (!conta) throw new Error("Não foi possível carregar sua conta. Tente novamente.");
  if (!conta.vitrine) {
    return (
      <PaginaConta>
        <TopoConta comLia titulo="Meus anúncios" />
        <Vazio titulo="Você ainda não vende no Mercado da Região" texto="Comece agora: leva poucos minutos.">
          <Botao href="/quero-vender" larguraTotal>Quero vender</Botao>
        </Vazio>
      </PaginaConta>
    );
  }

  // P5b: ajudante não vê Destacar, pagamentos, plano nem Produtos no topo (são do dono).
  const ajudante = conta.ajudante === true;
  const contagem = Object.fromEntries(
    ABAS.map((a) => [a.chave, a.status.reduce((n, status) => n + (totais.get(status) ?? 0), 0)]),
  ) as Record<(typeof ABAS)[number]["chave"], number>;
  const resultado = typeof sp.resultado === "string" && Object.hasOwn(RESULTADOS_ANUNCIO, sp.resultado) ? sp.resultado as keyof typeof RESULTADOS_ANUNCIO : null;
  const aviso = salvo && salvo !== "excluido" ? RESULTADOS_ANUNCIO.salvo : alterado && resultado && (resultado === alterado || (resultado === "restaurado" && alterado !== "excluido")) ? RESULTADOS_ANUNCIO[resultado] : null;
  if (aba.chave === "lixeira" && contagem.lixeira === 0 && resultado === "restaurado" && alterado && alterado !== "excluido") {
    redirect(`/minha-conta/anuncios?aba=${abaDoStatus(alterado)}&resultado=restaurado&anuncio=${sp.anuncio}`);
  }
  const primeiroAnuncio = aba.chave === "todos" && lista.length === 0 && !contagem.todos && !contagem.lixeira;
  const soLixeira = aba.chave === "todos" && lista.length === 0 && !contagem.todos && contagem.lixeira > 0;
  const paginas = Math.max(1, Math.ceil(contagem[aba.chave] / tamanho));
  const destino = (n: number) => `/minha-conta/anuncios?aba=${aba.chave}&pagina=${n}`;
  if (pagina > paginas) redirect(destino(paginas));
  const plano = resumoPlano(conta);
  const loja = conta.vitrine.tipo === "loja" && !ajudante;
  const temAtivo = loja && lista.some((a) => a.status === "ativo");
  const [destaques, recursos, sugestoes, mudancas] = await Promise.all([
    !ajudante && lista.length ? resultadosDestaques() : [],
    temAtivo ? meusRecursosVitrine() : null,
    ajudante ? null : minhasSugestoesCategoria(conta.vitrine.id),
    ultimasMudancas(lista.map((a) => a.id)),
  ]);
  const sugestoesIA = sugestoes?.length ?? 0;
  const podeFixar = !!recursos && recursos.fixados_max !== 0;
  const avisarFixar = temAtivo && !podeFixar && (aba.chave === "ativos" || aba.chave === "todos");
  const disponivelFixar = avisarFixar ? textoDisponivelEm(await planosPublicos(), "fixados") : null;
  const fim = Date.now();
  if (fim - inicio >= 700) console.info("tempo-conta", "anuncios", { baseMs: base - inicio, detalhesMs: fim - base });
  // resultado do destaque mais recente de cada anúncio (ativo ou que já acabou)
  const ultimoDestaque = new Map<string, ResultadoDestaque>();
  for (const d of destaques) {
    if (d.anuncio_id && (d.status === "ativo" || d.status === "encerrado") && !ultimoDestaque.has(d.anuncio_id)) ultimoDestaque.set(d.anuncio_id, d);
  }
  // pedido de destaque esperando pagamento (o mais recente de cada anúncio): botão para continuar
  const pagamentoPendente = new Map<string, ResultadoDestaque>();
  for (const d of destaques) {
    if (d.anuncio_id && d.status === "aguardando_pagamento" && d.pagamento_status === "pendente" && !pagamentoPendente.has(d.anuncio_id)) {
      pagamentoPendente.set(d.anuncio_id, d);
    }
  }

  return (
    <PaginaConta larga>
      <TopoConta comLia titulo="Meus anúncios" texto={plano && !ajudante ? plano.uso : undefined}
        acao={!primeiroAnuncio ? <Botao href="/anunciar?lista=1" icone={<Plus />} tamanho="acao">Novo anúncio</Botao> : undefined} />

      <SeletorLoja lojas={lojas} atual={lojaAtual} voltar="/minha-conta/anuncios" />

      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}

      {sugestoesIA > 0 && (
        <Aviso tipo="info">
          <span>{sugestoesIA === 1 ? "Sugerimos uma categoria melhor para 1 anúncio." : `Sugerimos categorias melhores para ${sugestoesIA} anúncios.`} Confira e confirme.</span>
          <Link href={LINK_LOJA_CATEGORIAS} className="inline-flex min-h-toque w-fit items-center underline underline-offset-4">
            Revisar categorias
          </Link>
        </Aviso>
      )}

      {!conta.podePublicar && ajudante && (
        <Aviso tipo="atencao">A loja está no limite do plano. Para pôr mais anúncios no ar, pause um ou fale com o dono da loja.</Aviso>
      )}
      {!conta.podePublicar && !ajudante && (
        <Aviso tipo="atencao">
          <span>Você está no limite do seu plano. Para pôr mais anúncios no ar, pause um ou troque de plano.</span>
          <Link href="/minha-conta/plano" className="inline-flex min-h-toque w-fit items-center underline underline-offset-4">
            Ver planos
          </Link>
        </Aviso>
      )}

      {!primeiroAnuncio && (
        <>
          <FiltroMeusAnuncios aba={aba.chave} contagem={contagem} />
          <nav aria-label="Situação dos anúncios" className="hidden min-w-0 sm:block">
            <ul className="flex flex-wrap gap-2">
              {ABAS.map((a) => (
                <li key={a.chave}>
                  <Chip href={`/minha-conta/anuncios?aba=${a.chave}`} ativo={a.chave === aba.chave} scroll={false} tamanho="toque">
                    {a.nome}
                    <span className="ml-1 opacity-80">({contagem[a.chave]})</span>
                  </Chip>
                </li>
              ))}
            </ul>
          </nav>
        </>
      )}

      {aba.chave === "lixeira" && <Aviso>As fotos e o histórico ficam guardados. Ao restaurar, anúncios que estavam no ar voltam pausados. Vendas e bloqueios são preservados.</Aviso>}
      <p className="sr-only" aria-live="polite">{lista.length} {lista.length === 1 ? "anúncio" : "anúncios"} em {aba.nome.toLowerCase()}</p>
      {primeiroAnuncio ? (
        <Vazio titulo="Seus anúncios começam aqui" texto="Adicione fotos, preço e localização para vender na região.">
          <Botao href="/anunciar?lista=1" tamanho="acao" larguraTotal icone={<Plus />}>Criar anúncio</Botao>
        </Vazio>
      ) : soLixeira ? (
        <Vazio titulo="Seus anúncios estão na lixeira" texto="Abra a lixeira para escolher o que deseja restaurar.">
          <Botao href="/minha-conta/anuncios?aba=lixeira" variante="secundario" tamanho="toque" larguraTotal>Ver lixeira</Botao>
        </Vazio>
      ) : lista.length === 0 ? (
        <Vazio titulo={aba.chave === "lixeira" ? "Sua lixeira está vazia" : `Nenhum anúncio em "${aba.nome}"`}
          texto={aba.chave === "lixeira" ? "Anúncios movidos para cá poderão ser restaurados." : "Escolha outra situação para encontrar seus anúncios."}>
          <Botao href="/minha-conta/anuncios" variante="secundario" tamanho="toque" larguraTotal>Ver meus anúncios</Botao>
        </Vazio>
      ) : (
        <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 md:gap-4">
          {lista.map((a) => (
            <li key={a.id} className="flex min-w-0">
              <LinhaAnuncio
                anuncio={a}
                destaque={ultimoDestaque.get(a.id)}
                pendente={pagamentoPendente.get(a.id)}
                fixado={loja && a.fixado_na_loja != null}
                mostrarFixar={loja && (podeFixar || a.fixado_na_loja != null)}
                mudanca={mudancas.get(a.id)}
                podeDestacar={!ajudante}
              />
            </li>
          ))}
        </ul>
      )}
      {paginas > 1 && (
        <nav aria-label="Páginas de anúncios" className="flex flex-wrap items-center justify-center gap-2">
          {pagina > 1 && <Botao variante="secundario" tamanho="toque" href={destino(pagina - 1)}>Anterior</Botao>}
          <span className="text-sm">Página {pagina} de {paginas}</span>
          {pagina < paginas && <Botao variante="secundario" tamanho="toque" href={destino(pagina + 1)}>Próxima</Botao>}
        </nav>
      )}
      {avisarFixar && (
        <p className="flex flex-wrap items-center gap-x-2 text-legenda text-texto-suave">
          <Pin className="size-3.5 shrink-0 text-laranja-escuro" aria-hidden />
          <span>Fixar produtos no topo da loja: {disponivelFixar ?? "não faz parte do seu plano agora"}.</span>
          <Link
            href={`${LINK_PLANOS}?origem=vitrine`}
            className="inline-flex min-h-toque items-center font-semibold text-laranja-escuro underline underline-offset-4 focus-visible:outline-3 focus-visible:outline-laranja-escuro"
          >
            Ver os planos
          </Link>
        </p>
      )}
    </PaginaConta>
  );
}

function LinhaAnuncio({
  anuncio: a,
  destaque: d,
  pendente: p,
  fixado = false,
  mostrarFixar = false,
  mudanca,
  podeDestacar = true,
}: {
  anuncio: MeuAnuncio;
  destaque?: ResultadoDestaque;
  pendente?: ResultadoDestaque;
  fixado?: boolean;
  mostrarFixar?: boolean;
  mudanca?: LinhaHistorico;
  podeDestacar?: boolean;
}) {
  const titulo = formatarNome(a.titulo) || "Anúncio sem título";
  const rotulo = ROTULO[a.status];
  const publico = a.status === "ativo" || a.status === "vendido";
  const pago = !!a.pago_ate && new Date(a.pago_ate).getTime() > Date.now();
  const destaque = !!a.destaque_ate && new Date(a.destaque_ate).getTime() > Date.now();
  const quando = tempoRelativo(a.status === "rascunho" ? a.atualizado_em : a.publicado_em ?? a.criado_em);

  const foto = <FotoMeuAnuncio key={a.fotos[0] ?? "sem-foto"} src={a.fotos[0]} />;
  const localEData = [a.cidade && [a.bairro, a.cidade].filter(Boolean).join(", "), quando && (a.status === "rascunho" ? `Salvo ${quando}` : quando)].filter(Boolean).join(" · ");
  const resumo = (
    <>
      {foto}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-lg leading-snug font-bold text-beringela tabular-nums">{preco(a.preco_centavos)}</p>
          <Badge variant={rotulo.cor}>{rotulo.texto}</Badge>
          {a.status === "rascunho" && a.pronto_em && <Badge variant="secondary">Pronto: vai ao ar quando o dono aceitar</Badge>}
          {destaque && <Badge variant="featured">Destaque</Badge>}
          {pago && <Badge variant="secondary">Avulso pago</Badge>}
          {fixado && <Badge variant="default">No topo da loja</Badge>}
        </div>
        <h2 className="text-base leading-snug font-semibold [overflow-wrap:anywhere]">{titulo}</h2>
        {localEData && <p className="text-legenda [overflow-wrap:anywhere] text-texto-suave">{localEData}</p>}
      </div>
    </>
  );

  return (
    <article aria-label={titulo} className="flex w-full min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-2 md:gap-3 md:p-4 @max-3xs/conta:px-1">
      {publico ? (
        <Link href={linkAnuncio(a.id, a.titulo, a.slug)} aria-label={`Ver anúncio ${titulo}`} className="flex gap-2 rounded-campo focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro md:gap-3 @max-2xs/conta:flex-col hover:[&_h2]:underline">
          {resumo}
        </Link>
      ) : (
        <div className="flex gap-3 @max-2xs/conta:flex-col">{resumo}</div>
      )}

      {a.status === "excluido" && <p className="rounded-card bg-fundo p-3 text-sm text-texto-suave">Na lixeira{a.excluido_em ? ` ${tempoRelativo(a.excluido_em)}` : ""}. Antes: {a.status_antes_exclusao ? ROTULO[a.status_antes_exclusao].texto.toLowerCase() : "anúncio"}.</p>}
      {(a.status === "pausado" || a.status === "expirado") && <p className="text-sm text-texto-suave">Fora da busca. Revise os dados antes de reativar.</p>}
      {a.status === "vendido" && <p className="text-sm text-texto-suave">Venda concluída. O contato para este anúncio está encerrado.</p>}
      {(a.status === "em_analise" || (a.status === "pausado" && a.motivo_analise?.startsWith("Recusado:"))) && a.motivo_analise && (
        <Alert variant="warning" role="note">Motivo: {a.motivo_analise}</Alert>
      )}
      {a.status === "congelado" && (
        <Alert variant="destructive" role="note" className="flex flex-col gap-2">
          <p>Este anúncio foi bloqueado pela equipe.{a.motivo_analise ? ` Motivo: ${a.motivo_analise}` : ""}</p>
          <Botao href={LINK_ATENDIMENTO} variante="secundario" tamanho="toque" larguraTotal>Falar com a equipe</Botao>
        </Alert>
      )}

      {a.status !== "rascunho" && (
        <dl className="flex flex-wrap justify-between gap-x-2 gap-y-1">
          <Numero icone={<Eye />} rotulo="visitas" valor={a.visualizacoes} />
          <Numero icone={<MessageCircle />} rotulo="no WhatsApp" valor={a.cliques_whatsapp} />
          <Numero icone={<Heart />} rotulo="favoritos" valor={a.total_favoritos} />
        </dl>
      )}

      {d && (
        <p className="flex items-start gap-2 rounded-card bg-fundo p-2 text-sm">
          <BarChart3 className="mt-0.5 size-4 shrink-0 text-laranja-escuro" aria-hidden />
          <span>
            {d.status === "ativo" ? `${d.tipo_nome}: seu destaque` : `Seu último destaque (${d.tipo_nome})`} teve {fraseResultado(d)}.
          </span>
        </p>
      )}

      {p && a.status === "ativo" && (
        <Alert variant="warning" role="note" className="flex flex-col gap-2">
          <p className="flex items-start gap-2 text-sm font-semibold text-aviso">
            <Clock className="mt-0.5 size-4 shrink-0" aria-hidden />
            Pagamento pendente: {p.tipo_nome} ({preco(p.preco_centavos)})
          </p>
          <Botao href={linkDestacar(a.id, p.id)} variante="secundario" tamanho="toque" className="w-fit max-w-full">
            Continuar o pagamento
          </Botao>
        </Alert>
      )}

      {mudanca && <p className="text-legenda [overflow-wrap:anywhere] text-texto-suave">{fraseHistorico(mudanca)}.</p>}
      <div className="mt-auto border-t border-borda pt-2">
        <AcoesAnuncio
          id={a.id}
          status={a.status}
          titulo={titulo}
          temPagamento={pago || destaque || !!p}
          podeDestacar={podeDestacar}
          historico={mudanca ? linkHistoricoAnuncio(a.id) : undefined}
          maisAcoes={a.status !== "excluido" && mostrarFixar && (a.status === "ativo" || fixado) ? <BotaoFixar vitrineId={a.vitrine_id} anuncioId={a.id} fixado={fixado} comoItemDeMenu /> : undefined}
        />
      </div>
    </article>
  );
}

function Numero({ icone, rotulo, valor }: { icone: React.ReactNode; rotulo: string; valor: number }) {
  return (
    <div className="flex items-center gap-1 text-legenda text-texto-suave">
      <dt className="order-2">{rotulo}</dt>
      <dd className="order-1 flex items-center gap-1 font-semibold text-texto tabular-nums">
        <span className="inline-flex text-laranja-escuro [&>svg]:size-3.5" aria-hidden>
          {icone}
        </span>
        {inteiro(valor)}
      </dd>
    </div>
  );
}
