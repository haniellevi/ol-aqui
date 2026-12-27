import { quando, reais } from "@/lib/admin/formato";
import { telefone } from "@/lib/formato";
import { NOME_ACAO, NOME_PAPEL, NOME_TABELA, type DadosCompliance } from "@/lib/tipos-equipe";
import { Alert } from "@/components/ui/alert";
import { Resumo } from "@/components/ui/summary";

// Dados de uma conta para o Compliance (tela e relatório impresso). Só mostra: quem lê e grava o
// acesso é o banco (compliance_conta / compliance_relatorio).

const CAMPOS_PERFIL: [string, string][] = [
  ["id", "Código da conta"],
  ["nome", "Nome"],
  ["whatsapp", "Celular"],
  ["whatsapp_verificado_em", "Celular confirmado em"],
  ["tipo_pessoa", "Tipo"],
  ["cidade", "Cidade"],
  ["bairro", "Bairro"],
  ["criado_em", "Conta criada em"],
  ["criado_ip", "IP gravado no cadastro*"],
  ["aceitou_termos_em", "Aceitou os termos em"],
  ["versao_termos", "Versão dos termos"],
  ["atualizado_em", "Última mudança no cadastro"],
];
const CONHECIDOS = new Set([...CAMPOS_PERFIL.map(([k]) => k), "avatar_url"]);
const DATA_ISO = /^\d{4}-\d{2}-\d{2}T/;

function valor(chave: string, v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Sim" : "Não";
  if (typeof v === "string" && DATA_ISO.test(v)) return quando(v);
  if (chave === "whatsapp" && typeof v === "string") return `${telefone(v)} (${v})`;
  if (chave === "tipo_pessoa") return v === "pj" ? "Empresa (PJ)" : "Pessoa física";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

function Secao({ titulo, children, relatorio }: { titulo: string; children: React.ReactNode; relatorio: boolean }) {
  if (relatorio) {
    return (
      <section className="@container/dados mt-3 min-w-0">
        <h2 className="mb-1 break-after-avoid border-b border-borda pb-1 text-base font-semibold text-beringela">{titulo}</h2>
        {children}
      </section>
    );
  }
  return (
    <details className="@container/dados min-w-0 border-b border-borda py-1 last:border-0">
      <Resumo>{titulo}</Resumo>
      <div className="py-1">{children}</div>
    </details>
  );
}

function Linha({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 break-inside-avoid gap-x-2 py-1 @2xs/dados:grid-cols-[2fr_3fr] @xl/dados:grid-cols-[12rem_minmax(0,1fr)]">
      <dt className="text-legenda text-texto-suave">{rotulo}</dt>
      <dd className="min-w-0 text-sm [overflow-wrap:anywhere] text-texto">{children}</dd>
    </div>
  );
}

function Campos({ campos }: { campos: Record<string, [string | null, string | null]> }) {
  return (
    <ul className="mt-1 flex flex-col gap-1 text-sm text-beringela">
      {Object.entries(campos).map(([campo, [antes, depois]]) => (
        <li key={campo} className="min-w-0 [overflow-wrap:anywhere]">
          <span className="font-semibold">{campo}</span>: {antes ?? "vazio"} → {depois ?? "vazio"}
        </li>
      ))}
    </ul>
  );
}

const Nada = ({ children }: { children: React.ReactNode }) => <p className="text-base text-texto-suave">{children}</p>;

/**
 * Os IPs vêm de logs_atividade e de criado_ip, gravados pelo banco com o IP de quem chamou o banco.
 * Quase toda ação passa antes pelo servidor do site (Vercel), então esse IP costuma ser o do servidor.
 * Enquanto o IP da pessoa não for gravado em cada ação, o relatório diz isso com todas as letras.
 */
function AvisoIp() {
  return (
    <Alert variant="warning" role="note" className="p-2 text-sm">
      <p>* O IP e o navegador registrados costumam ser do servidor do site. Não use esses dados para determinar de onde a pessoa acessou.</p>
    </Alert>
  );
}

function Emails({ emails }: { emails: string[] | null }) {
  if (emails === null) return <>Não deu para ver agora (o login está fora do ar)</>;
  if (emails.length === 0) return <>Nenhum (a conta não existe mais no login)</>;
  return <>{emails.join(", ")}</>;
}

/**
 * `relatorio`: versão para imprimir (campos alterados sempre abertos).
 * `emails`: e-mails do login (Clerk), lidos no servidor. `null` = não deu para ver; ausente = não buscado.
 */
export function DadosConta({ d, relatorio = false, emails }: { d: DadosCompliance; relatorio?: boolean; emails?: string[] | null }) {
  // conta apagada: mostra o último cadastro guardado no histórico
  const perfil = d.perfil ?? d.perfil_apagado?.dados ?? null;
  const outros = perfil ? Object.entries(perfil).filter(([k]) => !CONHECIDOS.has(k)) : [];
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <AvisoIp />
      <Secao relatorio={relatorio} titulo={!d.perfil && d.perfil_apagado ? "Cadastro do usuário excluído" : "Cadastro"}>
        {!d.perfil && d.perfil_apagado && (
          <p className="mb-2 text-base font-semibold text-perigo">
            Usuário excluído em {quando(d.perfil_apagado.apagado_em)}
            {d.perfil_apagado.apagado_por ? ` (por ${d.perfil_apagado.apagado_por === d.usuario_id ? "a própria pessoa" : d.perfil_apagado.apagado_por})` : ""}.
            Abaixo, o último cadastro guardado.
          </p>
        )}
        {perfil ? (
          <dl>
            {CAMPOS_PERFIL.map(([k, rotulo]) => (
              <Linha key={k} rotulo={rotulo}>
                {valor(k, perfil[k])}
              </Linha>
            ))}
            {emails !== undefined && (
              <Linha rotulo="E-mail do login">
                <Emails emails={emails} />
              </Linha>
            )}
            {d.equipe && (
              <Linha rotulo="Equipe Mercado da Região">
                {NOME_PAPEL[d.equipe.papel]}
                {d.equipe.ativo ? "" : " (saiu)"}
              </Linha>
            )}
            {outros.map(([k, v]) => (
              <Linha key={k} rotulo={k}>
                {valor(k, v)}
              </Linha>
            ))}
          </dl>
        ) : (
          <Nada>
            Esta conta não existe mais no cadastro (código {d.usuario_id}). O histórico abaixo é o que ficou guardado.
          </Nada>
        )}
      </Secao>

      <Secao relatorio={relatorio} titulo={`Aceites de termos e privacidade (${d.aceites.length})`}>
        {d.aceites.length === 0 ? (
          <Nada>Nenhum aceite registrado.</Nada>
        ) : (
          <ul className="flex flex-col gap-1">
            {d.aceites.map((a, i) => (
              <li key={i} className="text-base text-beringela">
                {a.tipo === "termos" ? "Termos de uso" : "Privacidade"} versão {a.versao} · {quando(a.aceito_em)}
              </li>
            ))}
          </ul>
        )}
      </Secao>

      <Secao relatorio={relatorio} titulo={`Lojas e vitrines (${d.lojas.length})`}>
        {d.lojas.length === 0 ? (
          <Nada>Nenhuma loja.</Nada>
        ) : (
          d.lojas.map((l) => (
            <dl key={l.id} className="mb-2 rounded-campo bg-fundo p-2">
              <Linha rotulo="Nome">{l.nome}</Linha>
              <Linha rotulo="Endereço no site">/loja/{l.slug}</Linha>
              <Linha rotulo="Tipo">{l.tipo === "loja" ? "Loja" : "Pessoa física"}</Linha>
              <Linha rotulo="CNPJ">{l.cnpj ?? "—"}</Linha>
              <Linha rotulo="WhatsApp da loja">{l.whatsapp ? `${telefone(l.whatsapp)} (${l.whatsapp})` : "—"}</Linha>
              <Linha rotulo="Cidade">{l.cidade ?? "—"}</Linha>
              <Linha rotulo="Situação">{l.status}</Linha>
              <Linha rotulo="Criada em">{quando(l.criado_em)}</Linha>
              <Linha rotulo="IP gravado na criação*">{l.criado_ip ?? "—"}</Linha>
            </dl>
          ))
        )}
      </Secao>

      {d.lojas_apagadas.length > 0 && (
        <Secao relatorio={relatorio} titulo={`Lojas apagadas (${d.lojas_apagadas.length})`}>
          {d.lojas_apagadas.map((l) => (
            <dl key={l.id} className="mb-2 rounded-campo bg-fundo p-2">
              <Linha rotulo="Nome">{l.nome ?? "—"}</Linha>
              <Linha rotulo="Endereço no site">{l.slug ? `/loja/${l.slug}` : "—"}</Linha>
              <Linha rotulo="Tipo">{l.tipo === "loja" ? "Loja" : "Pessoa física"}</Linha>
              <Linha rotulo="CNPJ">{l.cnpj ?? "—"}</Linha>
              <Linha rotulo="WhatsApp da loja">{l.whatsapp ? `${telefone(l.whatsapp)} (${l.whatsapp})` : "—"}</Linha>
              <Linha rotulo="Cidade">{l.cidade ?? "—"}</Linha>
              <Linha rotulo="Criada em">{l.criado_em ? quando(l.criado_em) : "—"}</Linha>
              <Linha rotulo="IP gravado na criação*">{l.criado_ip ?? "—"}</Linha>
              <Linha rotulo="Apagada em">
                {quando(l.apagado_em)} · por {l.apagado_por ?? "sistema (conta apagada)"}
              </Linha>
              <Linha rotulo="Código da loja">{l.id}</Linha>
            </dl>
          ))}
        </Secao>
      )}

      <Secao relatorio={relatorio} titulo={`Anúncios (${d.anuncios.length})`}>
        {d.anuncios.length === 0 ? (
          <Nada>Nenhum anúncio.</Nada>
        ) : (
          <ul className="flex flex-col gap-2">
            {d.anuncios.map((a) => (
              <li key={a.id} className="rounded-campo bg-fundo p-2">
                <p className="text-base font-semibold text-beringela">{a.titulo}</p>
                <p className="text-sm text-texto-suave">
                  {a.status} · {a.preco_centavos != null ? reais(a.preco_centavos) : "a combinar"} · {a.cidade ?? "—"}
                </p>
                <p className="text-sm text-texto-suave">
                  Criado {quando(a.criado_em)} · IP gravado* {a.criado_ip ?? "—"} · mudou {quando(a.atualizado_em)}
                </p>
                {a.congelado_motivo && <p className="text-sm text-texto-suave">Preservação: {a.congelado_motivo}. A marca pode permanecer após a liberação jurídica. Confira a situação na fila de retenções.</p>}
                <p className="font-mono text-legenda text-texto-suave">{a.id}</p>
              </li>
            ))}
          </ul>
        )}
      </Secao>

      {d.anuncios_apagados.length > 0 && (
        <Secao relatorio={relatorio} titulo={`Anúncios apagados (${d.anuncios_apagados.length})`}>
          <ul className="flex flex-col gap-2">
            {d.anuncios_apagados.map((a) => (
              <li key={a.id} className="rounded-campo bg-fundo p-2">
                <p className="text-base font-semibold text-beringela">{a.titulo ?? "Sem título"}</p>
                <p className="text-sm text-texto-suave">
                  Apagado {quando(a.apagado_em)} · por {a.apagado_por ?? "sistema"} · IP gravado* {a.ip ?? "—"}
                </p>
                <p className="font-mono text-legenda text-texto-suave">{a.id}</p>
              </li>
            ))}
          </ul>
        </Secao>
      )}

      <Secao relatorio={relatorio} titulo={`Histórico de alterações e IPs (${d.historico.length})`}>
        <p className="mb-2 text-sm text-texto-suave">
          Desde {quando(d.desde)} (últimos {d.meses_historico} meses), mais novo primeiro.
          {d.historico.length > 0 && d.historico.length >= d.historico_limite
            ? ` Lista cortada: mostrando só as ${d.historico_limite} linhas mais novas (a mais antiga é de ${quando(d.historico[d.historico.length - 1].criado_em)}).`
            : ""}
        </p>
        {d.historico.length === 0 ? (
          <Nada>Nenhum registro no período.</Nada>
        ) : (
          <ol className="flex flex-col gap-2">
            {d.historico.map((h, i) => (
              <li key={i} className="break-inside-avoid rounded-campo bg-fundo p-2">
                <p className="text-base font-semibold text-beringela">
                  {quando(h.criado_em)} · {NOME_ACAO[h.acao] ?? h.acao} · {NOME_TABELA[h.tabela] ?? h.tabela}
                </p>
                <p className="text-sm text-texto-suave">
                  IP gravado* {h.ip ?? "—"} · quem fez: {h.quem ? (h.quem === d.usuario_id ? "a própria pessoa" : h.quem) : "sistema"}
                </p>
                {h.user_agent && <p className="text-legenda break-words text-texto-suave">Navegador gravado*: {h.user_agent}</p>}
                <p className="font-mono text-legenda text-texto-suave">Registro {h.registro_id}</p>
                {h.campos && Object.keys(h.campos).length > 0 && (
                  relatorio ? (
                    <Campos campos={h.campos} />
                  ) : (
                    <details className="mt-1">
                      <Resumo>Campos alterados ({Object.keys(h.campos).length})</Resumo>
                      <Campos campos={h.campos} />
                    </details>
                  )
                )}
              </li>
            ))}
          </ol>
        )}
      </Secao>
    </div>
  );
}
