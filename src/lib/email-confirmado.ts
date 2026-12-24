import "server-only";
import { currentUser } from "@clerk/nextjs/server";

/** O e-mail principal da conta foi confirmado no Clerk? Erro de consulta sobe para quem chamou. */
export async function emailConfirmado(): Promise<boolean> {
  const usuario = await currentUser();
  const principal = usuario?.emailAddresses.find((e) => e.id === usuario.primaryEmailAddressId);
  return principal?.verification?.status === "verified";
}
