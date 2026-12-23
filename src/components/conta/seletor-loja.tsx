import { formatarNome } from "@/lib/formatar-nome";
import { Store } from "lucide-react";
import { escolherLoja } from "@/app/(conta)/_loja/actions";
import { Botao } from "@/components/ui/botao";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import type { LojaOpcao } from "@/lib/dados/loja-ativa";

/**
 * Etapa P5b: "Trabalhando na loja X" com troca de loja. Só aparece para quem cuida de mais de uma
 * loja (a própria e as que ajuda). Funciona sem JavaScript (formulário comum).
 */
export function SeletorLoja({ lojas, atual, voltar }: { lojas: LojaOpcao[]; atual: LojaOpcao | null; voltar: "/minha-conta/anuncios" | "/anunciar" | "/minha-conta/loja" }) {
  if (!atual) return null;
  const vinculo = !atual.dono && <span className="block text-sm [overflow-wrap:anywhere] text-texto-suave">Você é gerente · Proprietário: {atual.responsavel ?? "nome indisponível"}</span>;
  if (lojas.length < 2) return vinculo ? <p className="text-base [overflow-wrap:anywhere]"><strong>{formatarNome(atual.nome)}</strong>{vinculo}</p> : null;
  return (
    <form action={escolherLoja} className="flex flex-col gap-2 rounded-card border border-borda bg-cartao p-3 sm:flex-row sm:items-end @max-3xs/conta:-mx-3 @max-3xs/anunciar:px-1 @max-3xs/conta:px-0.5">
      <input type="hidden" name="voltar" value={voltar} />
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-start gap-1 text-sm text-texto-suave">
          <Store className="mt-0.5 size-4 shrink-0 @max-3xs/anunciar:hidden @max-3xs/conta:hidden" aria-hidden />
          <span className="min-w-0 [overflow-wrap:anywhere]">
            Trabalhando na loja <strong className="text-texto">{formatarNome(atual.nome)}</strong>
            {vinculo}
          </span>
        </span>
        <NativeSelect className="@max-3xs/conta:tracking-tight" name="loja" defaultValue={atual.id} aria-label="Escolher a loja">
          {lojas.map((l) => (
            <NativeSelectOption key={l.id} value={l.id}>{l.dono ? `${formatarNome(l.nome)} (sua loja)` : formatarNome(l.nome)}</NativeSelectOption>
          ))}
        </NativeSelect>
      </label>
      <Botao type="submit" variante="secundario" tamanho="toque" className="sm:w-fit">Trocar de loja</Botao>
    </form>
  );
}
