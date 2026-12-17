"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Check, ChevronDown, MapPin, Search } from "lucide-react";
import { escolherCidade } from "@/app/(publico)/cidades/actions";
import { linkCidades, retornoCidade, type OpcaoCidade } from "@/lib/cidades";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "./dropdown-menu";

const estilo = "cidade-cabecalho ml-1 inline-flex min-h-toque min-w-toque max-w-[calc(100%-0.25rem)] items-center gap-1 rounded-full border border-transparent bg-selecao px-2 md:px-3 text-rotulo font-semibold text-beringela hover:border-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro";
type Lista = { opcoes: OpcaoCidade[]; atualId?: string };

export function MenuCidades({ cidade, atualId, opcoes }: Lista & { cidade: string | null }) {
  const atual = opcoes.find((c) => c.id === atualId);
  const rotulo = atual ? `${atual.nome} · ${atual.uf}` : cidade ?? "Escolher cidade";
  const itens = (
    <>
      <MapPin className="hidden size-4 shrink-0 sm:block" aria-hidden />
      <span className="cidade-cabecalho-nome min-w-0 truncate text-left leading-tight md:max-w-24 lg:max-w-36">{rotulo}</span>
      <ChevronDown className="size-4 shrink-0" aria-hidden />
    </>
  );
  const nome = cidade ? `Cidade: ${rotulo}. Trocar cidade` : rotulo;
  if (!opcoes.length) return <Link href="/cidades" className={estilo} aria-label={nome}>{itens}</Link>;

  return <form action={escolherCidade} className="min-w-0">
    <OpcoesCidade atualId={atualId} opcoes={opcoes} nome={nome}>{itens}</OpcoesCidade>
  </form>;
}

function OpcoesCidade({ atualId, opcoes, nome, children }: Lista & { nome: string; children: React.ReactNode }) {
  const id = useRef<HTMLInputElement>(null);
  const [{ voltar, naLista }, setOrigem] = useState({ voltar: "/", naLista: false });
  const { pending } = useFormStatus();
  return (
    <>
      <input ref={id} type="hidden" name="cidade" />
      <input type="hidden" name="voltar" value={retornoCidade(voltar)} />
      <DropdownMenu onOpenChange={(aberto) => {
        if (!aberto) return;
        const { pathname, search } = window.location;
        const naLista = pathname === "/cidades";
        const origem = naLista ? new URLSearchParams(search).get("voltar") ?? "" : pathname + search;
        setOrigem({ voltar: retornoCidade(origem, "voltar"), naLista });
      }}>
        <DropdownMenuTrigger className={estilo} disabled={pending} aria-busy={pending || undefined} aria-label={nome}>
          {children}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-72 max-w-[calc(100vw-1rem)] min-w-0" aria-label="Cidades disponíveis">
          <DropdownMenuGroup className="flex flex-col gap-2">
            <DropdownMenuLabel className="sr-only">Trocar cidade</DropdownMenuLabel>
            {!naLista && <DropdownMenuItem render={<Link href={linkCidades(voltar)} prefetch={false} />} className="font-semibold">
              <Search aria-hidden /> Buscar cidade
            </DropdownMenuItem>}
            {opcoes.map((opcao) => {
              const atual = opcao.id === atualId;
              return (
                <DropdownMenuItem key={opcao.id} className={atual ? "bg-selecao font-semibold" : undefined} label={opcao.nome} aria-current={atual || undefined}
                  onClick={() => {
                    if (!id.current || pending) return;
                    id.current.value = opcao.id;
                    id.current.form?.requestSubmit();
                  }}>
                  <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{opcao.nome} · {opcao.uf}</span>
                  {atual && <Check className="size-4" aria-hidden />}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
