import { Skeleton } from "@/components/ui/skeleton";

// Enquanto os relatórios carregam (ao trocar período ou região): caixas cinzas no lugar dos blocos.
export default function Carregando() {
  return (
    <div role="status" aria-label="Carregando os relatórios" className="space-y-6">
      <Skeleton className="h-8 w-48 rounded-card" />
      <Skeleton className="h-40 rounded-card" />
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-48 rounded-card" />
      ))}
    </div>
  );
}
