"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { Flag } from "lucide-react";
import { Botao, classesBotao } from "@/components/ui/botao";
import { Alert } from "@/components/ui/alert";
import { Folha, FolhaContent, FolhaDescription, FolhaHeader, FolhaTitle, FolhaTrigger } from "@/components/ui/folha";
import { denunciarAnuncio, type EstadoDenuncia } from "./actions";
import { Textarea } from "@/components/ui/textarea";
import { useRouter } from "next/navigation";
import { tirarAcaoDaPagina } from "@/lib/voltar-depois-de-entrar";

// F9 · Denunciar: motivos prontos em botões. Com várias denúncias o anúncio sai do ar
// até a revisão (regra do banco). Precisa estar logado (guardamos quem denunciou).
// Volta do login: a folha abre, mas nada é enviado sem a pessoa tocar em "Enviar denúncia".

const MOTIVOS = [
  { valor: "pagamento", rotulo: "Pediu pagamento antecipado" },
  { valor: "falso", rotulo: "Produto falso" },
  { valor: "preco", rotulo: "Preço enganoso" },
  { valor: "proibido", rotulo: "Produto proibido" },
  { valor: "ofensivo", rotulo: "Ofensivo" },
  { valor: "repetido", rotulo: "Anúncio repetido" },
  { valor: "outro", rotulo: "Outro" },
];

const OPCAO =
  "flex min-h-controle cursor-pointer items-center gap-3 rounded-campo border border-borda bg-cartao px-4 text-base " +
  "has-checked:border-beringela has-checked:bg-selecao has-checked:font-semibold " +
  "has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-laranja-escuro";

export function Denunciar({ anuncioId, logado, entrarHref, celularHref, abrirAgora = false }: {
  anuncioId: string;
  logado: boolean;
  entrarHref: string;
  /** Confirmar o WhatsApp e voltar para a denúncia (quando a regra exige). */
  celularHref: string;
  /** Volta do login com "denunciar" pedido: só abre a folha. */
  abrirAgora?: boolean;
}) {
  const router = useRouter();
  const [aberta, setAberta] = useState(false);
  const [estado, enviar, enviando] = useActionState<EstadoDenuncia, FormData>(async (anterior, form) => {
    try { return await denunciarAnuncio(anterior, form); }
    catch { return { ok: false, mensagem: "Não foi possível enviar a denúncia. Tente novamente." }; }
  }, null);

  useEffect(() => {
    if (!abrirAgora) return;
    setAberta(true);
    tirarAcaoDaPagina((endereco) => router.replace(endereco, { scroll: false }));
  }, [abrirAgora, router]);

  return (
    <Folha open={aberta} onOpenChange={setAberta}>
      <FolhaTrigger
        id="denunciar"
        className="olaki-toque inline-flex min-h-controle w-fit cursor-pointer items-center gap-2 rounded-campo px-2 text-sm text-perigo underline-offset-4 hover:underline focus-visible:outline-3 focus-visible:outline-laranja-escuro"
      >
        <Flag className="size-4" aria-hidden /> Denunciar este anúncio
      </FolhaTrigger>
      <FolhaContent>
        <FolhaHeader>
          <FolhaTitle>Denunciar este anúncio</FolhaTitle>
          <FolhaDescription>A equipe do Mercado da Região revisa cada denúncia.</FolhaDescription>
        </FolhaHeader>
        {estado?.ok ? (
          <Alert variant="success" role="status">{estado.mensagem}</Alert>
        ) : !logado ? (
          <>
            <p className="text-base">Para denunciar, entre na sua conta. É rápido e depois você volta para cá.</p>
            <Link href={entrarHref} className={classesBotao("secundario", true, "", "toque")}>
              Entrar para denunciar
            </Link>
          </>
        ) : (
          <form action={enviar} className="flex flex-col gap-3">
            <input type="hidden" name="anuncio_id" value={anuncioId} />
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-base font-semibold">O que está errado?</legend>
              {MOTIVOS.map((m) => (
                <label key={m.valor} className={OPCAO}>
                  <input type="radio" name="motivo" value={m.valor} required className="size-5 accent-beringela" />
                  {m.rotulo}
                </label>
              ))}
            </fieldset>
            <div className="flex flex-col gap-2">
              <label htmlFor="denuncia-detalhes" className="text-base font-semibold">
                Conte mais <span className="font-normal text-texto-suave">(opcional; obrigatório em “Outro”)</span>
              </label>
              <Textarea
                id="denuncia-detalhes"
                name="detalhes"
                maxLength={900}
                rows={3}
              />
            </div>
            {estado && !estado.ok && (
              <Alert variant="destructive" role="alert" className="block">
                {estado.mensagem}{" "}
                {estado.precisaEntrar && (
                  <Link href={entrarHref} className="underline">
                    Entrar
                  </Link>
                )}
                {estado.precisaCelular && (
                  <Link href={celularHref} className="underline">
                    Confirmar WhatsApp
                  </Link>
                )}
              </Alert>
            )}
            <Botao type="submit" variante="perigo" tamanho="toque" larguraTotal carregando={enviando} textoCarregando="Enviando...">
              Enviar denúncia
            </Botao>
          </form>
        )}
      </FolhaContent>
    </Folha>
  );
}
