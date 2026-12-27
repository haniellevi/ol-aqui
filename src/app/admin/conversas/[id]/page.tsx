import { exigirTela } from "@/lib/admin/equipe";
import { Aviso, Titulo } from "@/components/admin/ui";
import { CartaoMensagem } from "@/components/conversas/cartao-mensagem";
import { classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { lerConversaAdmin } from "@/lib/dados/conversas";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conversa denunciada" };

// Leitura da equipe: só conversa denunciada. O banco registra cada leitura (conversa_leituras_admin).
export default async function ConversaDenunciada({ params }: { params: Promise<{ id: string }> }) {
  await exigirTela("moderacao");
  const { id } = await params;
  const r = await lerConversaAdmin(id);
  const voltar = <a href="/admin/moderacao#denuncias" className={classesBotao("texto", false, "max-w-full px-1 text-sm", "toque")}>Voltar às denúncias</a>;
  return <div className="max-w-2xl space-y-2 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <Titulo>Conversa denunciada</Titulo>
      {(!r.ok || r.mensagens.length > 0) && voltar}
    </div>
    {!r.ok ? <Aviso tipo="erro">{r.erro}</Aviso> : r.mensagens.length === 0 ?
      <Vazio titulo="Esta conversa não tem mensagens." texto="Esta leitura fica registrada.">{voltar}</Vazio> :
      <>
        <p className="text-sm text-texto-suave">Esta leitura fica registrada. Leia só o necessário para decidir a denúncia.</p>
        <ol className="flex flex-col gap-2">
          {r.mensagens.map((m) => <CartaoMensagem key={m.id} m={m} meuLado={null} autorNome={m.lado === "sistema" ? null : `${m.autor_nome ?? "Usuário excluído"} (${m.lado === "loja" ? "loja" : "cliente"})`} />)}
        </ol>
      </>}
  </div>;
}
