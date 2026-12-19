import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export function Resumo({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <summary className={cn("flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 rounded-campo py-1 text-sm font-semibold text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden [[open]>&>svg]:rotate-180", className)}>
      <span className="min-w-0">{children}</span>
      <ChevronDown aria-hidden className="size-4 shrink-0" />
    </summary>
  );
}
