import { LinkArea } from "@/components/admin/link-area";
import { Aviso } from "@/components/admin/ui";

export const link = "inline-flex min-h-toque min-w-toque items-center text-sm font-semibold text-laranja-escuro underline";

export function Falha({ href, children }: { href: string; children: React.ReactNode }) {
  return <Aviso tipo="erro">{children}<LinkArea className={link} href={href}>Tentar novamente</LinkArea></Aviso>;
}
