import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { seguro } from "@/lib/dados/seguro";

// Situação de "pode abrir documentos" de cada pessoa da equipe. Leitura com o token de quem está na tela:
// o banco libera a coluna para quem é da equipe (política "equipe suporte perfis"). Não muda nada.
export async function listarPermissaoDocumentos(supabase: SupabaseClient, ids: string[]): Promise<Record<string, boolean> | null> {
  if (!ids.length) return {};
  return seguro(async () => {
    const { data, error } = await supabase.from("perfis").select("id, ver_documentos").in("id", ids);
    if (error || !data) return null;
    return Object.fromEntries((data as { id: string; ver_documentos: boolean | null }[]).map((p) => [p.id, p.ver_documentos === true]));
  }, null);
}
