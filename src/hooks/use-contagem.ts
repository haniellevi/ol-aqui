"use client";

import { useClerk } from "@clerk/nextjs";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

type Resumo = "/api/notificacoes/resumo" | "/api/notificacoes/resumo?previa=1" | "/api/conversas/resumo";
type Sessao = { getToken: (opcoes: { skipCache: boolean }) => Promise<string | null> };
const renovacoes = new WeakMap<Sessao, Promise<string | null>>();
export const EVENTO_RESUMO_CONVERSAS = "olaki:resumo-conversas";

// Os dois contadores podem receber 401 juntos. Compartilha só a renovação em andamento.
export async function lerResumo(url: Resumo, signal: AbortSignal, clerk: { session?: Sessao | null }) {
  const consultar = () => fetch(url, { cache: "no-store", signal });
  const sessao = clerk.session;
  const resposta = await consultar();
  if (resposta.status !== 401 || !sessao || signal.aborted || clerk.session !== sessao) return resposta;
  let renovacao = renovacoes.get(sessao);
  if (!renovacao) {
    renovacao = sessao.getToken({ skipCache: true }).finally(() => renovacoes.delete(sessao));
    renovacoes.set(sessao, renovacao);
  }
  const token = await renovacao;
  if (!token || signal.aborted || clerk.session !== sessao) return resposta;
  // O cookie pode ainda não ter sido atualizado. Nunca encaminhar a credencial para outro destino.
  return fetch(url, {
    cache: "no-store", signal, mode: "same-origin", redirect: "error", credentials: "omit",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export function useContagem(url: Resumo, evento: string, pagina: string) {
  const clerk = useClerk();
  const naPagina = usePathname() === pagina;
  const router = useRouter();
  const [total, setTotal] = useState<number | null>(null);
  const [falhou, setFalhou] = useState(false);
  // Objeto novo a cada leitura: ganhar a mesma quantia outra vez também avisa. Nulo = não deu para saber.
  const [numerosNovos, setNumerosNovos] = useState<{ quantos: number } | null>(null);
  useEffect(() => {
    let ativo = true;
    let anterior: number | null = null;
    let controlador: AbortController | null = null;
    async function atualizar(e?: Event) {
      if (document.visibilityState !== "visible") return;
      // Uma leitura confirmada invalida a consulta iniciada antes dela.
      if (controlador && e?.type !== evento && e?.type !== "online") return;
      controlador?.abort();
      const requisicao = new AbortController();
      controlador = requisicao;
      const prazo = window.setTimeout(() => requisicao.abort(), 15000);
      try {
        const resposta = await lerResumo(url, requisicao.signal, clerk);
        if (!resposta.ok) throw new Error("Contagem indisponível");
        const dados = await resposta.json();
        if (!Number.isSafeInteger(dados.naoLidas) || dados.naoLidas < 0) throw new Error("Contagem inválida");
        if (ativo && controlador === requisicao && !requisicao.signal.aborted) {
          setTotal(dados.naoLidas);
          setNumerosNovos(Number.isSafeInteger(dados.numerosNovos) && dados.numerosNovos >= 0 ? { quantos: dados.numerosNovos } : null);
          setFalhou(false);
          if (url === "/api/conversas/resumo") {
            window.dispatchEvent(new CustomEvent(EVENTO_RESUMO_CONVERSAS, { detail: dados.naoLidas }));
          } else if (naPagina && (e?.type === "online" || (anterior !== null && anterior !== dados.naoLidas))) router.refresh();
          anterior = dados.naoLidas;
        }
      } catch { if (ativo && controlador === requisicao) setFalhou(true); }
      finally {
        window.clearTimeout(prazo);
        if (controlador === requisicao) controlador = null;
      }
    }
    void atualizar();
    const intervalo = window.setInterval(atualizar, naPagina && url === "/api/conversas/resumo" ? 15000 : 60000);
    window.addEventListener("focus", atualizar);
    window.addEventListener("online", atualizar);
    window.addEventListener(evento, atualizar);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      ativo = false;
      controlador?.abort();
      window.clearInterval(intervalo);
      window.removeEventListener("focus", atualizar);
      window.removeEventListener("online", atualizar);
      window.removeEventListener(evento, atualizar);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [clerk, evento, naPagina, router, url]);
  return { total, falhou, numerosNovos };
}
