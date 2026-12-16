import type { ReactNode } from "react";
import { Chip } from "@/components/ui/chip";
import { Voltar } from "@/components/ui/voltar";
import { AtualizarRadar } from "./atualizar-radar";

export type AbaRadar = "meus" | "regiao" | "propostas";

const ROTULOS = {
  meus: ["Meus pedidos", "Meus pedidos"],
  regiao: ["Região", "Pedidos na região"],
  propostas: ["Propostas", "Minhas propostas"],
};

export function CabecalhoRadar({ abas, children }: { abas?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-2 border-b border-borda bg-cartao px-4 py-2 md:gap-3">
      <div className="@container flex flex-wrap items-center gap-2">
        <Voltar compacto />
        <h1 className="grow text-titulo font-semibold text-beringela">
          Radar<span className="sr-only @xs:not-sr-only"> de Negócios</span>
        </h1>
        <AtualizarRadar tamanho="toque" className="max-w-full px-2" />
      </div>
      {abas}
      {children}
    </header>
  );
}

// Os três destinos ficam visíveis mesmo no celular. O nome completo identifica cada link para leitores de tela.
export function AbasRadar({ atual, abas }: { atual: AbaRadar; abas: AbaRadar[] }) {
  if (abas.length < 2) return null;
  return (
    <nav aria-label="Partes do Radar" className="flex flex-wrap gap-2">
      {abas.map((a) => (
        <Chip key={a} href={`/radar?aba=${a}`} prefetch={false} aria-label={ROTULOS[a][1]} ativo={a === atual} tamanho="toque" className="grow justify-center text-center sm:grow-0">
          <span className="sm:hidden">{ROTULOS[a][0]}</span>
          <span className="hidden sm:inline">{ROTULOS[a][1]}</span>
        </Chip>
      ))}
    </nav>
  );
}
