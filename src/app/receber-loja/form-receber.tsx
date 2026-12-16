"use client";

import { useActionState } from "react";
import { Botao } from "@/components/ui/botao";
import { Aviso } from "@/components/conta/aviso";
import { aceitarLoja, terminarRecebimento } from "./actions";

const CAIXA =
  "flex min-h-toque cursor-pointer items-center gap-2 rounded-card border border-borda bg-cartao px-3 py-2 text-base font-semibold " +
  "text-beringela hover:bg-fundo has-[:checked]:border-beringela has-[:checked]:bg-selecao has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-laranja-escuro";

export function FormReceberLoja({ codigo }: { codigo: string }) {
  const [erro, acao, pendente] = useActionState(aceitarLoja.bind(null, codigo), null);
  return (
    <form action={acao} className="flex flex-col gap-3">
      <label className={CAIXA}>
        <input type="checkbox" name="manter_equipe" className="size-6 shrink-0 accent-beringela" />
        <span>
          Manter a equipe Mercado da Região como ajudante
          <span className="block text-sm font-normal text-texto-suave">A equipe poderá editar produtos e vitrine. Remova o acesso em Minhas lojas quando quiser.</span>
        </span>
      </label>
      <Botao type="submit" tamanho="acao" larguraTotal carregando={pendente} textoCarregando="Recebendo a loja...">Receber minha loja</Botao>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
    </form>
  );
}

export function FormTerminarRecebimento({ loja }: { loja: string }) {
  const [erro, acao, pendente] = useActionState(terminarRecebimento.bind(null, loja), null);
  return (
    <form action={acao} className="flex flex-col gap-2">
      <Botao type="submit" carregando={pendente} textoCarregando="Terminando..." className="sm:w-fit">Terminar de receber a loja</Botao>
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
    </form>
  );
}
