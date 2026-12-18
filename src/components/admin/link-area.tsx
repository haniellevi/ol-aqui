import Link from "next/link";
import type { ComponentProps } from "react";

// Ao trocar o histórico pelo resumo ou voltar da ficha de um usuário,
// o GET direto evita que o painel permaneça na tela anterior.
export function LinkArea({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  return href === "/admin" || href === "/admin/usuarios"
    ? <a href={href} {...props} />
    : <Link href={href} prefetch={false} {...props} />;
}
