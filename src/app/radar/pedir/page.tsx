import { nomeCaminho, percorrer, semAcento } from "@/lib/categorias-arvore";
import { tentativaAssistente } from "@/lib/assistente";
// /radar/pedir: o comprador diz o que procura. Prazos e limites vêm do painel (configuracoes).
// O celular confirmado vem do Clerk: sincronizamos antes de mostrar o formulário.
// Enquanto o painel não exige o código (radar.exigir_celular_confirmado = false), quem não
// confirmou digita o WhatsApp no próprio formulário.
// Sem login a pessoa também escreve o pedido (região do visitante, sem IA); no fim o formulário
// guarda o rascunho e manda entrar. Volta por ?retomar=1 já no resumo (src/lib/rascunho-radar.ts).
import { auth, currentUser } from "@clerk/nextjs/server";
import { Smartphone } from "lucide-react";
import { garantirPerfil, sincronizarPerfil } from "@/lib/perfil";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { listarCategorias } from "@/lib/dados/categorias";
import { listarCidades, regiaoAtual } from "@/lib/dados/regiao";
import { exigeCelularConfirmado, regrasRadar } from "@/lib/dados/radar";
import { telefone } from "@/lib/formato";
import { LINK_RADAR } from "@/lib/rotas";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { FormPedido } from "@/components/radar/form-pedido";
import { estadoRadarIA } from "@/lib/radar-ia/uso";
import { TaskFrame } from "@/components/ui/task-frame";
import { AvisoTermos } from "@/components/paginas/aviso-termos";
import { Alert } from "@/components/ui/alert";
import { dddDaRegiao } from "@/lib/telefone-regiao";

export const metadata = { title: "Estou procurando…" };

export default async function PedirRadarPage({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string; categoria_id?: string; cidade?: string; preco_min?: string; preco_max?: string; detalhes?: string; cidades?: string; quem?: string; retomar?: string; assistente?: string }> }) {
  const params = await searchParams;
  const assistente = tentativaAssistente(params.assistente);
  const retorno = new URLSearchParams();
  for (const [chave, valor] of Object.entries(params)) if (typeof valor === "string") retorno.set(chave, valor);
  const confirmar = `/confirmar-celular?destino=${encodeURIComponent(`/radar/pedir?${retorno}`)}`;
  const textoParametro = (v: unknown, max = 120) => typeof v === "string" ? v.slice(0, max) : "";
  const { userId } = await auth();
  const filtros = {
    texto: textoParametro(params.q),
    categoriaSlug: textoParametro(params.categoria),
    categoriaId: textoParametro(params.categoria_id, 36),
    detalhes: textoParametro(params.detalhes, 1000),
    cidadesIds: textoParametro(params.cidades, 20 * 37).split(",").slice(0, 20),
    visibilidade: params.quem === "todos" ? ("todos" as const) : ("lojas" as const),
    cidadeBusca: textoParametro(params.cidade),
    precoMin: textoParametro(params.preco_min),
    precoMax: textoParametro(params.preco_max),
  };

  if (!userId) {
    const regiao = await regiaoAtual();
    return (
      <Moldura>
        {regiao ? <Formulario microrregiaoId={regiao.id} assistente={assistente} {...filtros} pedirWhatsapp={false} whatsappInicial="" anonimo /> : <ErroConta />}
      </Moldura>
    );
  }

  await garantirPerfil();
  const u = await currentUser();
  if (!u) throw new Error("Não foi possível confirmar sua sessão.");
  await sincronizarPerfil(u);
  const conta = await meuPerfilEVitrine();
  const confirmado = !!conta?.perfil.whatsapp && !!conta.perfil.whatsapp_verificado_em;
  const exigeCodigo = conta && !confirmado ? await exigeCelularConfirmado(conta.perfil.microrregiao_id) : false;

  return (
    <Moldura>
      {!conta ? (
        <ErroConta />
      ) : exigeCodigo ? (
        <Vazio
          tamanho="grande"
          icone={<Smartphone />}
          titulo="Confirme seu celular primeiro"
          texto="As lojas falam com você pelo WhatsApp. Para pedir no Radar, seu celular precisa estar confirmado."
        >
          <Botao href={confirmar} larguraTotal tamanho="grande">
            Confirmar meu celular
          </Botao>
          <Botao href={LINK_RADAR} variante="texto" tamanho="grande">
            Voltar ao Radar
          </Botao>
        </Vazio>
      ) : (
        <Formulario
          dono={userId}
          assistente={assistente}
          confirmar={confirmar}
          microrregiaoId={conta.perfil.microrregiao_id}
          {...filtros}
          pedirWhatsapp={!confirmado}
          whatsappInicial={conta.perfil.whatsapp ? telefone(conta.perfil.whatsapp) : ""}
          retomar={params.retomar === "1"}
        />
      )}
    </Moldura>
  );
}

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <TaskFrame><AvisoTermos />{children}</TaskFrame>
  );
}

function ErroConta() {
  return (
    <Vazio tamanho="grande" titulo="Algo deu errado" texto="Não conseguimos abrir sua conta agora. Tente de novo.">
      <Botao href="/radar/pedir" larguraTotal tamanho="grande">
        Tentar de novo
      </Botao>
      <Botao href={LINK_RADAR} variante="secundario" tamanho="grande">Voltar ao Radar</Botao>
    </Vazio>
  );
}

async function Formulario({
  dono, assistente, confirmar,
  microrregiaoId,
  texto,
  categoriaSlug, categoriaId, detalhes, cidadesIds, visibilidade, cidadeBusca, precoMin, precoMax,
  pedirWhatsapp,
  whatsappInicial,
  anonimo = false,
  retomar = false,
}: {
  dono?: string; assistente?: string; confirmar?: string;
  microrregiaoId: string;
  texto: string;
  categoriaSlug: string; categoriaId: string; detalhes: string; cidadesIds: string[]; visibilidade: "lojas" | "todos";
  cidadeBusca: string; precoMin: string; precoMax: string;
  pedirWhatsapp: boolean;
  whatsappInicial: string;
  /** Sem login: escreve o pedido e entra no fim. */
  anonimo?: boolean;
  /** Voltou do login: abre o rascunho guardado no aparelho. */
  retomar?: boolean;
}) {
  const [categorias, cidades, regras, regiao, ia, ddd] = await Promise.all([
    listarCategorias(), listarCidades(microrregiaoId), regrasRadar(microrregiaoId), regiaoAtual(),
    estadoRadarIA(), dddDaRegiao(microrregiaoId),
  ]);
  const opcoes = percorrer(categorias).map(({ no }) => no);
  // Rótulos repetidos precisam do grupo para a pessoa distinguir as sugestões.
  const ocorrencias = new Map<string, number>();
  for (const { nome } of opcoes) ocorrencias.set(nome, (ocorrencias.get(nome) ?? 0) + 1);
  const geral = opcoes.find((c) => c.slug === "diversos");
  const categoriaInicial = opcoes.find((c) => c.id === categoriaId) ?? opcoes.find((c) => c.slug === categoriaSlug);
  const cidadesIniciais = [...new Set(cidadesIds.filter((id) => cidades.some((c) => c.id === id)))];
  const daBusca = cidadeBusca && cidades.find((c) => semAcento(c.nome) === semAcento(cidadeBusca));
  if (!cidadesIniciais.length && daBusca) cidadesIniciais.push(daBusca.id);
  const cidadeEscolhida = cidadeBusca || regiao?.cidade;
  const cidadeFora = !cidadesIniciais.length && (!!cidadesIds.some(Boolean) ||
    (!!cidadeEscolhida && !cidades.some((c) => semAcento(c.nome) === semAcento(cidadeEscolhida))));
  return (
    <>
      {cidadeFora && <Alert variant="warning" role="status" className="text-facil">A cidade não está disponível nesta região. Confira a área do pedido no próximo passo.</Alert>}
      <FormPedido
        dono={dono}
        assistente={assistente}
        confirmar={confirmar}
        ddd={ddd}
        textoInicial={texto.slice(0, 120)}
        categorias={categorias.map((c) => ({
          id: c.id, nome: c.nome, slug: c.slug,
          filhas: percorrer(c.filhas).map(({ no, caminho }) => ({
            id: no.id, slug: no.slug, agrupa: !!no.filhas?.length,
            nome: nomeCaminho(ocorrencias.get(no.nome) === 1 ? caminho : [c, ...caminho]),
          })),
        }))}
        geral={geral && { id: geral.id, nome: geral.nome }}
        categoriaInicial={categoriaInicial?.id ?? null}
        precoMinInicial={precoMin}
        precoMaxInicial={precoMax}
        detalhesInicial={detalhes}
        visibilidadeInicial={visibilidade}
        cidadesIniciais={cidadesIniciais.length > 0 ? cidadesIniciais : undefined}
        cidades={cidades.map((c) => ({ id: c.id, nome: c.nome }))}
        regras={regras}
        pedirWhatsapp={pedirWhatsapp}
        whatsappInicial={whatsappInicial}
        iaNoPedido={!anonimo && (ia.perguntas || ia.parecidos)}
        anonimo={anonimo}
        retomar={retomar}
      />
    </>
  );
}
