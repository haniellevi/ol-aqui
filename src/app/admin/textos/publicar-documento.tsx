"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { Botao } from "@/components/ui/botao";
import { classesCampo } from "@/components/ui/input";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { Markdown } from "@/components/paginas/markdown";
import { contarMudancas, diffLinhas, type LinhaDiff } from "@/lib/diff-linhas";
import { NOME_DOCUMENTO, type DocumentoLegal, type TipoDocumento } from "@/lib/tipos-paginas";
import { marcarRevisado, publicarDocumento } from "./actions";
import { enviarSemLimpar } from "./enviar-sem-limpar";
import { Alert } from "@/components/ui/alert";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";

// Publicar uma versão nova dos termos, da privacidade ou do regulamento do Mercado Premiado: edita o texto, confere a diferença com a
// versão no ar (linha a linha) e a prévia, e confirma. A versão anterior continua guardada e pública.

const rotulo = "block text-sm font-semibold text-beringela";

function Diferencas({ linhas }: { linhas: LinhaDiff[] }) {
  // mostra só o que mudou e 2 linhas iguais de cada lado (o resto vira "…")
  const mostrar = linhas.map((l, i) => l.tipo !== "igual" || linhas.slice(Math.max(0, i - 2), i + 3).some((x) => x.tipo !== "igual"));
  const saida: React.ReactNode[] = [];
  let pulou = false;
  linhas.forEach((l, i) => {
    if (!mostrar[i]) {
      if (!pulou) saida.push(<li key={`p${i}`} className="px-3 text-texto-suave">…</li>);
      pulou = true;
      return;
    }
    pulou = false;
    const cor = l.tipo === "mais" ? "bg-sucesso-fundo text-verde-escuro" : l.tipo === "menos" ? "bg-perigo-fundo text-perigo line-through" : "text-texto-suave";
    const sinal = l.tipo === "mais" ? "+ " : l.tipo === "menos" ? "− " : "  ";
    saida.push(
      <li key={i} className={`whitespace-pre-wrap break-words px-3 ${cor}`}>
        <span aria-hidden>{sinal}</span>
        <span className="sr-only">{l.tipo === "mais" ? "Entrou: " : l.tipo === "menos" ? "Saiu: " : ""}</span>
        {l.texto || " "}
      </li>,
    );
  });
  return <ol className="max-h-112 overflow-y-auto rounded-card border border-borda bg-cartao py-2 font-mono text-legenda leading-5">{saida}</ol>;
}

export function PublicarDocumento({ tipo, atual }: { tipo: TipoDocumento; atual: DocumentoLegal | null }) {
  const pedeAceite = tipo !== "premiado";
  const [estado, acao, pendente] = useActionState(publicarDocumento, null);
  const [titulo, setTitulo] = useState(atual?.titulo ?? NOME_DOCUMENTO[tipo]);
  const [conteudo, setConteudo] = useState(atual?.conteudo ?? "");
  const [ver, setVer] = useState<"nada" | "diferencas" | "previa">("nada");
  const [confirmar, setConfirmar] = useState(false);
  const [resumo, setResumo] = useState("");
  const [revisado, setRevisado] = useState(false);
  // deu erro: volta para antes da confirmação (a pessoa confere e confirma de novo);
  // deu certo: limpa "o que mudou" e o selo para a próxima versão
  useEffect(() => {
    if (estado?.erro) setConfirmar(false);
    if (estado?.ok) {
      setConfirmar(false);
      setResumo("");
      setRevisado(false);
    }
  }, [estado]);

  const linhas = useMemo(() => (ver === "diferencas" || confirmar ? diffLinhas(atual?.conteudo ?? "", conteudo) : []), [ver, confirmar, atual?.conteudo, conteudo]);
  const mudancas = contarMudancas(linhas);
  const mudouTitulo = atual && atual.titulo.trim() !== titulo.trim();
  const igual = !!atual && !mudouTitulo && atual.conteudo.trim() === conteudo.trim();
  const incompleto = conteudo.trim().length < 50 || titulo.trim().length < 3;
  const proxima = (atual?.versao ?? 0) + 1;

  return (
    <form method="post" onSubmit={enviarSemLimpar(acao, () => confirmar && !pendente && !igual && !incompleto)} className="space-y-2 pb-2">
      <input type="hidden" name="tipo" value={tipo} />
      <div>
        <label htmlFor={`titulo-${tipo}`} className={rotulo}>
          Título
        </label>
        <input
          id={`titulo-${tipo}`}
          name="titulo"
          value={titulo}
          onChange={(e) => {
            setTitulo(e.target.value);
            setConfirmar(false);
            setRevisado(false);
          }}
          minLength={3} maxLength={120} required className={estiloCampo} />
      </div>
      <div>
        <label htmlFor={`texto-${tipo}`} className={rotulo}>
          Texto (versão {proxima})
        </label>
        <textarea
          id={`texto-${tipo}`}
          name="conteudo"
          value={conteudo}
          onChange={(e) => {
            setConteudo(e.target.value);
            setConfirmar(false);
            setRevisado(false);
          }}
          rows={10}
          maxLength={100000}
          required
          className={`${classesCampo} admin-campo mt-1 py-2 leading-6`}
        />
        <p className="mt-1 text-legenda text-texto-suave">
          ## para título de seção, &quot;- &quot; para lista, **negrito**, [texto](/endereco) para link. HTML não funciona.
        </p>
      </div>
      <div>
        <label htmlFor={`resumo-${tipo}`} className={rotulo}>
          O que mudou ({pedeAceite ? "aparece no aviso para as pessoas" : "aparece no histórico"})
        </label>
        <input
          id={`resumo-${tipo}`}
          name="resumo"
          value={resumo}
          onChange={(e) => { setResumo(e.target.value); setConfirmar(false); }}
          maxLength={500} aria-describedby={`exemplo-resumo-${tipo}`} className={estiloCampo} />
        <p id={`exemplo-resumo-${tipo}`} className="mt-1 text-legenda text-texto-suave">Por exemplo, “{pedeAceite ? "Explicamos melhor como apagar a conta." : "Explicamos melhor como retirar o prêmio."}”</p>
      </div>
      <label className="flex min-h-toque items-center gap-2 text-sm text-beringela">
        <input type="checkbox" name="revisado" checked={revisado} onChange={(e) => { setRevisado(e.target.checked); setConfirmar(false); }} className="size-5 accent-laranja-escuro" />
        <span>
          Um advogado revisou este texto
          <span className="block text-legenda text-texto-suave">Sem revisão, deixe em branco. O painel exibirá o aviso de rascunho.</span>
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        {!confirmar && <Botao variante="secundario" tamanho="toque" className="max-w-full px-2 text-sm" aria-pressed={ver === "diferencas"} onClick={() => setVer((v) => (v === "diferencas" ? "nada" : "diferencas"))}>
          {ver === "diferencas" ? "Esconder diferenças" : "Ver diferenças"}
        </Botao>}
        <Botao variante="secundario" tamanho="toque" className="max-w-full px-2 text-sm" aria-pressed={ver === "previa"} onClick={() => setVer((v) => (v === "previa" ? "nada" : "previa"))}>
          {ver === "previa" ? "Esconder prévia" : "Ver como fica"}
        </Botao>
      </div>

      {(ver === "diferencas" || confirmar) && (
        <div className="space-y-2">
          {mudouTitulo && <p className="text-sm">O título passa de “{atual.titulo}” para “{titulo.trim()}”.</p>}
          <p className="text-sm text-texto-suave">
            {atual ? `Em relação à versão ${atual.versao}, ` : "Na primeira versão, "}{mudancas.mais} {mudancas.mais === 1 ? "linha entrou" : "linhas entraram"}, {mudancas.menos}{" "}
            {mudancas.menos === 1 ? "linha saiu" : "linhas saíram"}.
          </p>
          {mudancas.mais + mudancas.menos > 0 && <Diferencas linhas={linhas} />}
        </div>
      )}
      {ver === "previa" && (
        <div className="rounded-card border border-borda bg-fundo p-4">
          <p className="mb-2 text-legenda font-semibold text-texto-suave uppercase">Prévia</p>
          <h3 className="mb-2 text-lg font-semibold">{titulo}</h3>
          <Markdown texto={conteudo || "(vazio)"} />
        </div>
      )}

      {igual ? <p className="text-sm text-texto-suave">Altere o título ou o texto para publicar uma nova versão.</p>
        : incompleto && <p className="text-sm text-texto-suave">Use pelo menos 3 caracteres no título e 50 no texto.</p>}

      {!confirmar ? (
        <Botao tamanho="acao" disabled={igual || incompleto} className="max-w-full px-3" onClick={() => setConfirmar(true)}>
          Conferir versão {proxima}
        </Botao>
      ) : (
        <Alert variant="warning" role="note" className="flex flex-col gap-3">
          <p className="text-base text-aviso">
            A versão {proxima} entra no ar agora{atual ? ` e substitui a versão ${atual.versao}` : ""}.{pedeAceite && " Quem entrar terá de aceitar o novo texto."}{" "}
            Confira as diferenças acima.
          </p>
          <div className="flex flex-wrap gap-2">
            <Botao type="submit" tamanho="acao" className="max-w-full px-3" carregando={pendente} textoCarregando="Publicando...">
              Sim, publicar versão {proxima}
            </Botao>
            <Botao variante="secundario" tamanho="toque" className="max-w-full" disabled={pendente} onClick={() => setConfirmar(false)}>
              Voltar
            </Botao>
          </div>
        </Alert>
      )}
      {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

/** Liga/desliga o selo "revisado por advogado" da versão no ar. */
export function MarcarRevisado({ id, revisado }: { id: string; revisado: boolean }) {
  const [estado, acao, pendente] = useActionState(marcarRevisado, null);
  const confirmar = useConfirmar();
  return (
    <form
      action={acao}
      onSubmit={confirmarAntes(confirmar, revisado
        ? { titulo: "Voltar para rascunho?", texto: "A versão continua no ar e o painel volta a pedir revisão.", acao: "Voltar para rascunho" }
        : { titulo: "Um advogado revisou esta versão?", texto: "Confirme só se a revisão foi feita neste texto, do jeito que está agora.", acao: "Sim, foi revisado" })}
      className="space-y-2"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revisado" value={revisado ? "0" : "1"} />
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full px-2 text-sm" carregando={pendente} textoCarregando="Salvando...">
        {revisado ? "Voltar para rascunho" : "Um advogado revisou esta versão"}
      </Botao>
      {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}
