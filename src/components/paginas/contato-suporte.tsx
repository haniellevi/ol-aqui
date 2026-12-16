import { Mail, MessageCircle } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import type { ContatoEquipe } from "@/lib/tipos-paginas";

export function ContatoSuporte({ contato, compacto = false }: { contato: ContatoEquipe; compacto?: boolean }) {
  const temContato = !!(contato.whatsapp || contato.email);
  return (
    <section aria-labelledby="titulo-contato" className={`flex min-w-0 flex-col rounded-card border border-borda bg-cartao ${compacto ? "gap-2 p-3 md:p-4" : "gap-3 p-4"}`}>
      <h2 id="titulo-contato" className={`scroll-mt-20 text-lg font-semibold ${compacto ? "text-beringela" : ""}`}>Fale com a equipe</h2>
      {(contato.texto || !temContato) && (
        <p className="text-base [overflow-wrap:anywhere] break-words">{temContato ? contato.texto : "O atendimento da equipe está indisponível nesta página."}</p>
      )}
      {temContato && <div className={compacto ? "flex gap-2 max-[19rem]:flex-col" : "flex flex-col gap-2 sm:flex-row sm:flex-wrap"}>
        {contato.whatsapp && <Botao
          variante="whatsapp" tamanho="acao" icone={<MessageCircle />} className={compacto ? "min-w-0 flex-1 px-2 sm:max-w-xs" : "w-full sm:w-auto"}
          href={`https://wa.me/${contato.whatsapp}?text=${encodeURIComponent("Olá! Preciso de ajuda com o Mercado da Região.")}`}
          target="_blank" rel="noopener noreferrer"
        >{compacto ? "WhatsApp" : "Chamar a equipe no WhatsApp"}</Botao>}
        {contato.email && <Botao variante="secundario" tamanho="toque" icone={<Mail />} className={compacto ? "min-w-0 flex-1 px-2 sm:max-w-xs" : "w-full sm:w-auto"} href={`mailto:${contato.email}`}>
          {compacto ? "E-mail" : "Mandar e-mail"}
        </Botao>}
      </div>}
      <p className="text-sm [overflow-wrap:anywhere] break-words text-texto-suave">{compacto
        ? "A equipe nunca pede o código do seu celular nem envia link de pagamento por mensagem."
        : "A equipe do Mercado da Região nunca pede o código que chega no seu celular nem manda link de pagamento por mensagem."}</p>
    </section>
  );
}
