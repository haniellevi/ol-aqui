import { auth } from "@clerk/nextjs/server";
import { SessaoMensagens } from "@/components/conta/avisos-conta";

export default async function LayoutMensagens({ children }: { children: React.ReactNode }) {
  const { userId } = await auth.protect();
  return <SessaoMensagens usuario={userId}>{children}</SessaoMensagens>;
}
