"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Save } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { salvarDados, type EstadoDados } from "@/app/(conta)/minha-conta/dados/actions";
import { Seletor } from "./seletor";
import { Aviso } from "./aviso";

export function FormDados({ nome, cidade, bairro, cidades }: {
  nome: string; cidade: string | null; bairro: string | null; cidades: { nome: string; uf: string }[];
}) {
  const [valores, setValores] = useState({ nome, cidade: cidade ?? "", bairro: bairro ?? "" });
  const [estado, setEstado] = useState<EstadoDados>(null);
  const [enviando, iniciar] = useTransition();
  const trava = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const campos = estado?.campos ?? {};
  const cidadeFora = valores.cidade && !cidades.some((c) => c.nome === valores.cidade);
  const localEditado = valores.cidade !== (cidade ?? "") || valores.bairro !== (bairro ?? "");
  useEffect(() => { if (!enviando && estado?.campos) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(); }, [estado, enviando]);
  function editar(campo: keyof typeof valores, valor: string) {
    setValores((v) => ({ ...v, [campo]: valor }));
    setEstado(null);
  }
  return (
    <form ref={form} onSubmit={(e) => {
      e.preventDefault();
      if (trava.current) return;
      trava.current = true;
      const dados = new FormData(e.currentTarget);
      setEstado(null);
      iniciar(async () => {
        try {
          setEstado(await salvarDados(null, dados));
        } catch { setEstado({ erro: "A conexão falhou. Seus dados continuam preenchidos. Tente novamente." }); }
        finally { trava.current = false; }
      });
    }} className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3 [overflow-wrap:anywhere] md:gap-3 md:p-4 @max-2xs/conta:px-1" noValidate aria-label="Editar perfil" aria-busy={enviando}>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      {estado?.ok && <Aviso tipo="ok">Perfil salvo.</Aviso>}
      <fieldset disabled={enviando} className="grid min-w-0 gap-2 sm:grid-cols-2 md:gap-3">
        <Campo rotulo="Nome no perfil" name="nome" tamanho="toque" className="sm:col-span-2" value={valores.nome} onChange={(e) => editar("nome", e.target.value)} autoComplete="name" required minLength={2} maxLength={120} erro={campos.nome} />
        <Seletor rotulo={<>Cidade <span className="font-normal text-texto-suave">(opcional)</span></>} name="cidade" tamanho="toque"
          value={valores.cidade} onChange={(e) => editar("cidade", e.target.value)} autoComplete="address-level2" erro={campos.cidade}
          dica={cidadeFora ? "Cidade indisponível. Se não mudar, a cidade atual será mantida." : !cidades.length ? "Não há cidades disponíveis agora." : undefined}>
          <option value="">Não informar</option>
          {cidadeFora && <option value={valores.cidade} disabled>{valores.cidade} (indisponível)</option>}
          {cidades.map((c) => <option key={`${c.nome}-${c.uf}`} value={c.nome}>{c.nome} - {c.uf}</option>)}
        </Seletor>
        <Campo rotulo="Bairro" name="bairro" tamanho="toque" opcional value={valores.bairro} onChange={(e) => editar("bairro", e.target.value)} autoComplete="address-level3" maxLength={80} erro={campos.bairro} />
      </fieldset>
      <Botao type="submit" tamanho="acao" larguraTotal icone={<Save />} carregando={enviando} textoCarregando="Salvando...">Salvar perfil</Botao>
      {localEditado && <p role="status" className="text-sm text-texto-suave">Edite o local do anúncio em Meus anúncios.</p>}
    </form>
  );
}
