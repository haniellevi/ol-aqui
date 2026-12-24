"use client";

import { Lightbulb } from "lucide-react";
import { Campo } from "@/components/ui/campo";
import { salvarPreco } from "@/app/(conta)/anunciar/actions";
import { AvisoErro } from "./aviso-erro";
import { useCampoRascunho } from "./campo-rascunho";
import { useEnvioAnuncio } from "./enviar";
import { BarraContinuar, BotaoPasso } from "./barra-continuar";

// Passo 4 · Preço: teclado de número com "R$" fixo, "A combinar" e "Aceito troca".
// A dica "Parecidos na região" só aparece quando o banco tem anúncios suficientes.
// Na edição aparece "Preço antes" (opcional): quem baixou o preço diz quanto era e o card mostra riscado.

const CAIXA =
  "flex min-h-toque cursor-pointer items-center gap-3 rounded-card border border-borda bg-cartao px-3 py-2 text-base font-semibold " +
  "text-beringela hover:bg-fundo has-[:checked]:border-beringela has-[:checked]:bg-selecao has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-laranja-escuro";

function paraTexto(centavos: number | null): string {
  return centavos == null ? "" : (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function FormPreco({
  id,
  editar,
  daRevisao,
  assistente,
  formId,
  precoInicial,
  aCombinarInicial,
  aceitaTrocaInicial,
  dicaFaixa,
  precoAntesInicial,
}: {
  id: string;
  editar: boolean;
  daRevisao?: boolean;
  assistente?: string;
  formId: string;
  precoInicial: number | null;
  aCombinarInicial: boolean;
  aceitaTrocaInicial: boolean;
  /** Texto pronto, ex.: "R$ 8 mil a R$ 11 mil" (null = sem dados suficientes). */
  dicaFaixa: string | null;
  /** Só na edição. undefined = campo indisponível (banco ainda sem a coluna): não mostra. */
  precoAntesInicial?: number | null;
}) {
  const [estado, onSubmit, enviando, enviar] = useEnvioAnuncio(salvarPreco);
  const [preco, setPreco] = useCampoRascunho(id, formId, "preco", paraTexto(precoInicial));
  const [aCombinar, setACombinar] = useCampoRascunho(id, formId, "aCombinar", aCombinarInicial);
  const [troca, setTroca] = useCampoRascunho(id, formId, "troca", aceitaTrocaInicial);
  const [antes, setAntes] = useCampoRascunho(id, formId, "antes", paraTexto(precoAntesInicial ?? null));
  const mostrarAntes = editar && precoAntesInicial !== undefined;

  return (
    <form id={formId} action={enviar} onSubmit={onSubmit} aria-busy={enviando} inert={enviando} className="flex flex-col gap-3 md:gap-4" noValidate>
      {assistente && <input type="hidden" name="assistente" value={assistente} />}
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="editar" value={editar ? "1" : ""} />

      <AvisoErro mensagem={estado?.erro?.mensagem} />

      <Campo

        tamanho="toque"
        rotulo="Preço"
        name="preco"
        prefixo="R$"
        value={aCombinar ? "" : preco}
        onChange={(e) => setPreco(e.target.value)}
        maxLength={30}
        dica="Ex.: 1.500,50"
        inputMode="decimal"
        autoComplete="off"
        enterKeyHint="done"
        placeholder={aCombinar ? "A combinar" : "0"}
        disabled={aCombinar}
        erro={estado?.campos?.preco}
        className="[&_input]:font-semibold md:[&_input]:text-xl"
      />

      {mostrarAntes && (
        <>
          <input type="hidden" name="tem_preco_antes" value="1" />
          <Campo
            tamanho="toque"
            rotulo="Preço antes"
            opcional
            name="preco_antes"
            prefixo="R$"
            value={aCombinar ? "" : antes}
            onChange={(e) => setAntes(e.target.value)}
            maxLength={30}
            dica="Baixou o preço? Coloque quanto era. Ele aparece riscado no anúncio."
            inputMode="decimal"
            autoComplete="off"
            enterKeyHint="done"
            placeholder={aCombinar ? "" : "0"}
            disabled={aCombinar}
            erro={estado?.campos?.preco_antes}
          />
        </>
      )}

      {dicaFaixa && (
        <p className="flex gap-2 rounded-card bg-selecao p-2 text-sm md:p-3">
          <Lightbulb className="mt-0.5 size-5 shrink-0 text-beringela" aria-hidden />
          <span>
            Parecidos na região: <strong className="tabular-nums">{dicaFaixa.replaceAll("R$ ", "R$\u00a0")}</strong>
          </span>
        </p>
      )}

      <div className="flex flex-col gap-2">
        <label className={CAIXA}>
          <input
            type="checkbox"
            name="a_combinar"
            checked={aCombinar}
            onChange={(e) => setACombinar(e.target.checked)}
            className="size-6 shrink-0 accent-beringela"
          />
          A combinar
        </label>
        <label className={CAIXA}>
          <input
            type="checkbox"
            name="aceita_troca"
            checked={troca}
            onChange={(e) => setTroca(e.target.checked)}
            className="size-6 shrink-0 accent-beringela"
          />
          Aceito troca
        </label>
      </div>

      <BarraContinuar>
        <BotaoPasso editar={editar} daRevisao={daRevisao} salvando={enviando} />
      </BarraContinuar>
    </form>
  );
}
