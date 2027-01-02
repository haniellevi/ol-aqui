import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LinkArea } from "@/components/admin/link-area";
import { Aviso, Cartao, estiloBotaoSec } from "@/components/admin/ui";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Vazio } from "@/components/ui/vazio";
import { inteiro, quando } from "@/lib/admin/formato";
import { DIAS_SEM_RESULTADO, NOME_ACAO, osMaisProximos, quantosNumeros, SITUACAO_ANUNCIO } from "@/lib/premiado/regras";
import type { ResultadoVisto } from "./actions";
import { FormConfirmar, FormEntrega, FormResultado } from "./formularios";
import { dia, endereco, Escolha, Falha, fechamento, Filtro, link, nomeDoPeriodo, SEM_CONTA, type Db, type Regiao } from "./partes";

// Sorteio: do resultado da Loteria Federal à entrega do prêmio. Quem faz a conta do ganhador é o banco
// (admin_premiado_previa); nada aparece no site antes de alguém confirmar aqui.

const PAGINA_DA_CAIXA = "https://loterias.caixa.gov.br/Paginas/Federal.aspx";

type ItemSorteio = { id: string; sabado: string; situacao: string };
type Previa = {
  id: string; regiao_id: string; sabado: string; sexta: string; situacao: "esperando" | "pronto" | "confirmada" | "sem_ganhador";
  procurando: boolean; busca_em: string | null; busca_falhou: boolean;
  resultado: { numero: string; concurso: number; data: string; digitado: boolean; digitado_por: string | null } | null;
  ganhador: { id: string | null; numero: string; nome: string | null; cidade: string | null; acao: string | null; anuncio: string | null; whatsapp_depois: boolean } | null;
  vizinhos: string[] | null; total_numeros: number | null; total_pessoas: number | null;
  confirmado_em: string | null; confirmado_por: string | null; entregue_em: string | null; foto_url: string | null; foto_autorizada: boolean;
};

const hojeEmFortaleza = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Fortaleza" });
/** Dia puro (AAAA-MM-DD) escrito por extenso. */
const porExtenso = (data: string) => dia.format(new Date(`${data}T12:00:00-03:00`));
/** O que a tela mostra do resultado: volta para o banco, que recusa se não for mais este. */
const visto = (r: NonNullable<Previa["resultado"]>): ResultadoVisto => ({ numero: r.numero, concurso: r.concurso, data: r.data });
const concorrendo = (p: Previa) =>
  `${quantosNumeros(p.total_numeros ?? 0)} de ${inteiro(p.total_pessoas ?? 0)} ${p.total_pessoas === 1 ? "pessoa" : "pessoas"}`;

export async function AbaSorteio({ supabase, regioes, regiao, ligado, edicao }: {
  supabase: Db; regioes: Regiao[]; regiao: Regiao; ligado: boolean; edicao: string | null;
}) {
  const aqui = endereco({ aba: "sorteio", regiao: regiao.id });
  const { data, error } = await supabase.rpc("admin_premiado_sorteios", { p_regiao: regiao.id });
  const lista = data as ItemSorteio[] | null;
  const escolhida = edicao
    ? lista?.find((s) => s.id === edicao)
    : lista?.find((s) => s.situacao === "pronto") ?? lista?.find((s) => s.situacao === "esperando") ?? lista?.[0];
  // Período de outra região (trocou só a região no filtro) ou que não existe: volta ao que abre sozinho.
  if (edicao && lista?.length && !escolhida) redirect(aqui);
  const filtro = (
    <Filtro aba="sorteio">
      <Escolha rotulo="Região" name="regiao" valor={regiao.id} opcoes={regioes} />
      {escolhida && <Escolha rotulo="Lista até" name="edicao" valor={escolhida.id}
        opcoes={lista!.map((s) => ({ id: s.id, nome: nomeDoPeriodo(s.sabado) }))} />}
    </Filtro>
  );
  if (error || !lista) return <>{filtro}<Falha href={aqui}>Não foi possível consultar os sorteios.</Falha></>;
  if (!escolhida) return <>
    {filtro}
    <Vazio titulo="Nenhum sorteio ainda" texto="O sorteio aparece aqui quando fechar uma lista que deu algum número.">
      <LinkArea href={endereco({ aba: "periodo", regiao: regiao.id })} className={estiloBotaoSec}>Ver o período atual</LinkArea>
    </Vazio>
  </>;

  const previa = await supabase.rpc("admin_premiado_previa", { p_edicao: escolhida.id });
  if (edicao && previa.error && ["P0002", "55000"].includes(previa.error.code)) redirect(aqui);
  const p = previa.data as Previa | null;
  if (previa.error || !p) return <>{filtro}<Falha href={endereco({ aba: "sorteio", regiao: regiao.id, edicao: escolhida.id })}>Não foi possível consultar este sorteio.</Falha></>;

  const fechado = p.situacao === "confirmada" || p.situacao === "sem_ganhador";
  return <>
    {filtro}
    <Resultado key={`resultado:${p.id}`} p={p} fechado={fechado} />
    {p.resultado && <Ganhador key={`ganhador:${p.id}`} p={p} resultado={p.resultado} fechado={fechado} siteDesligado={ligado ? null : regiao.nome} />}
    {p.situacao === "confirmada" && (
      <Cartao aria-labelledby="entrega">
        <h2 id="entrega" className="text-base font-semibold text-beringela">Entrega do prêmio</h2>
        {p.entregue_em && <p className="text-sm text-texto-suave">{`Marcado como entregue em ${quando(p.entregue_em)}.`}</p>}
        <FormEntrega key={p.id} edicao={p.id} temConta={!!p.ganhador?.id} entregue={p.entregue_em !== null} foto={p.foto_url} autorizada={p.foto_autorizada} />
      </Cartao>
    )}
  </>;
}

function Resultado({ p, fechado }: { p: Previa; fechado: boolean }) {
  const r = p.resultado;
  const sabado = fechamento(p.sabado);
  const demorou = Date.now() - Date.parse(sabado) >= DIAS_SEM_RESULTADO * 86_400_000;
  return (
    <Cartao aria-labelledby="resultado" className="space-y-1">
      <h2 id="resultado" className="text-base font-semibold text-beringela">Resultado da Loteria Federal</h2>
      {r ? <>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-xl font-semibold text-beringela tabular-nums md:text-2xl">{r.numero}</p>
          <Badge variant={r.digitado ? "warning" : "outline"} className="h-auto max-w-full whitespace-normal">
            {r.digitado ? `Digitado por ${r.digitado_por ?? "conta apagada"}` : "Veio da Caixa"}
          </Badge>
        </div>
        <p className="text-sm text-texto-suave">{`Concurso ${r.concurso}, de ${porExtenso(r.data)}. Vale o 1º prêmio, os 5 últimos números.`}</p>
      </> : <>
        <p className="text-sm text-beringela">{`A lista fechou em ${porExtenso(p.sexta)} e está esperando o resultado da Loteria Federal. Vale a primeira extração depois desse dia.`}</p>
        <p className="text-sm text-texto-suave">{`Concorrem ${concorrendo(p)}.`}</p>
        <p className="text-sm text-texto-suave tabular-nums">{p.busca_em ? `Última busca: ${quando(p.busca_em)}.` : "Nenhuma busca foi feita ainda."}</p>
        {!p.procurando ? <Aviso tipo="erro">A busca automática parou para este período. Digite o resultado.</Aviso>
          : p.busca_falhou && <Aviso tipo="erro">A última busca falhou. O sistema tenta de novo a cada 30 minutos. Se o resultado já saiu, digite aqui.</Aviso>}
      </>}
      {!fechado && <>
        <a href={PAGINA_DA_CAIXA} target="_blank" rel="noopener noreferrer" className={`${link} gap-1`}>
          Ver na página da Caixa <ExternalLink className="size-4 shrink-0" aria-hidden /><span className="sr-only"> (nova aba)</span>
        </a>
        <FormResultado edicao={p.id} primeiroDia={p.sabado} hoje={hojeEmFortaleza.format(new Date())}
          aberto={!r && (p.busca_falhou || !p.procurando || demorou)} atual={r && visto(r)} />
      </>}
    </Cartao>
  );
}

const AVISO_ANUNCIO: Record<string, string> = {
  apagado: "O anúncio que deu este número foi apagado. Abra a ficha da pessoa e confira antes de confirmar.",
  bloqueado: "O anúncio que deu este número foi bloqueado. Abra a ficha da pessoa e confira antes de confirmar.",
};
const AVISO_WHATSAPP = "Esta pessoa confirmou o WhatsApp depois que a lista fechou. Abra a ficha dela e confira antes de confirmar.";

function Ganhador({ p, resultado, fechado, siteDesligado }: { p: Previa; resultado: NonNullable<Previa["resultado"]>; fechado: boolean; siteDesligado: string | null }) {
  const g = p.ganhador;
  const vizinhos = p.vizinhos ?? [];
  // Só avisam: não mudam quem ganha nem impedem de confirmar.
  const avisos = fechado || !g ? [] : [g.anuncio && AVISO_ANUNCIO[g.anuncio], g.whatsapp_depois && AVISO_WHATSAPP].filter((a): a is string => !!a);
  const quem = p.confirmado_por ? ` por ${p.confirmado_por}` : "";
  return (
    <Cartao aria-labelledby="ganhador" className="space-y-2">
      <div>
        <h2 id="ganhador" className="text-base font-semibold text-beringela">Ganhador</h2>
        {fechado && <p className="text-sm text-texto-suave tabular-nums">{`${g ? "Confirmado" : "Encerrado sem ganhador"}${quem} em ${quando(p.confirmado_em)}.`}</p>}
      </div>
      {g ? <>
        <div>
          <p className="text-lg font-semibold text-beringela">{g.nome ?? (g.id ? "Sem nome" : SEM_CONTA)}</p>
          {g.id ? <Link href={`/admin/usuarios/${g.id}`} prefetch={false} className={link}>Ver contato</Link>
            : g.nome && <p className="text-sm text-texto-suave">{SEM_CONTA}</p>}
        </div>
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm @max-3xs/painel:block">
          <dt className="text-texto-suave">Número</dt><dd className="font-semibold text-beringela tabular-nums">{g.numero}</dd>
          {g.cidade && <><dt className="text-texto-suave">Cidade</dt><dd className="text-beringela">{g.cidade}</dd></>}
          <dt className="text-texto-suave">Como ganhou</dt>
          <dd className="text-beringela">{[NOME_ACAO[g.acao as keyof typeof NOME_ACAO] ?? "Outra ação", g.anuncio && SITUACAO_ANUNCIO[g.anuncio]].filter(Boolean).join(" · ")}</dd>
          <dt className="text-texto-suave">{fechado ? "Concorreram" : "Concorrem"}</dt><dd className="text-beringela tabular-nums">{concorrendo(p)}</dd>
        </dl>
        {vizinhos.length > 0 && <div className="text-sm">
          <h3 className="text-texto-suave">{osMaisProximos(vizinhos.length).replace(/^o/, "O")}</h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-beringela tabular-nums">{vizinhos.map((n) => <li key={n}>{n}</li>)}</ul>
        </div>}
      </> : <p className="text-sm text-beringela">{fechado ? "Ninguém concorria neste período." : "Ninguém concorre neste período. Encerre para mostrar o resultado sem ganhador."}</p>}
      {siteDesligado && <p className="text-sm text-texto-suave">{`O Mercado Premiado está desligado em ${siteDesligado}: o site só mostra o resultado quando ele for ligado.`}</p>}
      {avisos.map((a) => <Alert key={a} variant="warning" role="status">{a}</Alert>)}
      <FormConfirmar key={p.id} edicao={p.id} numero={g?.numero ?? null} resultado={visto(resultado)} aberto={!fechado} />
    </Cartao>
  );
}
