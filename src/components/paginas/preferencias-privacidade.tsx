"use client";

import { useState } from "react";
import { Folha, FolhaContent, FolhaDescription, FolhaTitle, FolhaTrigger } from "@/components/ui/folha";
import { Botao } from "@/components/ui/botao";
import { NEGADO, type Preferencia } from "@/lib/metricas/consentimento";
import { preferenciaAtual, salvarPreferencia } from "@/lib/metricas/cliente";

export function PreferenciasPrivacidade({ aberto, setAberto, gatilho }: {
  aberto: boolean;
  setAberto: (aberto: boolean) => void;
  gatilho: React.ReactElement;
}) {
  const [rascunho, setRascunho] = useState(preferenciaAtual);
  const escolher = (p: Preferencia) => { salvarPreferencia(p); setAberto(false); };
  return (
    <Folha open={aberto} onOpenChange={(abrir) => { if (abrir) setRascunho(preferenciaAtual()); setAberto(abrir); }}>
      <FolhaTrigger render={gatilho} />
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
  );
}
