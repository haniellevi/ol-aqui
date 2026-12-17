import Link from "next/link";
import type { ComponentProps } from "react";

// O resumo também pode substituir o histórico na mesma rota. O GET direto
// evita deixar o relatório anterior na tela durante essa troca de filtros.
export function LinkArea({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return href === "/admin"
    ? <a href={href} {...props} />
    : <Link href={href} prefetch={false} {...props} />;
}
