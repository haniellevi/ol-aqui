import "server-only";
import { seguro } from "@/lib/dados/seguro";
import { supabaseAdmin } from "@/lib/supabase/admin";

// Situação de "pode abrir documentos" de cada pessoa da equipe. Não muda nada.
// Leitura pelo servidor: quem está logado não tem acesso à coluna perfis.ver_documentos.
// Só chame depois de exigirAdmin().
export async function listarPermissaoDocumentos(ids: string[]): Promise<Record<string, boolean> | null> {
  if (!ids.length) return {};
  return seguro(async () => {
    const { data, error } = await supabaseAdmin().from("perfis").select("id, ver_documentos").in("id", ids);
    if (error || !data) return null;
    return Object.fromEntries((data as { id: string; ver_documentos: boolean | null }[]).map((p) => [p.id, p.ver_documentos === true]));
  }, null);
}
