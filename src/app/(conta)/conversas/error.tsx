"use client";

import { useRouter } from "next/navigation";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";

export default function ErroConversas({ reset }: { reset: () => void }) {
  const router = useRouter();
  return (
    <Vazio titulo="Não conseguimos abrir as conversas" texto="Confira sua conexão e tente de novo.">
      <Botao tamanho="acao" onClick={() => { router.refresh(); reset(); }}>Tentar de novo</Botao>
      <Botao variante="secundario" href="/minha-conta">Voltar à conta</Botao>
    </Vazio>
  );
}
