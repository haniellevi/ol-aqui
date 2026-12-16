"use client";

import { useEffect, useRef, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { Camera, UserRound } from "lucide-react";
import { reduzirFoto } from "@/lib/fotos";
import { Botao } from "@/components/ui/botao";
import { Card } from "@/components/ui/card";
import { JanelaConfirmar, useConfirmar } from "@/components/ui/confirmar";
import { atualizarPerfilClerk } from "@/app/(conta)/minha-conta/dados/actions";
import { Aviso } from "./aviso";

export function FotoPerfil({ foto }: { foto: string | null }) {
  const { user, isLoaded } = useUser();
  const router = useRouter();
  const arquivo = useRef<HTMLInputElement>(null);
  const confirmar = useConfirmar();
  const trava = useRef(false);
  const [preparando, setPreparando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [pendente, setPendente] = useState<Blob | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [faltaSincronizar, setFaltaSincronizar] = useState(false);
  useEffect(() => {
    if (!pendente) { setPrevia(null); return; }
    const url = URL.createObjectURL(pendente);
    setPrevia(url);
    return () => URL.revokeObjectURL(url);
  }, [pendente]);
  const fotoDaConta = user?.hasImage ? user.imageUrl : null;
  const atual = faltaSincronizar || ok ? fotoDaConta : foto;
  const imagem = previa ?? atual;
  const ocupada = preparando || enviando;

  async function sincronizar() {
    await user?.reload();
    const r = await atualizarPerfilClerk(true);
    if (!r?.ok) throw new Error("Sua foto foi alterada na conta, mas falta atualizar o Mercado da Região. Toque em Atualizar foto no site.");
    setFaltaSincronizar(false);
    setOk(true);
    if (r.whatsappVinculado) router.push("/confirmar-celular?aviso=numero_vinculado");
  }
  async function salvar(remover = false) {
    if (!user || trava.current || (!remover && !pendente && !faltaSincronizar)) return;
    trava.current = true;
    setEnviando(true); setErro(null); setOk(false);
    let alterou = faltaSincronizar;
    try {
      if (!faltaSincronizar || remover || pendente) {
        if (!remover || user.hasImage) await user.setProfileImage({ file: remover ? null : pendente });
        alterou = true;
        setFaltaSincronizar(true);
        setPendente(null);
      }
      await sincronizar();
    } catch {
      setErro(alterou ? "Sua foto foi alterada na conta, mas falta atualizar o Mercado da Região. Toque em Atualizar foto no site."
        : remover ? "Não conseguimos remover a foto. Tente novamente." : "A prévia continua aqui. Tente salvar a foto novamente.");
    } finally { setEnviando(false); trava.current = false; }
  }
  return (
    <Card size="sm" role="region" aria-label="Foto de perfil" className="min-w-0 gap-2 px-3 [overflow-wrap:anywhere] md:p-4">
      <JanelaConfirmar />
      <div className="flex flex-wrap items-center gap-2 md:gap-3">
        {imagem ? (
          // eslint-disable-next-line @next/next/no-img-element -- prévia local ou foto do Clerk
          <img src={imagem} alt={previa ? "Prévia da nova foto" : "Sua foto de perfil"} width={48} height={48}
            className={`${previa ? "size-16" : "size-12"} shrink-0 rounded-full bg-fundo object-cover`} />
        ) : (
          <span className="grid size-12 shrink-0 place-items-center rounded-full bg-selecao text-beringela">
            <UserRound className="size-6" aria-hidden /><span className="sr-only">Sem foto de perfil</span>
          </span>
        )}
        {pendente || faltaSincronizar ? (
          <>
            <Botao variante="secundario" tamanho="toque" className="max-w-full px-3" disabled={preparando || !user}
              carregando={enviando} textoCarregando="Salvando..." onClick={() => salvar()}>
              {pendente ? "Salvar foto" : "Atualizar foto no site"}
            </Botao>
            {pendente && <Botao variante="texto" tamanho="toque" className="max-w-full px-1" disabled={ocupada}
              onClick={() => { setPendente(null); setErro(null); }}>Cancelar</Botao>}
          </>
        ) : (
          <>
            <Botao variante="secundario" tamanho="toque" className="max-w-full px-3" icone={<Camera />}
              disabled={!isLoaded || !user || enviando} carregando={preparando} textoCarregando="Preparando..." onClick={() => arquivo.current?.click()}>
              {atual ? "Trocar foto" : "Escolher foto"}
            </Botao>
            {atual ? (
              <Botao variante="texto" tamanho="toque" className="max-w-full px-1 text-perigo" aria-label="Remover foto" disabled={ocupada || !user}
                onClick={async () => {
                  if (await confirmar({ titulo: "Remover sua foto?", texto: "Seu perfil ficará sem foto. Você pode escolher outra depois.", acao: "Remover foto", perigo: true })) {
                    await salvar(true);
                  }
                }}>
                {enviando ? "Removendo..." : "Remover"}
              </Botao>
            ) : <span className="text-legenda text-texto-suave">Até 20 MB</span>}
          </>
        )}
      </div>
      <input ref={arquivo} type="file" aria-label="Escolher foto de perfil" accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif" hidden disabled={!isLoaded || !user || ocupada}
        onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = "";
          if (!f || trava.current) return;
          trava.current = true; setPreparando(true); setErro(null); setOk(false);
          try {
            if (!/^image\/(jpeg|png|webp|avif|heic|heif)$/.test(f.type)) throw new Error("Escolha uma foto JPG, PNG, WebP, AVIF ou HEIC.");
            const r = await reduzirFoto(f, { ladoMaximo: 512 });
            setPendente(r.blob);
          } catch (e) { setErro(e instanceof Error ? e.message : "Essa foto não abriu. Tente outra."); }
          finally { setPreparando(false); trava.current = false; }
        }} />
      {erro && <Aviso tipo="erro">{erro}</Aviso>}
      {ok && <Aviso tipo="ok">Foto atualizada.</Aviso>}
      {!user && isLoaded && <Aviso tipo="erro">Entre novamente na sua conta para trocar a foto.</Aviso>}
    </Card>
  );
}
