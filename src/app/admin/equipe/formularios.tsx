"use client";

import { useActionState, useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { RetornoGestao, useGestaoForm } from "@/components/admin/form-gestao";
import { Aviso } from "@/components/admin/ui";
import { CampoBusca } from "@/components/busca/campo-busca";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { NativeSelect } from "@/components/ui/native-select";
import { Vazio } from "@/components/ui/vazio";
import { telefone } from "@/lib/formato";
import { LINK_ADMIN_EQUIPE } from "@/lib/rotas";
import { ehPapel, NOME_PAPEL, O_QUE_FAZ, PAPEIS, type Papel, type Regiao } from "@/lib/tipos-equipe";
import { buscarConta, desativarMembro, salvarDocumentos, salvarMembro } from "./actions";

const seletor = "mt-1 max-[19rem]:[&_select]:pr-6 max-[19rem]:[&_select]:pl-1 max-[19rem]:[&_svg]:right-1";

export function FormPapel({
  usuarioId,
  nome,
  papelAtual = null,
  regiaoAtual = null,
  regioes,
  rotulo,
  principal,
}: {
  usuarioId: string;
  nome: string;
  papelAtual?: Papel | null;
  regiaoAtual?: string | null;
  regioes: Regiao[];
  rotulo: string;
  principal: boolean;
}) {
  const [estado, enviar, pendente] = useGestaoForm(salvarMembro);
  const [papel, setPapel] = useState<Papel | null>(papelAtual);
  const [regiao, setRegiao] = useState(regiaoAtual ?? "");
  const nomeRegiao = papel === "franqueado" && regioes.find((r) => r.id === regiao)?.nome;
  const confirmar = useConfirmar();
  const id = useId();

  return (
    <form method="post" className="space-y-2" onSubmit={confirmarAntes(confirmar, {
      titulo: "Confirmar acesso ao painel?",
      texto: papel && `${nome} · ${NOME_PAPEL[papel]}${nomeRegiao ? ` · ${nomeRegiao}` : ""}. ${O_QUE_FAZ[papel]}`,
      acao: rotulo,
    }, enviar)}>
      <input type="hidden" name="usuario" value={usuarioId} />
      <fieldset className="grid min-w-0 gap-2" disabled={pendente}>
        <label className="min-w-0 text-sm font-semibold text-beringela">
          Papel
          <NativeSelect name="papel" required className={seletor} value={papel ?? ""}
            aria-describedby={papel ? id : undefined}
            onChange={(e) => setPapel(ehPapel(e.target.value) ? e.target.value : null)}>
            <option value="" disabled>Escolha</option>
            {PAPEIS.filter((p) => principal || p !== "administrador").map((p) => <option key={p} value={p}>{NOME_PAPEL[p]}</option>)}
          </NativeSelect>
        </label>
        {papel && <p id={id} aria-live="polite" className="text-sm text-texto-suave">{O_QUE_FAZ[papel]}</p>}
        {papel === "franqueado" && (regioes.length ? (
          <label className="min-w-0 text-sm font-semibold text-beringela">
            Região do franqueado
            <NativeSelect name="regiao" required value={regiao} className={seletor} onChange={(e) => setRegiao(e.target.value)}>
              <option value="" disabled>Escolha</option>
              {regioes.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
            </NativeSelect>
            {nomeRegiao && <span className="mt-1 block text-legenda font-normal text-texto-suave">Acesso restrito a {nomeRegiao}</span>}
          </label>
        ) : (
          <Aviso tipo="erro">Não há regiões disponíveis. <a href={LINK_ADMIN_EQUIPE} className="inline-flex min-h-toque items-center font-semibold underline">Tentar novamente</a></Aviso>
        ))}
        <Campo id={`${id}-nota`} rotulo="Observação" opcional name="observacao" maxLength={300} dica="A mudança fica no histórico." />
        <Botao tamanho="toque" type="submit" className="max-w-full justify-self-start px-2" variante="secundario" carregando={pendente}
          textoCarregando="Salvando..." disabled={!papel || (papel === "franqueado" && !nomeRegiao)}>
          {rotulo}
        </Botao>
      </fieldset>
      <RetornoGestao estado={estado} />
    </form>
  );
}

export function FormDesativar({ usuarioId, nome }: { usuarioId: string; nome: string }) {
  const [estado, enviar, pendente] = useGestaoForm(desativarMembro);
  const id = useId();
  return (
    <details className="border-t border-borda">
      <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-perigo [&::-webkit-details-marker]:hidden [[open]>&>svg]:rotate-180">
        Tirar da equipe
        <ChevronDown aria-hidden className="size-4 shrink-0" />
      </summary>
      <form method="post" onSubmit={enviar} className="mt-2 space-y-2">
        <input type="hidden" name="usuario" value={usuarioId} />
        <Campo id={id} rotulo="Motivo" opcional name="observacao" maxLength={300} disabled={pendente} />
        <label className="flex min-h-toque cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" name="confirmar" value="sim" required disabled={pendente} className="size-5 shrink-0 accent-laranja-escuro" />
          Confirmo que {nome} perderá o acesso ao painel agora.
        </label>
        <Botao tamanho="toque" type="submit" variante="perigo" className="max-w-full px-2" carregando={pendente} textoCarregando="Removendo...">
          Confirmar remoção
        </Botao>
        <RetornoGestao estado={estado} />
      </form>
    </details>
  );
}

export function FormDocumentos({ usuarioId, nome, permitido }: { usuarioId: string; nome: string; permitido: boolean }) {
  const [estado, enviar, pendente] = useGestaoForm(salvarDocumentos);
  const confirmar = useConfirmar();
  const proximo = !permitido;
  return (
    <form method="post" className="space-y-2" onSubmit={confirmarAntes(confirmar, () => proximo ? {
      titulo: "Permitir abrir documentos?",
      texto: `${nome} passa a ver documentos e comprovantes enviados para verificação de loja e de vendedor, e o nome completo e a data de nascimento na fila de verificação. Cada abertura fica registrada.`,
      acao: "Permitir",
    } : null, enviar)}>
      <input type="hidden" name="usuario" value={usuarioId} />
      <input type="hidden" name="ver" value={proximo ? "sim" : "nao"} />
      <Botao tamanho="toque" type="submit" variante="secundario" className="max-w-full justify-self-start px-2" carregando={pendente}
        textoCarregando="Salvando...">
        {proximo ? "Permitir abrir documentos" : "Tirar permissão de documentos"}
      </Botao>
      <RetornoGestao estado={estado} />
    </form>
  );
}

// Quando a conta já tem acesso, abra a ficha atual para não manter dois formulários com papéis divergentes.
function abrirMembro(usuarioId: string) {
  const ficha = document.getElementById(`membro-${usuarioId}`);
  if (ficha instanceof HTMLDetailsElement) {
    ficha.open = true;
    ficha.querySelector("summary")?.focus();
    ficha.scrollIntoView({ block: "start" });
  }
}

export function BuscaConta({ regioes, euId, ativos, principal }: { regioes: Regiao[]; euId: string; ativos: Record<string, Papel>; principal: boolean }) {
  const [estado, acao, pendente] = useActionState(buscarConta, null);
  const id = useId();
  return (
    <div className="space-y-2 py-2">
      <CampoBusca id={id} valor={estado?.termo} rotulo="Nome, celular ou e-mail" rotuloVisivel placeholder="Buscar conta"
        buscaPrivada={{ acao, pendente, minLength: 3 }} />
      <p className="text-legenda text-texto-suave">A pessoa precisa ter entrado no site pelo menos uma vez.</p>
      {!pendente && estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      {!pendente && estado?.aviso && (
        <Vazio titulo="Nenhuma conta encontrada" className="p-1">
          <Botao variante="texto" tamanho="toque" className="max-w-full px-1" onClick={() => document.getElementById(id)?.focus()}>
            Refazer busca
          </Botao>
        </Vazio>
      )}
      {!pendente && estado?.contas && estado.contas.length > 0 && (
        <ul key={estado.termo} className="divide-y divide-borda">
          {estado.contas.map((c) => (
            <li key={c.usuario_id} className="py-1">
              <details>
                <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 py-1 text-sm text-beringela [&::-webkit-details-marker]:hidden [[open]>&>svg]:rotate-180">
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">{c.nome}{c.usuario_id === euId && " (você)"}</span>
                    <span className="block text-legenda text-texto-suave" aria-live="polite">
                      {[c.whatsapp && telefone(c.whatsapp), c.cidade, ativos[c.usuario_id] ? NOME_PAPEL[ativos[c.usuario_id]] : "Fora da equipe"].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <ChevronDown aria-hidden className="size-4 shrink-0" />
                </summary>
                {c.usuario_id === euId ? (
                  <p className="text-sm text-texto-suave">{principal ? "Ninguém muda o próprio acesso pelo painel." : "Peça ao administrador principal para alterar seu acesso."}</p>
                ) : ativos[c.usuario_id] ? (
                  <Botao variante="texto" tamanho="toque" className="mt-2 max-w-full px-1" onClick={() => abrirMembro(c.usuario_id)}>Ver na equipe</Botao>
                ) : (
                  <div className="pt-2">
                    <FormPapel usuarioId={c.usuario_id} nome={c.nome} regioes={regioes} rotulo="Adicionar à equipe" principal={principal} />
                  </div>
                )}
              </details>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
