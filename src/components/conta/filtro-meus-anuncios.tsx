"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { NativeSelect } from "@/components/ui/native-select";
import { ABAS_ANUNCIOS } from "./situacao-anuncios";

export function FiltroMeusAnuncios({ aba, contagem }: { aba: string; contagem: Record<string, number> }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return <label className="flex min-h-toque items-center gap-3 sm:hidden @max-2xs/conta:flex-col @max-2xs/conta:items-start @max-2xs/conta:gap-1">
    <span className="text-rotulo font-semibold">Situação<span className="sr-only"> dos anúncios</span></span>
    <NativeSelect name="situacao" className="[&>select]:min-h-toque!" key={aba} defaultValue={aba} disabled={pendente}
      onChange={(e) => {
        const destino = e.target.value;
        iniciar(() => router.push(`/minha-conta/anuncios?aba=${destino}`, { scroll: false }));
      }}>
      {ABAS_ANUNCIOS.map((a) => <option key={a.chave} value={a.chave}>{a.nome} ({contagem[a.chave]})</option>)}
    </NativeSelect>
  </label>;
}
