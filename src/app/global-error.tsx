"use client";
import { useEffect } from "react";
import Link from "next/link";
import { registrarErroTela } from "@/lib/falhas-acoes";

// Tela de último recurso: substitui o layout raiz quando ele mesmo quebra. Por isso não importa o CSS
// do site: usa só texto e botões simples, com toque de 44 px.
const estiloBotao = { minHeight: "2.75rem", minWidth: "2.75rem", padding: "0 1rem", fontSize: "1rem", fontWeight: 600 } as const;

export default function ErroGlobal({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("Falha geral do site", error.digest ?? "sem referência");
    void registrarErroTela("erro_pagina_global").catch(() => undefined);
  }, [error]);
  return (
    <html lang="pt-BR">
      <body style={{ margin: 0, padding: "1.25rem", fontFamily: "system-ui, sans-serif", fontSize: "1rem", lineHeight: 1.5 }}>
        <main style={{ maxWidth: "36rem", display: "flex", flexDirection: "column", gap: "1.25rem" }}>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 600 }}>Algo deu errado. Tente de novo.</h1>
          <p>O site não conseguiu abrir agora. Tente novamente em instantes.</p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.75rem" }}>
            <button type="button" onClick={() => reset()} style={estiloBotao}>Tentar novamente</button>
            <Link href="/" style={{ ...estiloBotao, display: "inline-flex", alignItems: "center", textDecoration: "underline" }}>Voltar ao início</Link>
          </div>
        </main>
      </body>
    </html>
  );
}
