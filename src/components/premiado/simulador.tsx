"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Campo } from "@/components/ui/campo";
import { maisProximo } from "@/lib/premiado/regras";

// Números inventados, fixos. 00010 e 00020 ficam à mesma distância de 00015: é o exemplo do empate.
const EXEMPLOS = ["00010", "00020", "07315", "33690", "58204", "91467"];

/** O que dizer, e quem vence, para o que a pessoa digitou. Sem 5 dígitos certos, ninguém vence. */
function conferir(digitado: string): { texto: string; vencedor: string | null } {
  if (!digitado) return { texto: "O vencedor aparece aqui.", vencedor: null };
  if (digitado.length < 5) return { texto: "Digite os 5 números.", vencedor: null };
  // A Loteria Federal publica 6: cortar calado mostraria um vencedor errado para quem cola o resultado.
  if (digitado.length > 5) return { texto: `Use só os 5 últimos: ${digitado.slice(-5)}.`, vencedor: null };
  const vencedor = maisProximo(EXEMPLOS, digitado)!;
  const longe = (n: string) => Math.abs(Number(n) - Number(digitado));
  const empate = EXEMPLOS.find((n) => n !== vencedor && longe(n) === longe(vencedor));
  return {
    vencedor,
    texto: empate ? `O ${empate} e o ${vencedor} ficaram a ${longe(vencedor).toLocaleString("pt-BR")} de distância. Vence o maior: ${vencedor}.`
      : longe(vencedor) === 0 ? `Vence o ${vencedor}, igual ao resultado.`
        : `Vence o ${vencedor}, a ${longe(vencedor).toLocaleString("pt-BR")} de distância.`,
  };
}

/** A pessoa digita um resultado e vê qual dos números de exemplo venceria (DESIGN.md, seção 9). */
export function Simulador() {
  const [digitado, setDigitado] = useState("");
  const { texto, vencedor } = conferir(digitado);
  return (
    <section aria-labelledby="titulo-simulador" className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 md:p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 id="titulo-simulador" className="text-lg font-semibold text-beringela">Veja como sai o ganhador</h2>
        <Badge variant="secondary">Exemplo</Badge>
      </div>
      <p className="text-base">Imagine que estes são os números de todo mundo. Digite um resultado e veja qual vence.</p>
      <ul aria-label="Números de exemplo" className="grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
        {EXEMPLOS.map((n) => (
          <li key={n} className={`flex items-center justify-center gap-1 rounded-campo border px-1 py-1 text-base font-semibold text-beringela tabular-nums ${n === vencedor ? "border-laranja-escuro bg-selecao" : "border-borda"}`}>
            {n === vencedor && <Check className="size-4 shrink-0" aria-hidden />}{n}
          </li>
        ))}
      </ul>
      <Campo name="resultado" rotulo="5 últimos números do resultado" tamanho="toque" inputMode="numeric" autoComplete="off"
        value={digitado} onChange={(e) => setDigitado(e.target.value.replace(/\D/g, ""))} />
      <p role="status" className="min-h-6 text-base font-semibold tabular-nums">{texto}</p>
    </section>
  );
}
