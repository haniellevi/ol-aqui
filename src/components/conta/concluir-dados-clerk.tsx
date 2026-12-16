"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useUser } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { atualizarPerfilClerk } from "@/app/(conta)/minha-conta/dados/actions";
import { Botao } from "@/components/ui/botao";
import { LINK_CONFIGURACOES } from "@/lib/rotas";
import { Aviso } from "./aviso";

export function ConcluirDadosClerk({ configuracoes = false }: { configuracoes?: boolean }) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const trava = useRef(false);
  const router = useRouter();
  const { user } = useUser();
  const inicio = useRef<{ id: string; foto: string | null } | null>(null);
  const foto = user?.hasImage ? user.imageUrl : null;
  // Apenas consultar os dados de acesso não substitui a foto definida pela equipe.
  useEffect(() => {
    if (user && inicio.current?.id !== user.id) inicio.current = { id: user.id, foto };
  }, [user, foto]);

  return <div className="flex flex-col gap-3">
    {erro && <Aviso tipo="erro">{erro}</Aviso>}
    <Botao tamanho="acao" carregando={pendente} textoCarregando="Atualizando..." larguraTotal onClick={() => {
      if (trava.current) return;
      trava.current = true; setErro(null);
      iniciar(async () => {
        try {
          const antes = inicio.current;
          const r = await atualizarPerfilClerk(!!antes && antes.id === user?.id && antes.foto !== foto);
          if (!r?.ok) { setErro(r?.erro ?? "Não conseguimos atualizar seus dados. Tente novamente."); return; }
          router.push(r.whatsappVinculado ? "/confirmar-celular?aviso=numero_vinculado" : configuracoes ? LINK_CONFIGURACOES : "/minha-conta/dados");
        } catch { setErro("A conexão falhou. Tente concluir novamente para atualizar o Mercado da Região."); }
        finally { trava.current = false; }
      });
    }}>{configuracoes ? "Concluir e voltar às configurações" : "Concluir e voltar ao perfil"}</Botao>
  </div>;
}
