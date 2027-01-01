import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { LinkArea } from "@/components/admin/link-area";
import { exigirAdmin } from "@/lib/admin/auth";
import { quando } from "@/lib/admin/formato";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { linkDocumentoLegal } from "@/lib/rotas";
import {
  NOME_DOCUMENTO,
  type AjudaCategoria,
  type AjudaPergunta,
  type BlocoHome,
  type DocumentoLegal,
  type TipoDocumento,
} from "@/lib/tipos-paginas";
import { FormBloco, FormCategoria, FormPergunta, MoverBloco } from "./forms";
import { MarcarRevisado, PublicarDocumento } from "./publicar-documento";
import { Badge } from "@/components/ui/badge";
import { Vazio } from "@/components/ui/vazio";

export const metadata = { title: "Textos e início" };

const ABAS = [
  { id: "ajuda", nome: "Ajuda" },
  { id: "termos", nome: "Termos e privacidade" },
  { id: "inicio", nome: "Início" },
] as const;
type Aba = (typeof ABAS)[number]["id"];
const DOCUMENTOS: TipoDocumento[] = ["termos", "privacidade", "premiado"];
type Db = Awaited<ReturnType<typeof exigirAdmin>>["supabase"];

const navegacao = "flex flex-wrap gap-2 md:max-w-xl";
const atalho = "inline-flex min-h-toque min-w-toque max-w-full flex-auto items-center justify-center rounded-campo border border-borda bg-cartao px-2 py-1 text-center text-sm font-semibold text-beringela aria-[current=page]:border-laranja-escuro aria-[current=page]:bg-selecao";
const link = "inline-flex min-h-toque min-w-toque items-center text-sm font-semibold text-laranja-escuro underline";
const abrir = "flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo py-1 text-sm font-semibold text-beringela hover:bg-selecao [[open]>&>svg]:rotate-180 [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0" />;

function Falha({ href }: { href: string }) {
  return <Aviso tipo="erro">
    Não foi possível abrir esta seção.
    <LinkArea className={link} href={href}>Tentar novamente</LinkArea>
  </Aviso>;
}

export default async function TextosPage({ searchParams }: { searchParams: Promise<{ aba?: string; doc?: string }> }) {
  const { supabase } = await exigirAdmin();
  const sp = await searchParams;
  const aba: Aba = ABAS.find((a) => a.id === sp.aba)?.id ?? "ajuda";

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <Titulo>Textos e início</Titulo>
      <nav aria-label="Seções de textos" className={navegacao}>
        {ABAS.map((a) => (
          <LinkArea key={a.id} href={`/admin/textos?aba=${a.id}`} aria-current={a.id === aba ? "page" : undefined} className={atalho}>
            {a.nome}
          </LinkArea>
        ))}
      </nav>

      {aba === "ajuda" && <AbaAjuda supabase={supabase} />}
      {aba === "termos" && <AbaTermos supabase={supabase} tipo={DOCUMENTOS.find((d) => d === sp.doc) ?? "termos"} />}
      {aba === "inicio" && <AbaInicio supabase={supabase} />}
    </div>
  );
}

async function AbaAjuda({ supabase }: { supabase: Db }) {
  const [cats, pergs] = await Promise.all([
    supabase.from("ajuda_categorias").select("slug, nome, descricao, ordem, ativa").order("ordem").order("nome"),
    supabase.from("ajuda_perguntas").select("id, categoria, pergunta, resposta, ordem, ativo").order("ordem").order("pergunta"),
  ]);
  if (cats.error || pergs.error) return <Falha href="/admin/textos?aba=ajuda" />;
  const categorias = (cats.data ?? []) as AjudaCategoria[];
  const perguntas = (pergs.data ?? []) as AjudaPergunta[];

  return (
    <>
      <Cartao className="flex flex-wrap gap-2 px-2 py-1">
        {categorias.length > 0 && (
          <details className="min-w-0 grow basis-32 open:basis-full">
            <summary className={abrir}>Nova pergunta{seta}</summary>
            <FormPergunta categorias={categorias} />
          </details>
        )}
        <details className="min-w-0 grow basis-32 open:basis-full">
          <summary className={abrir}>Novo assunto{seta}</summary>
          <FormCategoria />
        </details>
      </Cartao>

      {categorias.length ? (
        <Cartao aria-label="Assuntos da Ajuda" className="divide-y divide-borda px-2 py-0">
          {categorias.map((c) => {
            const itens = perguntas.filter((p) => p.categoria === c.slug);
            return (
              <details key={c.slug} className="py-1">
                <summary className={abrir}>
                  <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                    <span className="min-w-0 grow basis-32 text-base">
                      {c.nome}
                      {!c.ativa && <Badge variant="warning" className="ml-1">Oculto</Badge>}
                    </span>
                    <span className="text-legenda font-normal text-texto-suave tabular-nums">
                      {itens.length} {itens.length === 1 ? "pergunta" : "perguntas"}
                    </span>
                  </span>
                  {seta}
                </summary>
                <div className="divide-y divide-borda pt-1 pl-2">
                  <details className="py-1">
                    <summary className={abrir}>
                      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
                        <span className="grow basis-32">Editar assunto</span>
                        <span className="text-legenda font-normal text-texto-suave">Posição {c.ordem}</span>
                      </span>
                      {seta}
                    </summary>
                    <FormCategoria categoria={c} quantas={itens.length} />
                  </details>
                  {itens.map((p) => (
                    <details key={p.id} className="py-1">
                      <summary className={abrir}>
                        <span className="font-normal">
                          {p.pergunta}
                          {!p.ativo && <Badge variant="warning" className="ml-1">Oculta</Badge>}
                        </span>
                        {seta}
                      </summary>
                      <FormPergunta pergunta={p} categorias={categorias} />
                    </details>
                  ))}
                </div>
              </details>
            );
          })}
        </Cartao>
      ) : <p className="text-sm text-texto-suave">Crie um assunto para adicionar a primeira pergunta.</p>}
      <LinkArea href="/admin/configuracoes?grupo=geral" className={link}>Editar WhatsApp e e-mail de suporte</LinkArea>
    </>
  );
}

async function AbaTermos({ supabase, tipo }: { supabase: Db; tipo: TipoDocumento }) {
  const { data, error } = await supabase
    .from("documentos_legais")
    .select("id, tipo, versao, titulo, conteudo, resumo_mudancas, revisado_advogado, ativo, publicado_em")
    .eq("tipo", tipo)
    .order("versao", { ascending: false });
  const versoes = (data ?? []) as DocumentoLegal[];
  const atual = versoes.find((v) => v.ativo) ?? null;
  // O regulamento do Mercado Premiado não pede aceite: nada de contagem nem de frase sobre isso.
  const pedeAceite = tipo !== "premiado";
  const aceites = pedeAceite && atual && !error
    ? await supabase.from("aceites").select("id", { count: "exact", head: true }).eq("documento_id", atual.id)
    : null;
  const aceitaram = aceites?.error ? null : aceites?.count;

  return (
    <>
      <nav aria-label="Documentos" className={navegacao}>
        {DOCUMENTOS.map((t) => (
          <LinkArea key={t} href={`/admin/textos?aba=termos&doc=${t}`} aria-current={t === tipo ? "page" : undefined} className={atalho}>
            {NOME_DOCUMENTO[t]}
          </LinkArea>
        ))}
      </nav>
      {error ? <Falha href={`/admin/textos?aba=termos&doc=${tipo}`} /> : (
        <div className="grid items-start gap-2 lg:grid-cols-2">
          <div className="min-w-0 space-y-2">
            {atual ? (
              <Cartao className="space-y-2 p-2">
                <h2 className="text-base text-beringela">Versão {atual.versao} no ar · {quando(atual.publicado_em)}</h2>
                {atual.revisado_advogado ? (
                  <Badge variant="success">Revisado por advogado</Badge>
                ) : (
                  <>
                    <Badge variant="destructive">Rascunho · falta revisão de advogado</Badge>
                    {pedeAceite && <p className="text-sm text-texto-suave">
                      Antes de divulgar o site, peça a revisão e complete os dados da empresa (razão social, CNPJ, endereço e encarregado de dados).
                    </p>}
                  </>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-texto-suave">
                  {pedeAceite && <span>{aceitaram == null ? "Total de aceites indisponível" : `${aceitaram} ${aceitaram === 1 ? "pessoa aceitou" : "pessoas aceitaram"}`}</span>}
                  <Link href={linkDocumentoLegal(tipo)} target="_blank" className={link}>Ver no site</Link>
                </div>
                <MarcarRevisado id={atual.id} revisado={atual.revisado_advogado} />
              </Cartao>
            ) : <p className="text-sm text-texto-suave">Nenhuma versão no ar.</p>}
            {versoes.length > 0 && (
              <Cartao className="px-2 py-1">
                <details>
                  <summary className={abrir}>Histórico de versões ({versoes.length}){seta}</summary>
                  <ul className="divide-y divide-borda pt-1">
                    {versoes.map((v) => (
                      <li key={v.id} className="py-1">
                        <Link href={linkDocumentoLegal(tipo, v.ativo ? null : v.versao)} target="_blank" className="flex min-h-toque flex-wrap items-center gap-x-2">
                          <span className="text-sm font-semibold text-laranja-escuro underline">Versão {v.versao}</span>
                          <span className="text-legenda text-texto-suave">
                            {quando(v.publicado_em)}
                            {v.ativo ? " · no ar" : ""}
                            {v.revisado_advogado ? " · revisada" : " · rascunho"}
                            {v.resumo_mudancas ? ` · ${v.resumo_mudancas}` : ""}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </Cartao>
            )}
          </div>

          <Cartao className="px-2 py-1">
            <details>
              <summary className={abrir}>Publicar nova versão{seta}</summary>
              <p className="my-2 text-sm text-texto-suave">
                As versões publicadas ficam no histórico{pedeAceite ? " como prova do que cada pessoa aceitou" : ""}. Para corrigir o texto, publique outra versão.
              </p>
              <PublicarDocumento key={atual?.id ?? tipo} tipo={tipo} atual={atual} />
            </details>
          </Cartao>
        </div>
      )}
    </>
  );
}

async function AbaInicio({ supabase }: { supabase: Db }) {
  const { data, error } = await supabase
    .from("home_blocos")
    .select("chave, nome, ordem, ativo, pode_desligar, pago, campos, titulo, texto, botao")
    .order("ordem")
    .order("chave");
  const blocos = (data ?? []) as BlocoHome[];
  if (error) return <Falha href="/admin/textos?aba=inicio" />;
  if (!blocos.length) return <Vazio titulo="Nenhum bloco cadastrado"><LinkArea href="/admin/textos?aba=inicio" className={link}>Atualizar</LinkArea></Vazio>;

  return (
    <>
      <p className="text-sm text-texto-suave">
        Busca e categorias ficam no topo. Os blocos pagos vêm antes de “Mais recentes” e os anúncios pagos exibem “Patrocinado”.
      </p>
      <Cartao className="divide-y divide-borda px-2 py-0">
        {blocos.map((b, i) => (
          <details key={b.chave} className="py-1">
            <summary className={abrir}>
              <span className="min-w-0 flex-1">
                {i + 1}. {b.nome.replace(/\s*\(pago\)\s*$/i, "")}
                {b.pago && <Badge variant="featured" className="ml-1">Pago</Badge>}
                {!b.ativo && <Badge variant="warning" className="ml-1">Desligado</Badge>}
              </span>
              {seta}
            </summary>
            <div className="space-y-2 py-2">
              <MoverBloco chave={b.chave}
                bloqueiaSubir={i === 0 || (b.chave === "recentes" && blocos[i - 1].pago)}
                bloqueiaDescer={i === blocos.length - 1 || (b.pago && blocos[i + 1].chave === "recentes")} />
              <FormBloco bloco={b} />
            </div>
          </details>
        ))}
      </Cartao>
    </>
  );
}
