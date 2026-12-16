// app/radar/page.tsx
// Server Component: busca os pedidos e decide, NO SERVIDOR, o que o usuário pode ver.
// Quem não tem acesso ao Radar nunca recebe detalhes nem nome do comprador no HTML.
// Preços dos planos vêm da tabela `planos` (editável no painel), nunca do código.
import { formatarNome } from "@/lib/formatar-nome";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { garantirPerfil } from "@/lib/perfil";
import { listarCategorias } from "@/lib/dados/categorias";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { acessoRadar, meusPedidos, minhasPropostas, planosComRadar } from "@/lib/dados/radar";
import { linkPedirRadar } from "@/lib/rotas";
import { Botao } from "@/components/ui/botao";
import { Archive, ChevronLeft } from "lucide-react";
import { RadarDeNegocios, type PedidoRadar } from "@/components/radar/radar-de-negocios";
import { AbasRadar, CabecalhoRadar, type AbaRadar } from "@/components/radar/abas-radar";
import { ExplicacaoRadar } from "@/components/radar/explicacao-radar";
import { ListaMeusPedidos, ListaMinhasPropostas } from "@/components/radar/listas-radar";
import { linkVerificarParaRadar } from "@/components/radar/util";

export const metadata = {
  title: "Radar de Negócios",
  description: "Peça o que você procura e as lojas da região mandam ofertas.",
};

const POR_PAGINA = 40;
const PAGINA_MAXIMA = 25001;

type LinhaFeed = {
  id: string;
  titulo: string;
  detalhes: string | null;
  preco_min_centavos: number | null;
  preco_max_centavos: number | null;
  categoria_nome: string | null;
  cidade: string;
  urgencia: PedidoRadar["urgencia"];
  total_propostas: number;
  max_propostas: number;
  modo_contato: PedidoRadar["modoContato"];
  propostas_ate: string | null;
  criado_em: string;
  comprador_certificado: boolean;
  comprador_primeiro_nome: string | null;
  ja_propus: boolean;
  sou_comprador: boolean;
  area_texto: string | null;
  visibilidade: PedidoRadar["visibilidade"];
  pode_propor?: boolean;
};

type ParametrosRadar = Promise<{ aba?: string; q?: string; nicho?: string; pagina?: string; arquivo?: string; "como-funciona"?: string }>;

export default async function RadarPage({ searchParams }: { searchParams: ParametrosRadar }) {
  const [{ aba, q, nicho, pagina, arquivo, "como-funciona": comoFunciona }, { userId }] = await Promise.all([searchParams, auth()]);
  const textoBusca = typeof q === "string" ? q : null;

  // A ajuda também fica disponível para quem já entrou.
  if (!userId || comoFunciona === "1") return <ExplicacaoRadar textoBusca={textoBusca} visitante={!userId} />;

  await garantirPerfil();
  const conta = await meuPerfilEVitrine();
  if (!conta) throw new Error("Não foi possível carregar sua conta. Tente novamente.");
  const vende = Boolean(conta.vitrine);

  // Quem vende vê os pedidos da região e as propostas que mandou; todos veem os próprios pedidos.
  const abas: AbaRadar[] = vende ? ["regiao", "meus", "propostas"] : ["meus", "regiao"];
  const atual: AbaRadar = abas.includes(aba as AbaRadar) ? (aba as AbaRadar) : vende ? "regiao" : "meus";
  const linkPedir = linkPedirRadar(textoBusca);
  const navAbas = <AbasRadar atual={atual} abas={abas} />;

  if (atual === "meus") {
    const arquivados = arquivo === "1";
    const pedidos = await meusPedidos(arquivados);
    return (
      <Moldura abas={navAbas}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {arquivados ? (
            <>
              <Botao href="/radar?aba=meus" variante="texto" tamanho="toque" icone={<ChevronLeft />} className="max-w-full px-2">Voltar aos pedidos</Botao>
              <h2 className="text-lg font-semibold text-beringela">Arquivados</h2>
            </>
          ) : (
            <Botao href="/radar?aba=meus&arquivo=1" variante="texto" tamanho="toque" icone={<Archive />} className="max-w-full px-2">Arquivados</Botao>
          )}
          {!arquivados && pedidos.length > 0 && (
            <Botao href={linkPedir} tamanho="acao" className="max-w-full px-3">Novo pedido</Botao>
          )}
        </div>
        <ListaMeusPedidos pedidos={pedidos} linkPedir={linkPedir} arquivados={arquivados} />
      </Moldura>
    );
  }

  if (atual === "propostas") {
    const propostas = await minhasPropostas();
    return (
      <Moldura abas={navAbas}>
        <ListaMinhasPropostas propostas={propostas} />
      </Moldura>
    );
  }

  // Aba "Pedidos na região".
  const [supabase, { temAcesso, restantes }, planos, categorias] = await Promise.all([createClient(), acessoRadar(), planosComRadar(), listarCategorias("menu")]);
  const categoria = categorias.flatMap((c) => [c, ...c.filhas]).find((c) => c.id === nicho);
  let filtro = "todas";
  if (categoria) filtro = "categoria";
  else if (nicho === "sem_categoria" || (nicho === "meu_nicho" && vende)) filtro = nicho;
  const nichoAtivo = categoria?.id ?? filtro;
  const numeroPagina = typeof pagina === "string" ? Number(pagina) : 1;
  const atualPagina = Number.isSafeInteger(numeroPagina) && numeroPagina >= 1 && numeroPagina <= PAGINA_MAXIMA ? numeroPagina : 1;

  const { data, error } = await supabase.rpc("radar_feed_regional", {
    p_filtro: filtro,
    p_categoria_id: categoria?.id ?? null,
    p_limite: POR_PAGINA + 1,
    p_deslocamento: (atualPagina - 1) * POR_PAGINA,
  });
  if (error) throw new Error("Não foi possível carregar os pedidos da região.");

  const linhas = (data ?? []) as LinhaFeed[];
  const pedidos: PedidoRadar[] = linhas.slice(0, POR_PAGINA).map((p) => ({
    id: p.id,
    titulo: p.titulo,
    cidade: p.cidade,
    urgencia: p.urgencia,
    precoMinCentavos: p.preco_min_centavos,
    precoMaxCentavos: p.preco_max_centavos,
    categoriaNome: p.categoria_nome,
    totalPropostas: p.total_propostas,
    maxPropostas: p.max_propostas,
    modoContato: p.modo_contato,
    propostasAte: p.propostas_ate,
    criadoEm: p.criado_em,
    compradorCertificado: p.comprador_certificado,
    jaPropus: p.ja_propus,
    souComprador: p.sou_comprador,
    areaTexto: p.area_texto,
    visibilidade: p.visibilidade,
    podeProporAqui: typeof p.pode_propor === "boolean" ? p.pode_propor : undefined,
    // Bloqueio real: o banco já devolve null para quem não tem acesso; aqui reforçamos.
    // pedido "Todo mundo" mostra os detalhes a qualquer pessoa da região (o nome do comprador, não)
    detalhes: temAcesso || p.sou_comprador || p.visibilidade === "todos" ? p.detalhes : null,
    compradorNome: temAcesso ? formatarNome(p.comprador_primeiro_nome) || null : null,
  }));

  function linkPagina(n: number) {
    const parametros = new URLSearchParams({ aba: "regiao", nicho: nichoAtivo });
    if (textoBusca) parametros.set("q", textoBusca);
    if (n > 1) parametros.set("pagina", String(n));
    return `/radar?${parametros}`;
  }

  return (
    <RadarDeNegocios
      pedidos={pedidos}
      categorias={categorias}
      nicho={nichoAtivo}
      vende={vende}
      textoBusca={textoBusca}
      pagina={atualPagina}
      anterior={atualPagina > 1 ? linkPagina(atualPagina - 1) : undefined}
      proxima={linhas.length > POR_PAGINA && atualPagina < PAGINA_MAXIMA ? linkPagina(atualPagina + 1) : undefined}
      temAcesso={temAcesso}
      propostasRestantes={temAcesso ? restantes : 0}
      emTeste={conta.plano?.e_teste === true}
      planos={planos.map((p) => ({ codigo: p.codigo, nome: p.nome, preco_centavos: p.preco_centavos, periodo_dias: p.periodo_dias }))}
      abas={navAbas}
      linkVerificar={linkVerificarParaRadar(conta, temAcesso)}
    />
  );
}

function Moldura({ abas, children }: { abas: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-3xl pb-3">
      <CabecalhoRadar abas={abas} />
      <div className="flex flex-col gap-2 px-4 pt-2 md:gap-3 md:pt-3">{children}</div>
    </main>
  );
}
