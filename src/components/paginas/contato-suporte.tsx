import { Mail, MessageCircle } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import type { ContatoEquipe } from "@/lib/tipos-paginas";

export function ContatoSuporte({ contato, naAjuda = false }: { contato: ContatoEquipe; naAjuda?: boolean }) {
  const temContato = !!(contato.whatsapp || contato.email);
  const canais = temContato && (
    <div className="flex w-full min-w-0 gap-2 sm:w-auto @max-3xs:flex-col">
      {contato.whatsapp && <Botao
        variante="whatsapp" tamanho="acao" icone={<MessageCircle />} className="min-w-0 flex-1 px-2 sm:max-w-xs"
        href={`https://wa.me/${contato.whatsapp}?text=${encodeURIComponent("Olá! Preciso de ajuda com o Mercado da Região.")}`}
        target="_blank" rel="noopener noreferrer"
      >WhatsApp</Botao>}
      {contato.email && <Botao variante="secundario" tamanho="toque" icone={<Mail />} className="min-w-0 flex-1 px-2 sm:max-w-xs" href={`mailto:${contato.email}`}>
        E-mail
      </Botao>}
    </div>
  );
  return (
    <section aria-labelledby="titulo-contato" className={`@container flex min-w-0 flex-col gap-2 ${naAjuda ? "" : "rounded-card border border-borda bg-cartao p-3 md:p-4"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="titulo-contato" tabIndex={-1} className="scroll-mt-20 text-lg font-semibold text-beringela">Fale com a equipe</h2>
        {naAjuda && canais}
      </div>
      {(contato.texto || !temContato) && (
        <p className="text-base [overflow-wrap:anywhere] break-words">{temContato ? contato.texto : "O atendimento da equipe está indisponível nesta página."}</p>
      )}
      {!naAjuda && canais}
      <p className="text-sm [overflow-wrap:anywhere] break-words text-texto-suave">
        A equipe nunca pede o código do seu celular nem envia link de pagamento por mensagem.
      </p>
    </section>
  );
}
