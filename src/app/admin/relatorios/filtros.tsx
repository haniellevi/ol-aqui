"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useState } from "react";
import { estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { LINK_ADMIN_RELATORIOS } from "@/lib/rotas";

// Filtros da tela 15 (período e região). Vai pelo endereço (?de=&ate=&regiao=), então o link pode ser
// guardado ou mandado para alguém. O botão mostra "Carregando…" e trava até a página nova chegar.

export function FiltrosRelatorio({
  de,
  ate,
  regiao,
  regioes,
}: {
  de: string;
  ate: string;
  regiao: string | null;
  regioes: { id: string; nome: string }[];
}) {
  const [carregando, setCarregando] = useState(false);
  // Voltar pelo navegador pode trazer a página guardada com o botão ainda girando
  useEffect(() => {
    const destravar = () => setCarregando(false);
    window.addEventListener("pageshow", destravar);
    return () => window.removeEventListener("pageshow", destravar);
  }, []);
  return (
    <form method="get" action={LINK_ADMIN_RELATORIOS} onSubmit={() => setCarregando(true)} className="grid grid-cols-1 items-end gap-2 @2xs/painel:grid-cols-2 @3xl/painel:grid-cols-5">
      <label className="min-w-0 text-sm font-semibold text-beringela">
        De
        <input type="date" name="de" defaultValue={de} required className={`${estiloCampo} @max-xs/painel:px-1`} />
      </label>
      <label className="min-w-0 text-sm font-semibold text-beringela">
        Até
        <input type="date" name="ate" defaultValue={ate} required className={`${estiloCampo} @max-xs/painel:px-1`} />
      </label>
      <label className="col-span-full min-w-0 text-sm font-semibold text-beringela @3xl/painel:col-span-2">
        Região
        <NativeSelect name="regiao" defaultValue={regiao ?? ""} className="mt-1 max-[19rem]:[&_select]:pr-6 max-[19rem]:[&_select]:pl-1 max-[19rem]:[&_svg]:right-1">
          <option value="">Todas as regiões</option>
          {regiao && !regioes.some((r) => r.id === regiao) && <option value={regiao}>Região escolhida</option>}
          {regioes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </NativeSelect>
      </label>
      <Botao type="submit" tamanho="acao" carregando={carregando} textoCarregando="Carregando…" className="col-span-full w-full px-2 @3xl/painel:col-span-1">
        Aplicar filtros
      </Botao>
    </form>
  );
}
