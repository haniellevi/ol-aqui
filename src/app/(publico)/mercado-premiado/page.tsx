/* eslint-disable @next/next/no-img-element -- foto do prêmio no Storage; img simples é leve no 3G */
import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, ListChecks, Ticket, Trophy } from "lucide-react";
import { Aviso } from "@/components/conta/aviso";
import { Markdown } from "@/components/paginas/markdown";
import { Simulador } from "@/components/premiado/simulador";
import { EsperandoResultado, UltimoSorteio } from "@/components/premiado/ultimo-sorteio";
import { Botao } from "@/components/ui/botao";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableRowHead } from "@/components/ui/table";
import { Vazio } from "@/components/ui/vazio";
import { Voltar } from "@/components/ui/voltar";
import { ajudaCompleta, configsPublicas } from "@/lib/dados/paginas";
import type { ResumoPremiado } from "@/lib/dados/premiado";
import { programaPremiado } from "@/lib/dados/programa-premiado";
import { linkLoja } from "@/lib/formato";
import { ASSUNTO_PREMIADO, quantosNumeros, ultimoDiaDaLista } from "@/lib/premiado/regras";
import { ACAO_DO_AMIGO, CHAVES_TABELA, montarTabela, type TabelaPremiada } from "@/lib/premiado/tabela";
import { LINK_NUMEROS, LINK_PREMIADO, LINK_REGULAMENTO } from "@/lib/rotas";
import type { AjudaPergunta } from "@/lib/tipos-paginas";

// Página pública do Mercado Premiado. Desligado na região, só diz isso: robôs e convites antigos ainda chegam aqui.

const cartao = "flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 md:p-4";
const tituloSecao = "text-lg font-semibold text-beringela";
const PASSOS = [
  { icone: ListChecks, titulo: "Faça algo no site", texto: "Cada ação da tabela dá números da sorte." },
  { icone: Ticket, titulo: "Junte números", texto: "Eles valem para o sorteio desta lista." },
  { icone: Trophy, titulo: "Confira o resultado", texto: "Vence o número mais perto do resultado da Loteria Federal." },
];

export async function generateMetadata(): Promise<Metadata> {
  const { situacao } = await programaPremiado();
  return {
    title: "Mercado Premiado",
    description: "Junte números da sorte usando o Mercado da Região e concorra ao prêmio do mês na sua região.",
    alternates: { canonical: LINK_PREMIADO },
    // Falha passageira não tira a página da busca. A prévia também é "desligado".
    ...(situacao === "desligado" ? { robots: { index: false } } : {}),
  };
}

export default async function PaginaPremiado({ searchParams }: { searchParams: Promise<{ convite?: string | string[] }> }) {
  const [{ situacao, regiao, resumo, logado, previa }, { convite }] = await Promise.all([programaPremiado(), searchParams]);
  const lugar = regiao?.nome ?? "sua região";
  const convidado = convite === "1";
  const deNovo = convidado ? `${LINK_PREMIADO}?convite=1` : LINK_PREMIADO;

  if (situacao === "falha") {
    return (
      <Moldura>
        <Vazio titulo="Não conseguimos carregar o Mercado Premiado" texto="Confira sua internet e tente de novo.">
          <Botao href={deNovo} tamanho="acao" larguraTotal>Tentar de novo</Botao>
        </Vazio>
      </Moldura>
    );
  }
  if (situacao === "desligado" && !previa) {
    return (
      <Moldura>
        <Vazio icone={<Ticket />} titulo={`O Mercado Premiado não está aberto em ${lugar} agora.`}>
          <Botao href="/" variante="secundario" tamanho="toque">Ver anúncios</Botao>
        </Vazio>
      </Moldura>
    );
  }

  const [ajustes, ajuda] = await Promise.all([configsPublicas(CHAVES_TABELA, regiao?.id ?? null), ajudaCompleta()]);
  const tabela = montarTabela(ajustes);
  const duvidas = ajuda.categorias.some((c) => c.slug === ASSUNTO_PREMIADO) ? ajuda.perguntas.filter((p) => p.categoria === ASSUNTO_PREMIADO) : [];

  return (
    <Moldura lugar={lugar}>
      {previa && <Aviso tipo="atencao">Prévia: só a equipe vê esta página. O Mercado Premiado está desligado em {lugar}.</Aviso>}
      {!logado && convidado && <p className="rounded-card bg-selecao p-3 text-base font-semibold text-beringela">{fraseDoConvite(tabela)}</p>}
      <Premio resumo={resumo} />
      {previa ? <Botao tamanho="acao" larguraTotal disabled>Participar</Botao>
        : logado ? <Botao href={LINK_NUMEROS} tamanho="acao" larguraTotal>Ver meus números</Botao>
          : <Botao href={`/entrar?redirect_url=${encodeURIComponent(LINK_NUMEROS)}`} tamanho="acao" larguraTotal>Participar</Botao>}

      <section aria-labelledby="titulo-passos" className={cartao}>
        <h2 id="titulo-passos" className={tituloSecao}>Como funciona</h2>
        <ol className="flex flex-col gap-2">
          {PASSOS.map(({ icone: Icone, titulo, texto }) => (
            <li key={titulo} className="flex items-start gap-3">
              <Icone className="mt-0.5 size-6 shrink-0 text-laranja-escuro" aria-hidden />
              <p className="min-w-0 text-base"><strong className="block font-semibold">{titulo}</strong>{texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <OQueDaNumeros tabela={tabela} deNovo={deNovo} />
      <Simulador />
      {resumo?.esperando && <EsperandoResultado fechouEm={resumo.esperando} />}
      {resumo?.ultimo && <UltimoSorteio ultimo={resumo.ultimo} />}
      {duvidas.length > 0 && <Duvidas perguntas={duvidas} />}
      <Botao href={LINK_REGULAMENTO} variante="texto" tamanho="toque">Ler o regulamento</Botao>
    </Moldura>
  );
}

function Moldura({ lugar, children }: { lugar?: string; children: React.ReactNode }) {
  return (
    <main className="@container/conta mx-auto flex w-full max-w-xl flex-col gap-2 px-4 py-2 [overflow-wrap:anywhere] md:gap-4 md:py-5">
      <header className="flex flex-col">
        <div className="flex items-center gap-2">
          <Voltar compacto />
          <h1 className="min-w-0 text-titulo font-semibold text-beringela">Mercado Premiado</h1>
        </div>
        {lugar && <p className="text-base text-texto-suave">Junte números da sorte e concorra ao prêmio do mês em {lugar}.</p>}
      </header>
      {children}
    </main>
  );
}

function fraseDoConvite(tabela: TabelaPremiada | null) {
  if (!tabela?.indicado) return "Seu amigo te convidou. Crie a conta e confirme o WhatsApp para participar.";
  return `Seu amigo te convidou. Crie a conta, confirme o WhatsApp e ganhe ${quantosNumeros(tabela.indicado)}${tabela.exigeAcao ? ` quando ${ACAO_DO_AMIGO}` : ""}.`;
}

/** Sem `resumo` é a prévia da equipe: com o programa desligado, o banco não conta o prêmio nem a data. */
function Premio({ resumo }: { resumo: ResumoPremiado | null }) {
  const premio = resumo?.premio;
  return (
    <section aria-labelledby="titulo-premio" className={cartao}>
      <h2 id="titulo-premio" className={tituloSecao}>Prêmio do mês</h2>
      {premio ? (
        <div className="flex flex-wrap items-center gap-3">
          {premio.foto && <img src={premio.foto} alt={`Foto do prêmio: ${premio.titulo}`} width={96} height={96} className="size-24 shrink-0 rounded-card object-cover" />}
          <div className="min-w-0 flex-1 basis-40 text-base">
            <p className="font-semibold">{premio.titulo}</p>
            {premio.texto && <p>{premio.texto}</p>}
            {premio.loja && (
              <Link href={linkLoja(premio.loja.slug)} prefetch={false} className="inline-flex min-h-toque min-w-toque items-center font-semibold text-laranja-escuro underline underline-offset-4">
                {premio.loja.nome}
              </Link>
            )}
          </div>
        </div>
      ) : <p className="text-base">{resumo ? "O prêmio deste mês ainda não foi divulgado." : "O prêmio e o dia em que a lista fecha aparecem aqui quando o programa for ligado."}</p>}
      {resumo?.fechaEm && <p className="text-base">A lista fecha <strong className="font-semibold">{ultimoDiaDaLista(resumo.fechaEm)}</strong>.</p>}
    </section>
  );
}

function OQueDaNumeros({ tabela, deNovo }: { tabela: TabelaPremiada | null; deNovo: string }) {
  return (
    <section id="tabela" aria-labelledby="titulo-tabela" className={`${cartao} scroll-mt-20`}>
      <h2 id="titulo-tabela" className={tituloSecao}>O que dá números</h2>
      {!tabela ? (
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 basis-40 text-base">Não conseguimos carregar a tabela agora.</p>
          <Botao href={deNovo} variante="secundario" tamanho="toque">Tentar de novo</Botao>
        </div>
      ) : tabela.linhas.length === 0 ? <p className="text-base">Nenhuma ação está dando números agora.</p> : (
        <Table aria-labelledby="titulo-tabela">
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="px-0">Ação</TableHead>
              <TableHead scope="col" className="w-px pr-0 pl-1 text-right">Números</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tabela.linhas.map((l) => (
              <TableRow key={l.acao}>
                <TableRowHead className="px-0">
                  {l.texto}
                  <span className="block text-sm font-normal text-texto-suave">{l.condicao}</span>
                </TableRowHead>
                <TableCell className="pr-0 pl-1 text-right font-semibold text-beringela">{l.quantidade.toLocaleString("pt-BR")}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="text-sm text-texto-suave">
        Só concorre quem confirmou o WhatsApp.
        {!!tabela?.limite && ` Cada pessoa pode ter até ${quantosNumeros(tabela.limite)} por lista.`}
      </p>
    </section>
  );
}

function Duvidas({ perguntas }: { perguntas: AjudaPergunta[] }) {
  return (
    <section aria-labelledby="titulo-duvidas" className={`${cartao} gap-0 pb-1`}>
      <h2 id="titulo-duvidas" className={tituloSecao}>Dúvidas</h2>
      <div className="divide-y divide-borda">
        {perguntas.map((p) => (
          <details key={p.id} className="group">
            <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 py-1 text-base font-semibold focus-visible:outline-3 focus-visible:outline-laranja-escuro [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">{p.pergunta}</span>
              <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
            </summary>
            <div className="pb-3"><Markdown texto={p.resposta} prefixo={`duvida-${p.id}-`} /></div>
          </details>
        ))}
      </div>
    </section>
  );
}
