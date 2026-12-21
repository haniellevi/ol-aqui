"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { CadastroLojaAki } from "@/components/aki/cadastro-loja-aki";
import { Campo } from "@/components/ui/campo";
import { Seletor } from "@/components/conta/seletor";
import { avisoComoVaiAparecer } from "@/lib/formatar-nome";
import { useCampoTelefone } from "@/components/ui/use-campo-telefone";
import { criarLoja, verificarSlug, type EstadoLoja } from "@/app/(conta)/quero-vender/actions";
import { linkLoja, slugTexto, urlAbsoluta } from "@/lib/formato";
import { AvisoErro } from "./aviso-erro";
import { LojaPronta } from "./loja-pronta";
import { aoEnviar, envioRecuperavel } from "./enviar";
import { useFocoErroLoja } from "./use-foco-erro-loja";

// T15 · Dados da loja: nome, link (com conferência na hora se está livre), WhatsApp e cidade.
// Depois mostra "Sua vitrine: mercadodaregiao.com.br/loja/..." com Compartilhar e "Criar primeiro anúncio".

type Situacao = "vazio" | "conferindo" | "livre" | "ocupado" | "invalido" | "falhou";

const SLUG_OK = /^[a-z0-9-]{3,60}$/;

/** Digitação → endereço válido: minúsculas, sem acento, espaço vira hífen. */
function limparSlug(t: string): string {
  return t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[\s_]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 60);
}

export function FormLoja({
  cidades,
  cidadeInicial,
  whatsappInicial,
  nomeInicial,
  manterAnuncios,
  avisoTeste,
  assistente,
}: {
  cidades: { nome: string; uf: string }[];
  cidadeInicial: string;
  whatsappInicial: string;
  nomeInicial: string;
  manterAnuncios: boolean;
  /** Ex.: "O teste grátis de 30 dias começa na hora." (null = não mostrar). */
  avisoTeste: string | null;
  assistente?: string;
}) {
  const [estado, acao, enviando] = useActionState<EstadoLoja, FormData>(
    (antes, dados) => envioRecuperavel(criarLoja, antes, dados), null,
  );
  const [nome, setNome] = useState(nomeInicial);
  const [slug, setSlug] = useState(slugTexto(nomeInicial));
  const [slugEditado, setSlugEditado] = useState(false);
  const [situacao, setSituacao] = useState<Situacao>("vazio");
  const fone = useCampoTelefone(whatsappInicial, { aceitaFixo: true, obrigatorio: !whatsappInicial });
  const [cidade, setCidade] = useState(cidadeInicial);
  const [categoria, setCategoria] = useState("");
  const [sobre, setSobre] = useState("");
  const rodada = useRef(0);
  const formulario = useFocoErroLoja<HTMLFormElement>(estado);

  // Confere o endereço 0,4 s depois que a pessoa para de digitar.
  useEffect(() => {
    const minha = ++rodada.current;
    if (!slug) {
      setSituacao("vazio");
      return;
    }
    if (!SLUG_OK.test(slug)) {
      setSituacao("invalido");
      return;
    }
    setSituacao("conferindo");
    const t = setTimeout(async () => {
      try {
        const livre = await verificarSlug(slug);
        if (minha !== rodada.current) return;
        if (livre === "indisponivel") setSituacao("falhou");
        else setSituacao(livre === null ? "invalido" : livre ? "livre" : "ocupado");
      } catch {
        if (minha === rodada.current) setSituacao("falhou");
      }
    }, 400);
    return () => clearTimeout(t);
  }, [slug]);

  const feito = estado?.feito;
  if (feito) return <LojaPronta slug={feito.slug} assistente={assistente} testeAte={feito.teste_expira_em} />;

  const erroDe = (campo: string) => estado?.campos?.[campo];
  const sugestao = situacao === "ocupado" && cidade ? slugTexto(`${slug}-${cidade}`) : null;
  const textoSlug: Record<Situacao, { texto: string; cor: string } | null> = {
    vazio: null,
    conferindo: { texto: "Conferindo se está livre...", cor: "text-texto-suave" },
    livre: { texto: "Endereço livre", cor: "text-verde-escuro" },
    ocupado: { texto: "Esse endereço já está em uso. Escolha outro.", cor: "text-perigo" },
    invalido: { texto: "Use de 3 a 60 letras, números ou hífen.", cor: "text-perigo" },
    falhou: { texto: "Não deu para conferir agora. Você pode continuar.", cor: "text-texto-suave" },
  };
  const status = textoSlug[situacao];

  return (
    <form ref={formulario} onSubmit={aoEnviar(acao)} className="flex flex-col gap-2 wrap-anywhere sm:gap-3" noValidate>
      {manterAnuncios && <p className="text-sm text-texto-suave">Seus anúncios continuam no ar.</p>}
      <fieldset className="grid min-w-0 gap-2 rounded-card border border-borda bg-cartao p-3 sm:grid-cols-2 sm:gap-3 sm:p-4 @max-3xs/conta:px-1">
        <legend className="sr-only">Dados da vitrine</legend>
        <Campo
          tamanho="toque"
          rotulo="Nome da loja"
          name="nome_loja"
          value={nome}
          onChange={(e) => {
            setNome(e.target.value);
            if (!slugEditado) setSlug(slugTexto(e.target.value));
          }}
          maxLength={80}
          required
          autoComplete="organization"
          placeholder="Ex.: João Moto Peças"
          erro={erroDe("nome_loja")}
          dica={avisoComoVaiAparecer(nome)}
        />

        <div className="flex min-w-0 flex-col gap-1">
          <Campo
            tamanho="toque"
            rotulo="Link da sua loja"
            name="slug"
            value={slug}
            onChange={(e) => {
              setSlugEditado(true);
              setSlug(limparSlug(e.target.value));
            }}
            maxLength={60}
            required
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-describedby="situacao-link"
            erro={erroDe("slug")}
            placeholder="nome-da-loja"
            dica={slug && urlAbsoluta(linkLoja(slug))}
          />
          <p id="situacao-link" className={`flex items-center gap-2 text-sm font-semibold empty:hidden [&>svg]:shrink-0 ${status?.cor ?? ""}`} aria-live="polite">
            {situacao === "conferindo" && <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />}
            {situacao === "livre" && <CheckCircle2 className="size-4" aria-hidden />}
            {(situacao === "ocupado" || situacao === "invalido") && <XCircle className="size-4" aria-hidden />}
            {status?.texto}
          </p>
          {sugestao && sugestao !== slug && SLUG_OK.test(sugestao) && (
            <Botao
              variante="secundario"
              tamanho="toque"
              onClick={() => {
                setSlugEditado(true);
                setSlug(sugestao);
              }}
            >
              Usar {sugestao}
            </Botao>
          )}
        </div>
        <Campo
          tamanho="toque"
          rotulo="WhatsApp com DDD"
          name="whatsapp"
          {...fone.campo}
          erro={fone.erro ?? erroDe("whatsapp")}
          dica={whatsappInicial && fone.campo.value !== whatsappInicial
            ? fone.campo.value ? "O número atual fica visível até aprovarmos a troca." : "A loja usará o WhatsApp da sua conta."
            : undefined}
        />

        {cidades.length ? (
          <Seletor
            tamanho="toque"
            rotulo="Cidade da loja"
            id="campo-cidade"
            name="cidade"
            required
            value={cidade}
            onChange={(e) => setCidade(e.target.value)}
            erro={erroDe("cidade")}
          >
            <option value="">Escolha a cidade</option>
            {cidades.map((c) => (
              <option key={c.nome} value={c.nome}>
                {c.nome} – {c.uf}
              </option>
            ))}
          </Seletor>
        ) : (
          <Campo tamanho="toque" rotulo="Cidade da loja" name="cidade" required value={cidade} onChange={(e) => setCidade(e.target.value)} maxLength={80} erro={erroDe("cidade")} />
        )}
      </fieldset>
      <details className="rounded-card border border-borda bg-cartao px-3 sm:px-4 @max-3xs/conta:px-1">
        <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-beringela focus-visible:outline-3 focus-visible:outline-laranja-escuro">
          Categoria e descrição <span className="font-normal text-texto-suave">(opcional)</span>
        </summary>
        <div className="flex flex-col gap-2 pb-3">
          <CadastroLojaAki nome={nome} aplicar={(dados) => {
            setCategoria(dados.categoria);
            setSobre(dados.descricao);
          }} />
          <Campo tamanho="toque" rotulo="Categoria da loja" name="categoria_loja" maxLength={80} opcional
            value={categoria} onChange={(e) => setCategoria(e.target.value)} erro={erroDe("categoria_loja")} />
          <Campo multilinha rotulo="Descrição da loja" name="sobre" rows={4} maxLength={1500} opcional
            value={sobre} onChange={(e) => setSobre(e.target.value)} erro={erroDe("sobre")} />
        </div>
      </details>
      {avisoTeste && <p className="rounded-campo bg-selecao px-3 py-2 text-sm text-beringela">{avisoTeste}</p>}

      <div>
        <AvisoErro mensagem={estado?.erro?.mensagem} />
        <Botao type="submit" tamanho="acao" larguraTotal className={estado?.erro ? "mt-2" : ""} carregando={enviando} textoCarregando="Criando sua loja..." disabled={situacao === "ocupado"}>
          Criar minha loja
        </Botao>
      </div>
    </form>
  );
}
