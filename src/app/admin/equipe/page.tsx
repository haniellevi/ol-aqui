import { ChevronDown, ShieldCheck, UserPlus, Users } from "lucide-react";
import { Aviso, Cartao, Titulo } from "@/components/admin/ui";
import { Badge, type TomSelo } from "@/components/ui/badge";
import { classesBotao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { eSuperAdmin, exigirAdmin } from "@/lib/admin/auth";
import { inteiro, quando } from "@/lib/admin/formato";
import { listarEquipe, listarRegioes } from "@/lib/dados/equipe";
import { telefone } from "@/lib/formato";
import { LINK_ADMIN_EQUIPE } from "@/lib/rotas";
import { NOME_PAPEL, O_QUE_FAZ, PAPEIS, type MembroEquipe, type Papel, type Regiao } from "@/lib/tipos-equipe";
import { listarPermissaoDocumentos } from "./documentos";
import { BuscaConta, FormDesativar, FormDocumentos, FormPapel } from "./formularios";

export const metadata = { title: "Equipe e permissões" };

const COR_PAPEL: Record<Papel, TomSelo> = {
  administrador: "default",
  moderador: "secondary",
  financeiro: "success",
  suporte: "secondary",
  franqueado: "warning",
};

const abrir = "flex min-h-toque cursor-pointer list-none items-center gap-2 rounded-campo py-1 font-semibold text-beringela hover:bg-selecao [&::-webkit-details-marker]:hidden";
const seta = <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />;
const atualizar = <a href={LINK_ADMIN_EQUIPE} className={classesBotao("texto", false, "max-w-full px-1 text-sm", "toque")}>Tentar novamente</a>;

function Membro({ m, eu, regioes, documentos, principal }: { m: MembroEquipe; eu: boolean; regioes: Regiao[]; documentos: boolean | null; principal: boolean }) {
  const regiao = m.papel === "franqueado" ? m.regiao_nome || "Região não informada" : null;
  return (
    <li className="py-1">
      <details id={`membro-${m.usuario_id}`} className="group">
        <summary className={abrir}>
          <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2 gap-y-1">
            <span className="min-w-0 text-sm">
              {m.nome}{eu && " (você)"}
              <span className="block text-legenda font-normal text-texto-suave">
                {regiao ? `Região · ${regiao}` : m.cidade || (m.ativo ? "Desde" : "Saiu em") + " " + quando(m.ativo ? m.criado_em : m.desativado_em)}
              </span>
            </span>
            <Badge className="@max-3xs/painel:px-1" variant={m.ativo ? COR_PAPEL[m.papel] : "secondary"}>
              {NOME_PAPEL[m.papel]}
            </Badge>
          </span>
          {seta}
        </summary>
        <div className="space-y-2 pt-1 pb-2 text-sm">
          <p>{[m.whatsapp ? telefone(m.whatsapp) : "Sem celular no cadastro", regiao && m.cidade].filter(Boolean).join(" · ")}</p>
          <p className="text-legenda text-texto-suave">
            {m.ativo ? "Na equipe desde" : "Saiu em"} {quando(m.ativo ? m.criado_em : m.desativado_em)}
            {m.ativo
              ? m.adicionado_por_nome && ` · Adicionado por ${m.adicionado_por_nome}`
              : ` · Removido por ${m.desativado_por_nome ?? "sistema"}`}
            {m.observacao && ` · ${m.observacao}`}
          </p>
          {m.ativo && (
            <p>
              Pode abrir documentos: <strong>{documentos === null ? "não deu para ver agora" : documentos ? "Sim" : "Não"}</strong>
            </p>
          )}
          {eu ? (
            <p>{principal ? "Ninguém muda o próprio acesso pelo painel." : "Peça ao administrador principal para alterar seu acesso."}</p>
          ) : !principal && m.ativo ? (
            <p>Só o administrador principal muda ou tira quem já é da equipe.</p>
          ) : (
            <>
              <FormPapel
                usuarioId={m.usuario_id}
                nome={m.nome}
                papelAtual={m.ativo ? m.papel : null}
                regiaoAtual={m.microrregiao_id}
                regioes={regioes}
                rotulo={m.ativo ? "Salvar papel" : "Reativar acesso"}
                principal={principal}
              />
              {m.ativo && principal && documentos !== null && <FormDocumentos usuarioId={m.usuario_id} nome={m.nome} permitido={documentos} />}
              {m.ativo && <FormDesativar usuarioId={m.usuario_id} nome={m.nome} />}
            </>
          )}
        </div>
      </details>
    </li>
  );
}

export default async function EquipePage() {
  const { supabase, userId } = await exigirAdmin();
  const [membros, regioes, principal] = await Promise.all([listarEquipe(supabase), listarRegioes(supabase), eSuperAdmin(supabase)]);
  const ativos = (membros ?? []).filter((m) => m.ativo);
  const sairam = (membros ?? []).filter((m) => !m.ativo);
  const permissoes = await listarPermissaoDocumentos(supabase, ativos.map((m) => m.usuario_id));
  const lista = (pessoas: MembroEquipe[]) => (
    <ul className="divide-y divide-borda">
      {pessoas.map((m) => (
        <Membro key={m.usuario_id} m={m} eu={m.usuario_id === userId} regioes={regioes} principal={principal}
          documentos={permissoes === null ? null : permissoes[m.usuario_id] === true} />
      ))}
    </ul>
  );

  return (
    <div className="space-y-2 [overflow-wrap:anywhere]">
      <Titulo>Equipe e permissões</Titulo>
      <div className="grid items-start gap-2 lg:grid-cols-2 lg:gap-4">
        <Cartao className="divide-y divide-borda py-1">
          <details id="permissoes" className="group py-1">
            <summary className={abrir}>
              <ShieldCheck aria-hidden className="hidden size-4 shrink-0 @3xs/painel:block" />
              <span className="min-w-0 flex-1">Permissões por papel</span>
              {seta}
            </summary>
            <dl className="divide-y divide-borda text-sm">
              {PAPEIS.map((p) => (
                <div key={p} className="py-2">
                  <dt className="font-semibold text-beringela">{NOME_PAPEL[p]}</dt>
                  <dd className="text-texto-suave">{O_QUE_FAZ[p]}</dd>
                </div>
              ))}
            </dl>
            <p className="pb-2 text-legenda text-texto-suave">Só o administrador principal muda ou tira quem é da equipe e cria administrador. A equipe precisa manter pelo menos um administrador. Toda mudança fica no histórico.</p>
          </details>
          {membros && (
            <details id="adicionar" className="group py-1">
              <summary className={abrir}>
                <UserPlus aria-hidden className="hidden size-4 shrink-0 @3xs/painel:block" />
                <span className="min-w-0 flex-1">Adicionar à equipe</span>
                {seta}
              </summary>
              <BuscaConta regioes={regioes} euId={userId} principal={principal} ativos={Object.fromEntries(ativos.map((m) => [m.usuario_id, m.papel]))} />
            </details>
          )}
        </Cartao>

        <div className="min-w-0 space-y-2">
          {membros === null ? (
            <Aviso tipo="erro">Não foi possível carregar a equipe. {atualizar}</Aviso>
          ) : (
            <Cartao aria-labelledby="na-equipe" className="py-1 @max-3xs/area:px-2">
              <h2 id="na-equipe" className="border-b border-borda py-2 text-lg font-semibold text-beringela">
                Com acesso ({inteiro(ativos.length)})
              </h2>
              {ativos.length > 0 && (
                <p className="pt-2 text-legenda text-texto-suave">Pode abrir documentos só vale quando a chave documentos.acesso_restrito estiver ligada em Configurações.</p>
              )}
              {ativos.length ? lista(ativos) : (
                <Vazio titulo="Nenhum membro ativo" icone={<Users />} className="p-2">{atualizar}</Vazio>
              )}
            </Cartao>
          )}
          {sairam.length > 0 && (
            <Cartao className="py-1">
              <details>
                <summary className={`${abrir} [[open]>&>svg]:rotate-180`}>
                  <span className="min-w-0 flex-1">Sem acesso ({inteiro(sairam.length)})</span>
                  <ChevronDown aria-hidden className="size-4 shrink-0" />
                </summary>
                {lista(sairam)}
              </details>
            </Cartao>
          )}
        </div>
      </div>
    </div>
  );
}
