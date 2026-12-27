"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState } from "react";
import { ImagemGestao } from "@/components/admin/imagem-gestao";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { useGestaoForm, CampoGestao, LocalidadeGestao, MotivoGestao, RetornoGestao } from "@/components/admin/form-gestao";
import type { LocalidadesGestao, UsuarioAdmin } from "@/lib/admin/gestao";
import { alterarAcesso, bloquearUsuario, salvarUsuario } from "./actions";

export function FormUsuario({ usuario: u, locais }: { usuario: UsuarioAdmin; locais: LocalidadesGestao }) {
  const [estado, acao, pendente] = useGestaoForm(salvarUsuario);
  const [enviandoFoto, setEnviandoFoto] = useState(false);
  return <form onSubmit={acao} className="space-y-2">
    <input type="hidden" name="id" value={u.id} /><input type="hidden" name="versao" value={u.atualizado_em} />
    <fieldset disabled={pendente || enviandoFoto || u.revogado} className="grid min-w-0 gap-2 sm:grid-cols-2">
      <CampoGestao rotulo="Nome completo" name="nome" required minLength={2} maxLength={120} defaultValue={u.nome} />
      <label className="block text-sm font-semibold">Tipo de pessoa<NativeSelect name="tipo_pessoa" defaultValue={u.tipo_pessoa} className="mt-1">
        <option value="pf">Pessoa física</option><option value="pj">Pessoa jurídica</option>
      </NativeSelect></label>
      <LocalidadeGestao locais={locais} regiao={u.microrregiao_id} cidade={u.cidade} />
      <CampoGestao rotulo="Bairro" name="bairro" maxLength={80} defaultValue={u.bairro ?? ""} />
      <CampoGestao rotulo="WhatsApp" name="whatsapp" type="tel" maxLength={30} defaultValue={u.whatsapp ?? ""} />
      <div className="sm:col-span-2"><ImagemGestao tipo="usuario" id={u.id} campo="avatar_url" rotulo="Foto do perfil" valor={u.avatar_url} onEnvio={setEnviandoFoto} /></div>
      <p className="text-sm text-texto-suave sm:col-span-2">Trocar o WhatsApp cancela a confirmação e os códigos pendentes. O titular precisa confirmar o novo número.</p>
      <div className="sm:col-span-2"><MotivoGestao /></div>
      {!u.revogado && <Botao type="submit" tamanho="acao" larguraTotal carregando={pendente} textoCarregando="Salvando...">Salvar cadastro</Botao>}
    </fieldset>
    <RetornoGestao estado={estado} />
  </form>;
}

export function FormEmailUsuario({ id, email }: { id: string; email: string | null }) {
  const [estado, acao, pendente] = useGestaoForm(alterarAcesso);
  return <form onSubmit={acao} className="space-y-2">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="operacao" value="email" />
    <CampoGestao rotulo="E-mail principal" name="email" type="email" required maxLength={254} defaultValue={email ?? ""} autoComplete="off" />
    <label className="flex min-h-toque items-start gap-2 text-sm">
      <input type="checkbox" name="confirmar" required className="mt-1 size-5 shrink-0" />
      Conferi a identidade do titular e o novo e-mail. Ele poderá usar esse endereço para entrar e recuperar a conta.
    </label>
    <MotivoGestao /><Botao type="submit" variante="secundario" carregando={pendente}>Atualizar e-mail</Botao>
    <RetornoGestao estado={estado} />
  </form>;
}

export function FormSenhaUsuario({ id }: { id: string }) {
  const [estado, acao, pendente] = useGestaoForm(alterarAcesso);
  const confirmar = useConfirmar();
  return <form onSubmit={confirmarAntes(confirmar, { titulo: "Trocar a senha desta conta?", texto: "As sessões atuais saem. A pessoa precisa entrar com a nova senha.", acao: "Trocar senha", perigo: true }, acao)} className="space-y-2">
    <input type="hidden" name="id" value={id} /><input type="hidden" name="operacao" value="senha" />
    <div className="grid gap-2 sm:grid-cols-2">
      <CampoGestao rotulo="Nova senha" name="senha" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
      <CampoGestao rotulo="Repita a nova senha" name="repetir_senha" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
    </div>
    <p className="text-sm text-texto-suave">Use de 8 a 128 caracteres. Salvar a nova senha encerra as sessões anteriores.</p>
    <label className="flex min-h-toque items-start gap-2 text-sm">
      <input type="checkbox" name="confirmar" required className="mt-1 size-5 shrink-0" />
      Conferi a identidade do titular. Ele vai usar a nova senha para entrar.
    </label>
    <MotivoGestao /><Botao type="submit" variante="secundario" carregando={pendente}>Atualizar senha</Botao>
    <RetornoGestao estado={estado} />
  </form>;
}

export function FormBloqueioUsuario({ id, bloqueado }: { id: string; bloqueado: boolean }) {
  const [estado, acao, pendente] = useGestaoForm(bloquearUsuario);
  const confirmar = useConfirmar();
  // Reativar envia direto; suspender pede a janela (o formulário tem id: o terceiro argumento é obrigatório).
  return <form onSubmit={confirmarAntes(confirmar, () => bloqueado ? null : { titulo: "Suspender esta conta?", texto: "A loja e os anúncios saem do ar agora. Você pode reativar depois.", acao: "Suspender conta", perigo: true }, acao)} className="space-y-2">
    <p className="text-sm text-texto-suave">{bloqueado
      ? "Reativar devolve o acesso, a loja e os anúncios que estavam no ar."
      : "Use em caso de golpe ou quebra de regra. A conta perde acesso, a loja e os anúncios saem do ar. Os dados ficam guardados como prova e o celular continua vinculado à conta."}</p>
    <input type="hidden" name="id" value={id} />
    <input type="hidden" name="operacao" value={bloqueado ? "desbloquear" : "bloquear"} />
    <MotivoGestao /><Botao type="submit" variante={bloqueado ? "secundario" : "perigo"} carregando={pendente}>{bloqueado ? "Reativar conta" : "Suspender conta"}</Botao>
    <RetornoGestao estado={estado} />
  </form>;
}
