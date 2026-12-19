import { MessageSquareText, RefreshCw } from "lucide-react";
import { exigirAdmin } from "@/lib/admin/auth";
import { inteiro, quando } from "@/lib/admin/formato";
import { Cartao, Titulo } from "@/components/admin/ui";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { LINK_ADMIN_MENSAGENS } from "@/lib/rotas";
import { CANAIS_ATIVOS, NOME_CANAL, type ModeloMensagem } from "@/lib/tipos-relatorios";
import { LinhaMensagem } from "./form-modelo";

export const metadata = { title: "Mensagens automáticas" };

const COLUNAS = "id, canal, nome, quando, variaveis, titulo, texto, titulo_padrao, texto_padrao, ativo, atualizado_em";

export default async function MensagensPage() {
  const { supabase } = await exigirAdmin();
  const { data, error } = await supabase.from("modelos_mensagem").select(COLUNAS).in("canal", CANAIS_ATIVOS).order("ordem").order("canal");
  const modelos = (data ?? []) as Omit<ModeloMensagem, "chave" | "ordem" | "atualizado_por">[];
  const ligadas = modelos.filter(m => m.ativo).length;
  const resumo = modelos.length === 1 ? "1 mensagem" : `${inteiro(modelos.length)} mensagens`;
  const canal = CANAIS_ATIVOS.length === 1 ? NOME_CANAL[CANAIS_ATIVOS[0]] : null;

  return (
    <>
      <Titulo sub={!error && modelos.length ? `${canal ? canal + " · " : ""}${resumo} · ${inteiro(ligadas)} ${ligadas === 1 ? "ligada" : "ligadas"}` : undefined}>
        Mensagens automáticas
      </Titulo>
      {error ? (
        <Vazio titulo="Não foi possível carregar as mensagens" icone={<RefreshCw />}>
          <a href={LINK_ADMIN_MENSAGENS} className={classesBotao("secundario", false, "", "toque")}>Tentar de novo</a>
        </Vazio>
      ) : modelos.length === 0 ? (
        <Vazio titulo="Nenhuma mensagem cadastrada" texto="Os avisos aparecerão aqui quando estiverem disponíveis." icone={<MessageSquareText />}>
          <Botao href="/admin" variante="secundario" tamanho="toque">Voltar ao resumo</Botao>
        </Vazio>
      ) : (
        <Cartao aria-label="Mensagens por evento" className="divide-y divide-borda py-0 [overflow-wrap:anywhere]">
          {modelos.map(({ titulo_padrao, texto_padrao, atualizado_em, ...modelo }) => (
            <LinhaMensagem key={modelo.id} modelo={modelo} canal={canal ? undefined : NOME_CANAL[modelo.canal]}
              atualizado={quando(atualizado_em)} original={(modelo.titulo ?? "") === (titulo_padrao ?? "") && modelo.texto === texto_padrao} />
          ))}
        </Cartao>
      )}
    </>
  );
}
