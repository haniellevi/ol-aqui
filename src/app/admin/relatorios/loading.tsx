import { Skeleton } from "@/components/ui/skeleton";

// Enquanto os relatórios carregam (ao trocar período ou região): caixas cinzas no lugar dos blocos.
export default function Carregando() {
  return (
    <div role="status" aria-label="Carregando os relatórios" className="space-y-2">
      <Skeleton className="h-8 w-36 max-w-full rounded-card" />
      <Skeleton className="h-16 rounded-card" />
      {[0, 1, 2, 3, 4].map((i) => (
        <Skeleton key={i} className="h-14 rounded-card" />
      ))}
    </div>
  );
}
