"use client";

import { useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import { Check, ChevronDown, MapPin, Search } from "lucide-react";
import { escolherCidade } from "@/app/(publico)/cidades/actions";
import { linkCidades, retornoCidade, type Locais } from "@/lib/cidades";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "./dropdown-menu";

const estilo = "cidade-cabecalho ml-1 inline-flex min-h-toque min-w-toque max-w-[calc(100%-0.25rem)] items-center gap-1 rounded-full border border-transparent bg-selecao px-2 md:px-3 text-rotulo font-semibold text-beringela hover:border-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro";

export function MenuCidades({ cidade, ...locais }: Locais & { cidade: string | null }) {
  const { opcoes, atualId, regioes, regiaoId, todaRegiao } = locais;
  const regiao = regioes.find((r) => r.id === regiaoId);
  const atual = opcoes.find((c) => c.id === atualId);
  const rotulo = todaRegiao ? "Toda a região" : atual ? `${atual.nome} · ${atual.uf}` : cidade ?? "Escolher cidade";
  const itens = (
    <>
      <MapPin className="hidden size-4 shrink-0 sm:block" aria-hidden />
      <span className="cidade-cabecalho-nome min-w-0 truncate text-left leading-tight md:max-w-24 lg:max-w-36">{rotulo}</span>
      <ChevronDown className="size-4 shrink-0" aria-hidden />
    </>
  );
  const nome = `${todaRegiao && regiao ? `Toda a região: ${regiao.nome}` : rotulo}. Trocar cidade ou região`;
  if (!opcoes.length) return <Link href="/cidades" className={estilo} aria-label={nome}>{itens}</Link>;

  return <form action={escolherCidade} className="min-w-0">
    <OpcoesCidade {...locais} nome={nome}>{itens}</OpcoesCidade>
  </form>;
}

function OpcoesCidade({ atualId, opcoes, regioes, regiaoId, todaRegiao, nome, children }: Locais & { nome: string; children: React.ReactNode }) {
  const id = useRef<HTMLInputElement>(null);
  const [{ voltar, naLista }, setOrigem] = useState({ voltar: "/", naLista: false });
  const { pending } = useFormStatus();
  const regiao = regioes.find((r) => r.id === regiaoId);
  function escolher(campo: "cidade" | "regiao", valor: string) {
    if (!id.current || pending) return;
    id.current.name = campo;
    id.current.value = valor;
    id.current.form?.requestSubmit();
  }
  return (
    <>
      <input ref={id} type="hidden" name="cidade" />
      <input type="hidden" name="voltar" value={voltar} />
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
        <DropdownMenuContent className="w-72 max-w-[calc(100vw-1rem)] min-w-0" aria-label="Cidades e regiões disponíveis">
          <DropdownMenuGroup className="flex flex-col gap-2">
            <DropdownMenuLabel className="sr-only">Trocar cidade</DropdownMenuLabel>
            {regiao && <DropdownMenuItem aria-current={todaRegiao || undefined} className="min-h-toque font-semibold"
              onClick={() => escolher("regiao", regiao.id)}>
              <MapPin aria-hidden />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">Toda a região
                <span className="block text-sm font-normal text-texto-suave">{regiao.nome}</span>
              </span>
              {todaRegiao && <Check aria-hidden />}
            </DropdownMenuItem>}
            {!naLista && <DropdownMenuItem render={<Link href={linkCidades(voltar)} prefetch={false} />} className="min-h-toque font-semibold">
              <Search aria-hidden /> Buscar cidade ou região
            </DropdownMenuItem>}
            {opcoes.filter((c) => !regiao || c.microrregiao_id === regiao.id).map((opcao) => {
              const atual = opcao.id === atualId;
              return (
                <DropdownMenuItem key={opcao.id} className={atual ? "min-h-toque bg-selecao font-semibold" : "min-h-toque"} label={opcao.nome} aria-current={atual || undefined}
                  onClick={() => escolher("cidade", opcao.id)}>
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
