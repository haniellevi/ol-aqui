"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { UserRound } from "lucide-react";
import { enderecoEntrar } from "@/lib/voltar-depois-de-entrar";

// "Entrar" do cabeçalho: volta à página em que a pessoa está. É calculado no aparelho porque o
// cabeçalho fica no layout, que não roda de novo quando ela troca de página pelo menu.

function Aparencia({ href, className }: { href: string; className: string }) {
  return (
    <Link href={href} prefetch={false} aria-label="Entrar" className={className}>
      <UserRound className="size-5 shrink-0" aria-hidden /> <span className="hidden min-[360px]:inline">Entrar</span>
    </Link>
  );
}

function ComVolta({ className }: { className: string }) {
  const rota = usePathname();
  const busca = useSearchParams().toString();
  return <Aparencia href={enderecoEntrar(busca ? `${rota}?${busca}` : rota)} className={className} />;
}

export function LinkEntrar({ className }: { className: string }) {
  return (
    <Suspense fallback={<Aparencia href="/entrar" className={className} />}>
      <ComVolta className={className} />
    </Suspense>
  );
}
