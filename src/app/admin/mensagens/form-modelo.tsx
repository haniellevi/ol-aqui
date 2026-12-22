"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { RetornoGestao, useGestaoForm } from "@/components/admin/form-gestao";
import { TextoConfiguracao } from "@/components/admin/texto-configuracao";
import { estiloCampo } from "@/components/admin/ui";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { classesCampo } from "@/components/ui/input";
import { erroVariaveis, previa, variaveisInvalidas } from "@/lib/admin/mensagens";
import { EXEMPLOS_VARIAVEIS, LIMITES_CANAL, type ModeloMensagem } from "@/lib/tipos-relatorios";
import { salvarModelo, voltarTextoOriginal } from "./actions";

type Mensagem = Pick<ModeloMensagem, "id" | "nome" | "canal" | "quando" | "titulo" | "texto" | "variaveis" | "ativo">;
type Props = { modelo: Mensagem; original: boolean };
const rotulo = "block text-sm font-semibold text-beringela";

export function LinhaMensagem({ modelo, original, canal, atualizado }: Props & { canal?: string; atualizado: string }) {
  // Monta o editor no primeiro uso e mantém o rascunho ao recolher a linha.
  const [iniciou, iniciar] = useState(false);
  return (
    <details className="group/aviso py-1" ref={el => { if (el?.open) iniciar(true); }} onToggle={e => { if (e.currentTarget.open) iniciar(true); }}>
      <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 text-sm font-semibold text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <span className="min-w-0 grow basis-32">{modelo.nome}{canal && <span className="block text-legenda font-normal text-texto-suave">{canal}</span>}</span>
          <Badge variant={modelo.ativo ? "success" : "warning"}>{modelo.ativo ? "Ligada" : "Desligada"}</Badge>
        </span>
        <ChevronDown className="size-4 shrink-0 group-open/aviso:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-2 pb-2">
        <p className="text-sm text-texto-suave"><TextoConfiguracao texto={modelo.quando} /></p>
        {iniciou && <FormModelo modelo={modelo} original={original} />}
        <p className="text-legenda text-texto-suave">Última alteração em {atualizado}</p>
      </div>
    </details>
  );
}

export function FormModelo({ modelo, original }: Props) {
  const { id, variaveis, canal } = modelo;
  const confirmar = useConfirmar();
  const [titulo, setTitulo] = useState(modelo.titulo ?? "");
  const [texto, setTexto] = useState(modelo.texto);
  const [ativo, setAtivo] = useState(modelo.ativo);
  const [aviso, setAviso] = useState("");
  const [ultimaAcao, setUltimaAcao] = useState<"salvar" | "voltar" | null>(null);
  const [estado, enviar, pendente] = useGestaoForm(salvarModelo);
  const [voltou, voltar, voltando] = useGestaoForm(voltarTextoOriginal);
  const ocupado = pendente || voltando;
  const refTitulo = useRef<HTMLInputElement>(null);
  const refTexto = useRef<HTMLTextAreaElement>(null);
  const ultimoCampo = useRef<"titulo" | "texto">("texto");
  const limites = LIMITES_CANAL[canal];
  const nomeTitulo = canal === "email" ? "Assunto" : "Título";

  useEffect(() => {
    setTitulo(modelo.titulo ?? "");
    setTexto(modelo.texto);
    setAtivo(modelo.ativo);
  }, [modelo.ativo, modelo.titulo, modelo.texto]);

  const erroTitulo = limites.titulo && erroVariaveis("título", variaveisInvalidas(titulo, variaveis), variaveis);
  const erroTexto = erroVariaveis("texto", variaveisInvalidas(texto, variaveis), variaveis);
  const mudou = titulo !== (modelo.titulo ?? "") || texto !== modelo.texto || ativo !== modelo.ativo;

  function inserir(v: string) {
    const marca = `{${v}}`;
    const noTitulo = ultimoCampo.current === "titulo" && limites.titulo !== null;
    const campo = noTitulo ? refTitulo.current : refTexto.current;
    if (!campo) return;
    const inicio = campo.selectionStart ?? campo.value.length;
    const fim = campo.selectionEnd ?? inicio;
    const novo = campo.value.slice(0, inicio) + marca + campo.value.slice(fim);
    if (novo.length > campo.maxLength) {
      setAviso(`Encurte o ${noTitulo ? "título" : "texto"} para inserir ${marca}.`);
      return;
    }
    setAviso("");
    setUltimaAcao(null);
    if (noTitulo) setTitulo(novo);
    else setTexto(novo);
    requestAnimationFrame(() => {
      campo.focus();
      campo.setSelectionRange(inicio + marca.length, inicio + marca.length);
    });
  }

  return (
    <div className="space-y-2">
      <form method="post" aria-label={modelo.nome} onChange={() => { setUltimaAcao(null); setAviso(""); }} onSubmit={e => {
        e.preventDefault();
        if (ocupado || erroTitulo || erroTexto || !mudou) return;
        setUltimaAcao("salvar");
        enviar(e);
      }}>
        <input type="hidden" name="id" value={id} />
        <fieldset disabled={ocupado} className="min-w-0 space-y-2">
          {limites.titulo !== null && (
            <div>
              <label htmlFor={`tit-${id}`} className={rotulo}>{nomeTitulo}</label>
              <input ref={refTitulo} id={`tit-${id}`} name="titulo" value={titulo} required minLength={2} maxLength={limites.titulo}
                onChange={e => setTitulo(e.target.value)} onFocus={() => { ultimoCampo.current = "titulo"; }}
                aria-invalid={erroTitulo ? true : undefined} aria-describedby={erroTitulo ? `tit-erro-${id}` : undefined} className={estiloCampo} />
              {erroTitulo && <p id={`tit-erro-${id}`} role="alert" className="mt-1 text-sm text-perigo">{erroTitulo}</p>}
            </div>
          )}
          <div>
            <label htmlFor={`txt-${id}`} className="flex flex-wrap items-center justify-between gap-1 text-sm font-semibold text-beringela">
              Texto <span aria-hidden className="text-legenda font-normal text-texto-suave">{texto.length} / {limites.texto}</span>
            </label>
            <textarea ref={refTexto} id={`txt-${id}`} name="texto" value={texto} required minLength={2} maxLength={limites.texto}
              onChange={e => setTexto(e.target.value)} onFocus={() => { ultimoCampo.current = "texto"; }}
              rows={Math.min(7, Math.max(3, Math.ceil(texto.length / 40)))}
              aria-invalid={erroTexto ? true : undefined} aria-describedby={`txt-conta-${id}${erroTexto ? ` txt-erro-${id}` : ""}`}
              className={`${classesCampo} admin-campo mt-1 block py-2`} />
            <span id={`txt-conta-${id}`} className="sr-only">{texto.length} de {limites.texto} caracteres</span>
            {erroTexto && <p id={`txt-erro-${id}`} role="alert" className="mt-1 text-sm text-perigo">{erroTexto}</p>}
          </div>
          {variaveis.length > 0 && (
            <div>
              <p className="text-legenda text-texto-suave">{limites.titulo ? "Toque para inserir no título ou no texto." : "Toque para inserir no texto."}</p>
              <div className="mt-1 flex flex-wrap gap-2">
                {variaveis.map(v => (
                  <button key={v} type="button" onClick={() => inserir(v)} title={EXEMPLOS_VARIAVEIS[v]?.explica}
                    className="min-h-toque min-w-toque rounded-campo px-1 text-sm font-semibold text-laranja-escuro hover:bg-selecao">
                    {`{${v}}`}<span className="sr-only"> {EXEMPLOS_VARIAVEIS[v]?.explica}</span>
                  </button>
                ))}
              </div>
              {aviso && <p role="alert" className="text-sm text-perigo">{aviso}</p>}
            </div>
          )}
          <div className="rounded-campo bg-fundo p-2 text-sm text-texto">
            <p className="mb-1 text-legenda text-texto-suave">Prévia com dados de exemplo</p>
            {limites.titulo !== null && <p className="font-semibold text-beringela">{previa(titulo, variaveis) || "(sem título)"}</p>}
            <p>{previa(texto, variaveis) || "(sem texto)"}</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex min-h-toque items-center gap-2 text-sm text-beringela">
              <input type="checkbox" name="ativo" checked={ativo} onChange={e => setAtivo(e.target.checked)} className="size-5 accent-laranja-escuro" />
              Enviar este aviso
            </label>
            <Botao type="submit" variante="secundario" tamanho="toque" disabled={!mudou || !!erroTitulo || !!erroTexto}
              carregando={pendente} textoCarregando="Salvando...">Salvar</Botao>
          </div>
          {ativo !== modelo.ativo && <p className="text-sm text-texto-suave" role="status">{ativo ? "Ao salvar, este aviso volta a ser enviado." : "Ao salvar, ninguém mais receberá este aviso."}</p>}
        </fieldset>
      </form>
      {!original && (
        <form method="post" onSubmit={confirmarAntes(confirmar, {
          titulo: "Restaurar o texto original?",
          texto: "As alterações não salvas serão perdidas. A versão salva fica no histórico.",
          acao: "Restaurar",
        }, e => { setUltimaAcao("voltar"); setAviso(""); voltar(e); })}>
          <input type="hidden" name="id" value={id} />
          <Botao type="submit" tamanho="toque" variante="texto" disabled={ocupado} carregando={voltando} textoCarregando="Restaurando...">Restaurar texto original</Botao>
        </form>
      )}
      {!ocupado && <RetornoGestao estado={ultimaAcao === "salvar" ? estado : ultimaAcao === "voltar" ? voltou : null} />}
    </div>
  );
}
