"use client";

import { useState } from "react";
import { ArrowLeft, Check, ChevronRight, Search } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { Chip } from "@/components/ui/chip";
import { Folha, FolhaContent, FolhaHeader, FolhaTitle, FolhaTrigger } from "@/components/ui/folha";
import { categoriasPedido, type GrupoPedido, type OpcaoPedido } from "@/lib/categoria-pedido";

type Props = {
  grupos: GrupoPedido[];
  indicadas: OpcaoPedido[];
  geral?: OpcaoPedido;
  atual: OpcaoPedido | null;
  automatica: boolean;
  erro: string | null;
  onEscolher: (id: string) => void;
};

export function CategoriaPedido({ grupos, indicadas, geral, atual, automatica, erro, onEscolher }: Props) {
  const [aberta, setAberta] = useState(false);
  const alternativas = !atual && indicadas.length > 0;
  const rotulo = automatica ? "Categoria sugerida" : alternativas ? "Qual categoria?" : "Categoria";
  return (
    <div className="flex min-w-0 flex-col gap-1" role="group" aria-labelledby="rotulo-categoria">
      <span id="rotulo-categoria" className="text-facil font-semibold text-texto" role="status">
        {rotulo}
        <span className="sr-only"> {atual?.nome ?? indicadas.map((c) => c.nome).join(", ")}</span>
      </span>
      {alternativas && (
        <div className="flex flex-wrap gap-2">
          {indicadas.map((c) => (
            <Chip key={c.id} tamanho="grande" className="max-w-full px-3 whitespace-normal" onClick={() => onEscolher(c.id)}>
              {c.nome}
            </Chip>
          ))}
        </div>
      )}
      <Folha open={aberta} onOpenChange={setAberta}>
        <FolhaTrigger
          name="categoria"
          aria-invalid={!!erro}
          aria-describedby={erro ? "erro-categoria" : undefined}
          render={
            <Botao tamanho="grande" variante={alternativas ? "texto" : "secundario"} className="flex-nowrap justify-start px-3 [&>span:last-child]:flex-1" icone={atual ? <Check /> : <Search />}>
              {atual ? (
                <>
                  <span className="flex-1 text-left">{atual.nome}</span>
                  <span className="text-base text-laranja-escuro">Alterar</span>
                </>
              ) : alternativas ? "Outra categoria" : "Escolher categoria"}
            </Botao>
          }
        />
        <FolhaContent>
          <FolhaHeader><FolhaTitle>Escolher categoria</FolhaTitle></FolhaHeader>
          <FiltroCategorias grupos={grupos} geral={geral} onEscolher={(id) => { onEscolher(id); setAberta(false); }} />
        </FolhaContent>
      </Folha>
      {erro && <p id="erro-categoria" role="alert" className="text-facil font-semibold text-perigo">{erro}</p>}
    </div>
  );
}

const POR_VEZ = 6;

function FiltroCategorias({ grupos, geral, onEscolher }: Pick<Props, "grupos" | "geral" | "onEscolher">) {
  const [filtro, setFiltro] = useState("");
  const [grupo, setGrupo] = useState<GrupoPedido | null>(null);
  const [limite, setLimite] = useState(POR_VEZ);
  const filtrando = filtro.trim() !== "";
  const opcoes = filtrando ? categoriasPedido(grupos, "", filtro).opcoes : grupo?.filhas ?? grupos;
  return (
    <>
      <Campo tamanho="grande" rotulo="Filtrar por produto ou categoria" name="filtro-categoria" value={filtro}
        maxLength={80} autoComplete="off" type="search"
        onChange={(e) => { setFiltro(e.target.value); setGrupo(null); setLimite(POR_VEZ); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (filtrando && opcoes.length === 1) onEscolher(opcoes[0].id);
          }
        }}
      />
      <div className="flex min-w-0 flex-col gap-2">
        {grupo && (
          <>
            <Botao variante="texto" tamanho="grande" icone={<ArrowLeft />} onClick={() => { setGrupo(null); setLimite(POR_VEZ); }}>Voltar aos grupos</Botao>
            <Botao variante="secundario" tamanho="grande" onClick={() => onEscolher(grupo.id)}>Usar {grupo.nome}</Botao>
          </>
        )}
        {opcoes.length === 0 && <p role="status" className="text-facil text-texto-suave">Nenhuma categoria encontrada. Troque ou limpe o filtro.</p>}
        {opcoes.slice(0, limite).map((opcao) => {
          const abrir = !grupo && !filtrando && grupos.find((g) => g.id === opcao.id && g.filhas.length);
          return (
            <Botao key={opcao.id} variante="secundario" tamanho="grande" className="justify-start px-3 text-left"
              icone={abrir ? <ChevronRight /> : undefined}
              onClick={() => {
                if (!abrir) return onEscolher(opcao.id);
                setGrupo(abrir);
                setLimite(POR_VEZ);
              }}
            >
              {opcao.nome}
            </Botao>
          );
        })}
        {opcoes.length > limite && <Botao variante="texto" tamanho="grande" onClick={() => setLimite(limite + POR_VEZ)}>Ver mais categorias</Botao>}
        {geral && !opcoes.some((o) => o.id === geral.id) && (
          <Botao variante="texto" tamanho="grande" onClick={() => onEscolher(geral.id)}>Usar {geral.nome}</Botao>
        )}
      </div>
    </>
  );
}
