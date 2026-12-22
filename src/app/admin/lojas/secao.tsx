import { ChevronDown } from "lucide-react";

export function Secao({ titulo, children, perigo = false }: { titulo: string; children: React.ReactNode; perigo?: boolean }) {
  return (
    <details className="@container/painel min-w-0 rounded-card border border-borda bg-cartao px-3 open:pb-3 @max-3xs/area:px-1.5 [&[open]>summary>svg]:rotate-180">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-beringela [&::-webkit-details-marker]:hidden">
        <h2 className={perigo ? "text-perigo" : undefined}>{titulo}</h2>
        <ChevronDown className="size-4 shrink-0" aria-hidden />
      </summary>
      <div className="pt-2 max-[19rem]:[&_button]:max-w-full max-[19rem]:[&_button]:px-1">{children}</div>
    </details>
  );
}
