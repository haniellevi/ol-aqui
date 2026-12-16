import Link from "next/link";
import { caminhoInterno } from "@/lib/caminho-seguro";
import type { ReactNode } from "react";

// Markdown simples e SEGURO para termos, privacidade e ajuda. Nada de HTML: cada trecho vira
// elemento React (o React escapa o texto), então "<script>" digitado aparece como texto.
// Aceita: # / ## / ### títulos, parágrafos, listas com "-" ou "*", listas "1.", **negrito** e
// [texto](link). Links só para caminho interno ("/..."), https://, http:// e mailto:.

type Bloco =
  | { tipo: "titulo"; nivel: 1 | 2 | 3; texto: string; id: string }
  | { tipo: "paragrafo"; linhas: string[] }
  | { tipo: "lista"; ordenada: boolean; itens: string[] };

/** "Quem pode usar" → "quem-pode-usar" (âncora dos títulos). */
export function ancora(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function separar(md: string): Bloco[] {
  const blocos: Bloco[] = [];
  let atual: Bloco | null = null;
  const fechar = () => {
    if (atual) blocos.push(atual);
    atual = null;
  };
  for (const bruta of md.replace(/\r\n?/g, "\n").split("\n")) {
    const linha = bruta.trim();
    if (!linha) {
      fechar();
      continue;
    }
    const titulo = /^(#{1,3})\s+(.+)$/.exec(linha);
    if (titulo) {
      fechar();
      const texto = titulo[2].trim();
      blocos.push({ tipo: "titulo", nivel: titulo[1].length as 1 | 2 | 3, texto, id: ancora(texto) || "secao" });
      continue;
    }
    const item = /^[-*]\s+(.+)$/.exec(linha);
    const numerado = /^\d{1,3}[.)]\s+(.+)$/.exec(linha);
    if (item || numerado) {
      const ordenada = !item;
      const texto = (item ?? numerado)![1];
      const a = atual as Bloco | null;
      if (a?.tipo === "lista" && a.ordenada === ordenada) {
        a.itens.push(texto);
      } else {
        fechar();
        atual = { tipo: "lista", ordenada, itens: [texto] };
      }
      continue;
    }
    const a = atual as Bloco | null;
    if (a?.tipo === "paragrafo") {
      a.linhas.push(linha);
    } else if (a?.tipo === "lista") {
      a.itens[a.itens.length - 1] += ` ${linha}`; // continuação do item
    } else {
      fechar();
      atual = { tipo: "paragrafo", linhas: [linha] };
    }
  }
  fechar();
  const titulos = blocos.filter((b) => b.tipo === "titulo");
  const usados = new Set<string>();
  const reservados = new Set(titulos.map((b) => b.id));
  for (const b of titulos) {
    const base = b.id;
    if (usados.has(base)) {
      let numero = 2;
      while (reservados.has(`${base}-${numero}`) || usados.has(`${base}-${numero}`)) numero++;
      b.id = `${base}-${numero}`;
    }
    usados.add(b.id);
  }
  return blocos;
}

/** Link aceito: caminho interno, https/http ou mailto. Qualquer outro (javascript:, data:...) vira texto. */
export function linkSeguro(url: string): string | null {
  const u = url.trim();
  if (u.startsWith("/")) return caminhoInterno(u); // recusa "//site" e "/\\site"
  if (/^https?:\/\/[^\s/]+[^\s]*$/i.test(u)) return u;
  if (/^mailto:[^\s@]+@[^\s@]+$/i.test(u)) return u;
  return null;
}

const CLASSE_LINK = "inline-flex min-h-toque min-w-toque max-w-full items-center font-semibold text-laranja-escuro underline underline-offset-4";

function emLinha(texto: string, chave: string): ReactNode[] {
  const partes: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let ultimo = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(texto))) {
    if (m.index > ultimo) partes.push(texto.slice(ultimo, m.index));
    const k = `${chave}-${i++}`;
    if (m[1] !== undefined) {
      partes.push(<strong key={k} className="font-semibold">{m[1]}</strong>);
    } else {
      const href = linkSeguro(m[3]);
      if (!href) partes.push(m[2]);
      else if (href.startsWith("/"))
        partes.push(
          <Link key={k} href={href} className={CLASSE_LINK}>
            {m[2]}
          </Link>,
        );
      else
        partes.push(
          <a key={k} href={href} className={CLASSE_LINK} {...(href.startsWith("mailto:") ? {} : { target: "_blank", rel: "noopener noreferrer nofollow" })}>
            {m[2]}
          </a>,
        );
    }
    ultimo = m.index + m[0].length;
  }
  if (ultimo < texto.length) partes.push(texto.slice(ultimo));
  return partes;
}

/** Mantém a introdução e cada subtítulo com a seção à qual pertence. */
export function separarDocumento(md: string) {
  const blocos = separar(md);
  const abertura: Bloco[] = [];
  const secoes: { id: string; titulo: ReactNode; corpo: Bloco[] }[] = [];
  for (const b of blocos) {
    if (b.tipo === "titulo" && b.nivel <= 2) {
      secoes.push({ id: b.id, titulo: emLinha(b.texto, b.id), corpo: [] });
    } else {
      (secoes.at(-1)?.corpo ?? abertura).push(b);
    }
  }
  // Textos curtos e títulos com links mantêm a leitura contínua.
  if (secoes.length < 2 || blocos.some((b) => b.tipo === "titulo" && b.nivel <= 2 && b.texto.includes("]("))) {
    return { abertura: blocos, secoes: [] };
  }
  return { abertura, secoes };
}

/** Texto sem marcação (busca da ajuda). */
export function textoPuro(md: string) {
  return md
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*#]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function Markdown({ texto, className = "", prefixo = "" }: { texto: string; className?: string; prefixo?: string }) {
  return <BlocosMarkdown blocos={separar(texto)} className={className} prefixo={prefixo} />;
}

export function BlocosMarkdown({ blocos, className = "", prefixo = "" }: { blocos: Bloco[]; className?: string; prefixo?: string }) {
  return (
    <div className={`flex flex-col gap-3 text-base leading-6 text-texto [overflow-wrap:anywhere] ${className}`}>
      {blocos.map((b, i) => {
        const k = `b${i}`;
        if (b.tipo === "titulo") {
          const conteudo = emLinha(b.texto, k);
          const id = `${prefixo}${b.id}`;
          if (b.nivel === 3)
            return (
              <h3 key={k} id={id} tabIndex={-1} className="mt-1 scroll-mt-20 text-base font-semibold">
                {conteudo}
              </h3>
            );
          return (
            <h2 key={k} id={id} tabIndex={-1} className="mt-3 scroll-mt-20 text-titulo font-semibold text-beringela">
              {conteudo}
            </h2>
          );
        }
        if (b.tipo === "lista") {
          const Tag = b.ordenada ? "ol" : "ul";
          return (
            <Tag key={k} className={`flex flex-col gap-2 pl-6 ${b.ordenada ? "list-decimal" : "list-disc"}`}>
              {b.itens.map((it, j) => (
                <li key={`${k}-${j}`}>{emLinha(it, `${k}-${j}`)}</li>
              ))}
            </Tag>
          );
        }
        return (
          <p key={k}>
            {b.linhas.map((l, j) => (
              <span key={`${k}-${j}`}>
                {j > 0 && <br />}
                {emLinha(l, `${k}-${j}`)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}
