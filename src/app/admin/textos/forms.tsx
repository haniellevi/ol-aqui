"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { classesCampo } from "@/components/ui/input";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { Markdown } from "@/components/paginas/markdown";
import type { AjudaCategoria, AjudaPergunta, BlocoHome } from "@/lib/tipos-paginas";
import { enviarSemLimpar } from "./enviar-sem-limpar";
import { apagarCategoria, apagarPergunta, moverBloco, salvarBloco, salvarCategoria, salvarPergunta } from "./actions";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";

// Formulários da tela 12 (Página inicial e textos). Cada botão mostra "Salvando…" e trava
// enquanto envia (sem envio duplo). Os gatilhos do banco gravam cada mudança no histórico.

const rotulo = "block text-sm font-semibold text-beringela";

function Marcar({ nome, rotuloTexto, marcado, desligado, dica }: { nome: string; rotuloTexto: string; marcado: boolean; desligado?: boolean; dica?: string }) {
  return (
    <label className={`flex min-h-toque items-center gap-2 text-sm text-beringela ${desligado ? "opacity-70" : ""}`}>
      <input type="checkbox" name={nome} defaultChecked={marcado} disabled={desligado} className="size-5 accent-laranja-escuro" />
      <span>
        {rotuloTexto}
        {dica && <span className="block text-legenda text-texto-suave">{dica}</span>}
      </span>
    </label>
  );
}

/* ------------------------------- Ajuda -------------------------------- */

export function FormPergunta({ pergunta, categorias }: { pergunta?: AjudaPergunta; categorias: AjudaCategoria[] }) {
  const [estado, acao, pendente] = useActionState(salvarPergunta, null);
  const [apagado, apagar, apagando] = useActionState(apagarPergunta, null);
  const confirmar = useConfirmar();
  const [resposta, setResposta] = useState(pergunta?.resposta ?? "");
  const [previa, setPrevia] = useState(false);
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);
  // pergunta nova: depois de criar, o formulário volta em branco (só quando deu certo)
  useEffect(() => {
    if (estado?.ok && !pergunta) {
      ref.current?.reset();
      setResposta("");
    }
  }, [estado, pergunta]);
  return (
    <div className="space-y-2 py-2">
      <form method="post" ref={ref} onSubmit={enviarSemLimpar(acao)} className="space-y-2">
        {pergunta && <input type="hidden" name="id" value={pergunta.id} />}
        <div>
          <label htmlFor={`cat-${id}`} className={rotulo}>
            Assunto
          </label>
          <NativeSelect id={`cat-${id}`} name="categoria" defaultValue={pergunta?.categoria ?? categorias[0]?.slug ?? ""} className="mt-1">
            {categorias.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.nome}
                {c.ativa ? "" : " (escondido)"}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div>
          <label htmlFor={`perg-${id}`} className={rotulo}>
            Pergunta
          </label>
          <input id={`perg-${id}`} name="pergunta" defaultValue={pergunta?.pergunta ?? ""} minLength={5} maxLength={200} required className={estiloCampo} />
        </div>
        <div>
          <label htmlFor={`resp-${id}`} className={rotulo}>
            Resposta
          </label>
          <textarea
            id={`resp-${id}`}
            name="resposta"
            value={resposta}
            onChange={(e) => setResposta(e.target.value)}
            minLength={5} maxLength={4000}
            rows={Math.min(10, Math.max(4, resposta.split("\n").length + 1))}
            required
            className={`${classesCampo} admin-campo mt-1 py-2`}
          />
          <p className="mt-1 text-legenda text-texto-suave">
            Use **negrito**, listas com “- ” e links como [Planos](/planos). HTML não funciona.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-24 max-w-full">
            <label htmlFor={`ord-${id}`} className={rotulo}>
              Posição
            </label>
            <input id={`ord-${id}`} name="ordem" inputMode="numeric" defaultValue={pergunta?.ordem ?? 0} className={estiloCampo} />
          </div>
          <Marcar nome="ativo" rotuloTexto="Aparece na Ajuda" marcado={pergunta?.ativo ?? true} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Botao type="submit" variante={pergunta ? "secundario" : "primario"} tamanho={pergunta ? "toque" : "acao"} carregando={pendente} textoCarregando="Salvando..." className="max-w-full px-3">
            {pergunta ? "Salvar" : "Criar pergunta"}
          </Botao>
          <Botao variante="texto" tamanho="toque" className="max-w-full px-2" onClick={() => setPrevia((v) => !v)} aria-expanded={previa}>
            {previa ? "Esconder prévia" : "Ver como fica"}
          </Botao>
          {estado?.ok && <span role="status" className="text-sm font-semibold text-verde-escuro">{estado.ok}</span>}
        </div>
        {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      </form>
      {previa && (
        <div className="rounded-card border border-borda bg-fundo p-3">
          <p className="mb-2 text-legenda font-semibold text-texto-suave uppercase">Prévia</p>
          <Markdown texto={resposta || "(vazio)"} />
        </div>
      )}
      {pergunta && (
        <form
          action={apagar}
          onSubmit={confirmarAntes(confirmar, { titulo: "Apagar esta pergunta da Ajuda?", texto: "Para só esconder, desmarque “Aparece na Ajuda”.", acao: "Apagar pergunta", perigo: true })}
        >
          <input type="hidden" name="id" value={pergunta.id} />
          <Botao type="submit" variante="perigo" tamanho="toque" carregando={apagando} textoCarregando="Apagando..." className="max-w-full">
            Apagar pergunta
          </Botao>
          {apagado?.erro && <Aviso tipo="erro">{apagado.erro}</Aviso>}
        </form>
      )}
    </div>
  );
}

export function FormCategoria({ categoria, quantas }: { categoria?: AjudaCategoria; quantas?: number }) {
  const [estado, acao, pendente] = useActionState(salvarCategoria, null);
  const [apagado, apagar, apagando] = useActionState(apagarCategoria, null);
  const confirmar = useConfirmar();
  const id = useId();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (estado?.ok && !categoria) ref.current?.reset();
  }, [estado, categoria]);
  return (
    <div className="space-y-2 py-2">
      <form method="post" ref={ref} onSubmit={enviarSemLimpar(acao)} className="space-y-2">
        {categoria && <input type="hidden" name="original" value={categoria.slug} />}
        <div>
          <label htmlFor={`cnome-${id}`} className={rotulo}>
            Nome do assunto
          </label>
          <input id={`cnome-${id}`} name="nome" defaultValue={categoria?.nome ?? ""} minLength={2} maxLength={60} required className={estiloCampo} />
        </div>
        <div>
          <label htmlFor={`cdesc-${id}`} className={rotulo}>
            Frase curta (opcional)
          </label>
          <input id={`cdesc-${id}`} name="descricao" defaultValue={categoria?.descricao ?? ""} maxLength={160} className={estiloCampo} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-24 max-w-full">
            <label htmlFor={`cord-${id}`} className={rotulo}>
              Posição
            </label>
            <input id={`cord-${id}`} name="ordem" inputMode="numeric" defaultValue={categoria?.ordem ?? 0} className={estiloCampo} />
          </div>
          <Marcar nome="ativa" rotuloTexto="Aparece na Ajuda" marcado={categoria?.ativa ?? true} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Botao type="submit" variante="secundario" tamanho="toque" carregando={pendente} textoCarregando="Salvando..." className="max-w-full">
            {categoria ? "Salvar assunto" : "Criar assunto"}
          </Botao>
          {estado?.ok && <span role="status" className="text-sm font-semibold text-verde-escuro">{estado.ok}</span>}
        </div>
        {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      </form>
      {categoria && (
        <form
          action={apagar}
          onSubmit={confirmarAntes(confirmar, { titulo: `Apagar o assunto "${categoria.nome}"?`, acao: "Apagar assunto", perigo: true })}
        >
          <input type="hidden" name="slug" value={categoria.slug} />
          <Botao type="submit" variante="perigo" tamanho="toque" carregando={apagando} textoCarregando="Apagando..." disabled={(quantas ?? 0) > 0} className="max-w-full">
            Apagar assunto
          </Botao>
          {(quantas ?? 0) > 0 && <p className="mt-1 text-legenda text-texto-suave">Só dá para apagar assunto sem perguntas.</p>}
          {apagado?.erro && <Aviso tipo="erro">{apagado.erro}</Aviso>}
        </form>
      )}
    </div>
  );
}

/* ---------------------------- Página inicial ----------------------------- */

const NOMES_CAMPO = { titulo: "Título", texto: "Texto", botao: "Texto do botão" } as const;
// nome do campo quando ele quer dizer outra coisa naquele bloco
const NOMES_CAMPO_BLOCO: Partial<Record<BlocoHome["chave"], Partial<Record<keyof typeof NOMES_CAMPO, string>>>> = {
  recentes: { texto: "Frase quando ainda não tem anúncio" },
};
const MAX_CAMPO = { titulo: 80, texto: 200, botao: 30 } as const;

export function FormBloco({ bloco }: { bloco: BlocoHome }) {
  const [estado, acao, pendente] = useActionState(salvarBloco, null);
  return (
    <form method="post" onSubmit={enviarSemLimpar(acao)} className="space-y-2">
      <input type="hidden" name="chave" value={bloco.chave} />
      {/* bloco que não desliga: o campo vai marcado (o navegador não envia checkbox desativado) */}
      {!bloco.pode_desligar && <input type="hidden" name="ativo" value="on" />}
      {bloco.pode_desligar ? <Marcar nome="ativo" rotuloTexto="Aparece na página inicial" marcado={bloco.ativo} />
        : <p className="text-sm text-texto-suave">Bloco obrigatório na página inicial.</p>}
      {bloco.campos.map((c) => (
        <div key={c}>
          <label htmlFor={`${bloco.chave}-${c}`} className={rotulo}>
            {NOMES_CAMPO_BLOCO[bloco.chave]?.[c] ?? NOMES_CAMPO[c]}
          </label>
          {c === "texto" ? (
            <textarea id={`${bloco.chave}-${c}`} name={c} defaultValue={bloco[c] ?? ""} maxLength={MAX_CAMPO[c]} rows={3} className={`${classesCampo} admin-campo mt-1 py-2 leading-relaxed`} />
          ) : (
            <input id={`${bloco.chave}-${c}`} name={c} defaultValue={bloco[c] ?? ""} maxLength={MAX_CAMPO[c]} className={estiloCampo} />
          )}
        </div>
      ))}
      {bloco.campos.includes("titulo") && <p className="text-legenda text-texto-suave">Use {"{lugar}"} para mostrar a cidade ou região da pessoa.</p>}
      <div className="flex flex-wrap items-center gap-2">
        <Botao type="submit" variante="secundario" tamanho="toque" carregando={pendente} textoCarregando="Salvando..." className="max-w-full">Salvar</Botao>
        {estado?.ok && <span role="status" className="text-sm font-semibold text-verde-escuro">{estado.ok}</span>}
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

export function MoverBloco({ chave, bloqueiaSubir, bloqueiaDescer }: { chave: string; bloqueiaSubir: boolean; bloqueiaDescer: boolean }) {
  const [estado, acao, pendente] = useActionState(moverBloco, null);
  return (
    <form method="post" onSubmit={enviarSemLimpar(acao)} aria-label="Posição do bloco" className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="chave" value={chave} />
      <Botao type="submit" name="direcao" value="subir" variante="secundario" tamanho="toque" disabled={pendente || bloqueiaSubir} icone={<ArrowUp />} className="max-w-full px-2 text-sm">Subir</Botao>
      <Botao type="submit" name="direcao" value="descer" variante="secundario" tamanho="toque" disabled={pendente || bloqueiaDescer} icone={<ArrowDown />} className="max-w-full px-2 text-sm">Descer</Botao>
      <span role="status" className="text-sm text-texto-suave">{pendente ? "Movendo..." : estado?.ok}</span>
      {estado?.erro && (
        <span role="alert" className="basis-full text-sm text-perigo">
          {estado.erro}
        </span>
      )}
    </form>
  );
}
