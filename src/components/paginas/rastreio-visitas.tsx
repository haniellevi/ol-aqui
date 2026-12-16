"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Botao } from "@/components/ui/botao";
import { CHAVE_CONSENTIMENTO, EVENTO_CONSENTIMENTO, NEGADO, type Preferencia } from "@/lib/metricas/consentimento";
import { limparIdentificadores, podeMedir, preferenciaAtual, prepararIdentidadeMedicao, sessaoPageviews } from "@/lib/metricas/cliente";
import { rotaNeutra } from "@/lib/metricas/contrato";

export function RastreioVisitas() {
  const caminho = usePathname();
  const [preferencia, setPreferencia] = useState<Preferencia>(NEGADO);
  const ultima = useRef<string | null>(null);
  useEffect(() => {
    const atualizar = () => {
      const p = preferenciaAtual();
      setPreferencia(p);
      if (!p.estatistica) { limparIdentificadores(); ultima.current = null; }
    };
    atualizar();
    const outraAba = (e: StorageEvent) => { if (e.key === CHAVE_CONSENTIMENTO || e.key === null) atualizar(); };
    window.addEventListener(EVENTO_CONSENTIMENTO, atualizar);
    window.addEventListener("storage", outraAba);
    return () => {
      window.removeEventListener(EVENTO_CONSENTIMENTO, atualizar);
      window.removeEventListener("storage", outraAba);
    };
  }, []);
  useEffect(() => {
    if (!podeMedir() || !caminho) { ultima.current = null; return; }
    if (ultima.current === caminho) return;
    const controller = new AbortController();
    const enviar = () => {
      if (!podeMedir() || document.visibilityState !== "visible" || ultima.current === caminho) return;
      // Uma tentativa por navegação elegível, inclusive se storage/cookie falhar. Sem fila.
      ultima.current = caminho;
      try {
        const identidade = prepararIdentidadeMedicao(true);
        if (!identidade) return;
        const { visitante, primeira } = identidade;
        const sessao = sessaoPageviews(Date.now(), location.search);
        if (!sessao) return;
        void fetch("/api/visita", {
          method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
          body: JSON.stringify({ visitante, sessao: sessao.id, ocorrencia: crypto.randomUUID(), caminho: rotaNeutra(caminho), origem: sessao.origem, primeira, celular: matchMedia("(pointer: coarse)").matches }),
        }).catch(() => undefined);
      } catch { /* storage indisponível: nenhuma coleta */ }
    };
    const timer = setTimeout(enviar, 0);
    document.addEventListener("visibilitychange", enviar);
    return () => { clearTimeout(timer); controller.abort(); document.removeEventListener("visibilitychange", enviar); };
  }, [caminho, preferencia.estatistica]);
  if (!rotaNeutra(caminho) && caminho !== "/privacidade") return null;

  return (
    <section data-preferencias-privacidade aria-label="Preferências de privacidade" className="border-b border-borda bg-cartao p-4 pb-reserva-nav text-base text-texto md:pb-4">
      <div className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-2">
        <p className="text-sm text-texto-suave">Estatísticas e marketing só com sua autorização.</p>
        <BotaoPreferencias />
      </div>
    </section>
  );
}

export function BotaoPreferencias({ conta = false }: { conta?: boolean }) {
  const [aberto, setAberto] = useState<boolean | null>(false);
  const [Painel, setPainel] = useState<typeof import("./preferencias-privacidade").PreferenciasPrivacidade | null>(null);
  async function abrirPreferencias() {
    setAberto(true);
    try {
      const { PreferenciasPrivacidade } = await import("./preferencias-privacidade");
      setPainel(() => PreferenciasPrivacidade);
    } catch {
      setAberto(null);
    }
  }
  const gatilho = (
    <Botao className={conta ? "max-w-full px-2" : "max-w-full"} variante={conta ? "texto" : "secundario"} tamanho="toque" aria-haspopup="dialog"
      carregando={!Painel && aberto === true} onClick={Painel ? undefined : abrirPreferencias}>
      {conta ? "Estatísticas e marketing" : "Preferências de privacidade"}
    </Botao>
  );
  return (
    <>
      {Painel ? <Painel aberto={aberto === true} setAberto={setAberto} gatilho={gatilho} /> : gatilho}
      {aberto === null && <p role="alert">Não foi possível abrir as preferências. Tente de novo.</p>}
    </>
  );
}
