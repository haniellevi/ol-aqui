"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Folha, FolhaContent, FolhaDescription, FolhaTitle, FolhaTrigger } from "@/components/ui/folha";
import { Botao } from "@/components/ui/botao";
import { CHAVE_CONSENTIMENTO, EVENTO_CONSENTIMENTO, NEGADO, type Preferencia } from "@/lib/metricas/consentimento";
import { limparIdentificadores, podeMedir, preferenciaAtual, prepararIdentidadeMedicao, salvarPreferencia, sessaoPageviews } from "@/lib/metricas/cliente";
import { rotaNeutra } from "@/lib/metricas/contrato";

export function RastreioVisitas() {
  const caminho = usePathname();
  const [preferencia, setPreferencia] = useState<Preferencia>(NEGADO);
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<Preferencia>(NEGADO);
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
  const escolher = (p: Preferencia) => { salvarPreferencia(p); setAberto(false); };
  if (!rotaNeutra(caminho) && caminho !== "/privacidade") return null;
  return (
    <section aria-label="Preferências de privacidade" className="border-b border-borda bg-cartao p-4 pb-reserva-nav text-base text-texto md:pb-4">
      <Folha open={aberto} onOpenChange={(abrir) => { if (abrir) setRascunho(preferenciaAtual()); setAberto(abrir); }}>
        <div className="mx-auto flex max-w-xl flex-wrap items-center justify-center gap-2">
          <p className="text-sm text-texto-suave">Estatísticas e marketing só com sua autorização.</p>
          <FolhaTrigger render={<Botao className="max-w-full" variante="secundario" tamanho="toque">Preferências de privacidade</Botao>} />
        </div>
        <FolhaContent>
        <FolhaTitle>Você escolhe o que compartilhar</FolhaTitle>
        <FolhaDescription>Estatísticas ajudam a entender as visitas. Marketing permite medir campanhas futuras. Você pode recusar e continuar usando o site.</FolhaDescription>
        <div className="flex flex-wrap gap-2">
          <Botao className="max-w-full" variante="secundario" onClick={() => escolher({ v: 1, estatistica: true, marketing: true })}>Aceitar opcionais</Botao>
          <Botao className="max-w-full" variante="secundario" onClick={() => escolher(NEGADO)}>Recusar opcionais</Botao>
        </div>
        <details>
          <summary className="min-h-toque cursor-pointer py-3 font-semibold text-beringela">Personalizar</summary>
          <label className="flex min-h-toque items-center gap-3"><input type="checkbox" checked={rascunho.estatistica} onChange={(e) => setRascunho({ ...rascunho, estatistica: e.target.checked })} />Estatísticas</label>
          <label className="flex min-h-toque items-center gap-3"><input type="checkbox" checked={rascunho.marketing} onChange={(e) => setRascunho({ ...rascunho, marketing: e.target.checked })} />Marketing</label>
          <Botao className="max-w-full" variante="secundario" onClick={() => escolher(rascunho)}>Salvar escolhas</Botao>
        </details>
        <p>A retirada encerra novas medições neste navegador. Dados necessários à conta e aos avisos do Radar têm escolhas próprias.</p>
        <Botao className="max-w-full" href="/privacidade" variante="texto" onClick={() => setAberto(false)}>Ler política de privacidade</Botao>
        </FolhaContent>
      </Folha>
    </section>
  );
}
