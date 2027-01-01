import { ChevronDown, FileText } from "lucide-react";
import { Voltar } from "@/components/ui/voltar";
import { documentoAtivo, documentoVersao, versoesDocumento } from "@/lib/dados/paginas";
import { linkDocumentoLegal, LINK_AJUDA, LINK_PREMIADO } from "@/lib/rotas";
import { NOME_DOCUMENTO, type TipoDocumento } from "@/lib/tipos-paginas";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { BlocosMarkdown, separarDocumento } from "./markdown";
import { LeituraDocumento } from "./leitura-documento";
import { Card } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

const data = new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "America/Fortaleza" });
const pagina = "@container/documento mx-auto flex w-full max-w-xl flex-col gap-2 px-4 py-2 [overflow-wrap:anywhere] md:gap-3 md:py-5";

export function versaoPedida(v: string | string[] | undefined): number | null {
  const t = Array.isArray(v) ? v[0] : v;
  const n = Number(t);
  return t && /^\d+$/.test(t) && Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** `programaLigado`: só para o regulamento, mostra a volta à página do Mercado Premiado. */
export async function PaginaDocumento({ tipo, versao, programaLigado = false }: { tipo: TipoDocumento; versao: number | null; programaLigado?: boolean }) {
  const [atual, pedida, versoes] = await Promise.all([
    documentoAtivo(tipo),
    versao ? documentoVersao(tipo, versao).catch(() => undefined) : Promise.resolve(null),
    versoesDocumento(tipo),
  ]);
  const doc = versao ? pedida : atual;
  const href = linkDocumentoLegal(tipo);
  const outro = tipo === "termos"
    ? { href: linkDocumentoLegal("privacidade"), nome: NOME_DOCUMENTO.privacidade }
    : tipo === "privacidade" ? { href: linkDocumentoLegal("termos"), nome: NOME_DOCUMENTO.termos }
      : programaLigado ? { href: LINK_PREMIADO, nome: "Mercado Premiado" } : null;

  // Nenhuma versão publicada ainda. Falha de leitura é `undefined` e cai no aviso de baixo.
  if (tipo === "premiado" && atual === null && !doc && pedida !== undefined) {
    return (
      <main className={pagina}>
        <Voltar />
        <h1 className="text-titulo font-semibold text-beringela">{NOME_DOCUMENTO[tipo]}</h1>
        <Vazio titulo="O regulamento será publicado antes do início." icone={<FileText />}>
          {outro && <Botao href={outro.href} variante="secundario" tamanho="toque">{outro.nome}</Botao>}
          <Botao href={LINK_AJUDA} variante="texto" tamanho="toque">Ir para a Ajuda</Botao>
        </Vazio>
      </main>
    );
  }

  if (!doc) {
    const inexistente = versao !== null && pedida === null;
    return (
      <main className={pagina}>
        <Voltar />
        <h1 className="text-titulo font-semibold text-beringela">{NOME_DOCUMENTO[tipo]}</h1>
        <Vazio titulo={inexistente ? `Versão ${versao} não encontrada` : "Não conseguimos abrir o documento"} icone={<FileText />}>
          {inexistente || atual ? (
            <a href={href} className={classesBotao("primario", false, "", "toque")}>Ver versão atual</a>
          ) : (
            <Botao href={linkDocumentoLegal(tipo, versao)} tamanho="toque">Tentar novamente</Botao>
          )}
          {versao && !inexistente && atual && (
            <Botao href={linkDocumentoLegal(tipo, versao)} variante="secundario" tamanho="toque">Tentar novamente</Botao>
          )}
          <Botao href={LINK_AJUDA} variante="texto" tamanho="toque">Ir para a Ajuda</Botao>
        </Vazio>
      </main>
    );
  }

  const { abertura, secoes } = separarDocumento(doc.conteudo);
  const historico = versoes.length > 1 && (
    <details id="versoes-documento" className="group col-span-full scroll-mt-20 @3xs/documento:row-start-1">
      <summary className={classesBotao("texto", false, `flex w-full cursor-pointer list-none px-1 [&::-webkit-details-marker]:hidden ${secoes.length ? "@3xs/documento:ml-auto @3xs/documento:w-1/2" : ""}`, "toque")}>
        Histórico <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="mt-2 divide-y divide-borda rounded-card border border-borda bg-cartao">
        {versoes.map((v) => (
          <li key={v.id}>
            <a
              href={linkDocumentoLegal(tipo, v.ativo ? null : v.versao)}
              aria-current={v.id === doc.id ? "page" : undefined}
              className="flex min-h-toque flex-wrap items-center gap-x-2 gap-y-1 rounded-campo px-3 py-2 hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro"
            >
              <span className="text-base font-semibold">{`Versão ${v.versao}`}{v.ativo ? " · vigente" : ""}</span>
              <span className="text-sm text-texto-suave">
                <time dateTime={v.publicado_em}>{data.format(new Date(v.publicado_em))}</time>
                {v.resumo_mudancas ? ` · ${v.resumo_mudancas}` : ""}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );

  return (
    <main className={pagina}>
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2 @max-3xs/documento:flex-wrap">
          <Voltar compacto />
          <h1 className="min-w-0 text-titulo font-semibold text-balance text-beringela">{doc.titulo}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-texto-suave">
          <Badge variant={doc.ativo ? "success" : "secondary"}>{doc.ativo ? "Versão vigente" : "Versão arquivada"}</Badge>
          <p>Versão {doc.versao} · <time dateTime={doc.publicado_em}>{data.format(new Date(doc.publicado_em))}</time></p>
        </div>
      </header>

      {!doc.ativo && (
        <Alert variant="warning" role="status" className="flex flex-col gap-1">
          <p className="font-semibold">Este documento foi substituído.</p>
          {atual && <a href={href} className={classesBotao("texto", false, "self-start", "toque")}>Ver versão atual</a>}
        </Alert>
      )}

      <LeituraDocumento key={doc.id} nome={NOME_DOCUMENTO[tipo]} porSecao={secoes.length > 0} historico={historico}>
        {abertura.length > 0 && <BlocosMarkdown blocos={abertura} className="leading-normal" />}
        {secoes.length > 0 && (
          <Card className="gap-2 py-0 @max-3xs/documento:-mx-2 print:block print:overflow-visible print:ring-0 @max-3xs/documento:[&_ul]:pl-3">
            {secoes.map((secao) => (
              <details key={secao.id} className="group">
                <summary className="cursor-pointer list-none hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro [&::-webkit-details-marker]:hidden">
                  <h2 id={secao.id} tabIndex={-1} className="flex min-h-toque scroll-mt-20 items-center justify-between gap-2 px-3 py-1 text-base font-semibold text-beringela @max-3xs/documento:gap-1 @max-3xs/documento:px-2">
                    <span className="min-w-0">{secao.titulo}</span>
                    <ChevronDown className="size-4 shrink-0 group-open:rotate-180 print:hidden" aria-hidden />
                  </h2>
                </summary>
                <BlocosMarkdown blocos={secao.corpo} className="gap-2 px-3 pt-1 pb-3 leading-normal" />
              </details>
            ))}
          </Card>
        )}
      </LeituraDocumento>

      <nav aria-label="Outros textos" className="flex flex-wrap justify-center gap-2 print:hidden">
        {outro && <Botao href={outro.href} variante="texto" tamanho="toque" className="max-w-full px-1">{outro.nome}</Botao>}
        <Botao href={LINK_AJUDA} variante="texto" tamanho="toque" className="max-w-full px-1">Ajuda</Botao>
      </nav>
    </main>
  );
}
