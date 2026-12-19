"use client";

import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Printer, Search } from "lucide-react";
import { Aviso } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Campo } from "@/components/ui/campo";
import { LINK_ADMIN_COMPLIANCE } from "@/lib/rotas";
import { abrirConsulta, pedirRelatorio } from "./actions";

// Formulários da tela 8. Cada botão gira e troca o texto enquanto trabalha (sem toque duplo).

/** Antes de ver qualquer dado: o motivo (ex.: número do ofício). */
export function FormAbrirConsulta({ aviso }: { aviso: string }) {
  const [estado, acao, pendente] = useActionState(abrirConsulta, null);
  return (
    <form action={acao} className="space-y-2">
      <Campo
        rotulo="Motivo da consulta"
        tamanho="toque"
        name="motivo"
        required
        minLength={3}
        maxLength={500}
        placeholder="Ofício nº 123/2026"
        dica={aviso}
        autoComplete="off"
      />
      <div>
        <Botao type="submit" tamanho="acao" larguraTotal carregando={pendente} textoCarregando="Abrindo...">
          Começar consulta
        </Botao>
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

/** Busca por pessoa, celular ou anúncio. Vai pelo endereço (?c=&q=), sem o motivo. */
export function FormBusca({ consulta, termo }: { consulta: string; termo: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  return (
    <form
      action={LINK_ADMIN_COMPLIANCE}
      method="get"
      className="space-y-1"
      onSubmit={(e) => {
        e.preventDefault();
        const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
        iniciar(() => router.push(`${LINK_ADMIN_COMPLIANCE}?c=${consulta}&q=${encodeURIComponent(q)}`));
      }}
    >
      <input type="hidden" name="c" value={consulta} />
      <div className="flex flex-wrap items-end gap-2">
        <Campo
          className="grow basis-40"
          rotulo="Buscar pessoa ou anúncio"
          id="consulta-busca"
          aria-describedby="consulta-dica"
          name="q"
          required
          minLength={3}
          maxLength={120}
          defaultValue={termo}
          autoComplete="off"
          tamanho="toque"
          enterKeyHint="search"
        />
        <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full px-2" carregando={pendente} textoCarregando="Buscando..." icone={<Search />}>
          Buscar
        </Botao>
      </div>
      <p id="consulta-dica" className="text-legenda text-texto-suave">Celular com DDD, e-mail, nome, CNPJ, título ou código do anúncio.</p>
      {termo.length > 0 && termo.length < 3 && <p role="alert" className="text-sm text-perigo">Digite pelo menos 3 letras ou números.</p>}
    </form>
  );
}

/** Gerar o relatório para imprimir. O motivo vai no cabeçalho (pode ser outro número de ofício). */
export function FormRelatorio({ consulta, usuario, motivoConsulta }: { consulta: string; usuario: string; motivoConsulta: string }) {
  const [estado, acao, pendente] = useActionState(pedirRelatorio, null);
  return (
    <form action={acao} className="space-y-2">
      <input type="hidden" name="consulta" value={consulta} />
      <input type="hidden" name="usuario" value={usuario} />
      <Campo
        rotulo="Motivo do relatório"
        tamanho="toque"
        name="motivo"
        required
        minLength={3}
        maxLength={500}
        defaultValue={motivoConsulta}
        dica="Fica registrado e aparece no início do relatório."
        autoComplete="off"
      />
      <div>
        <Botao type="submit" tamanho="acao" larguraTotal carregando={pendente} textoCarregando="Gerando..." icone={<FileText />}>
          Gerar relatório
        </Botao>
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

/** Abre a janela de impressão do navegador (dá para escolher "Salvar como PDF"). */
export function BotaoImprimir() {
  return (
    <Botao type="button" tamanho="acao" className="max-w-full" onClick={() => window.print()} icone={<Printer />}>
      Imprimir ou salvar em PDF
    </Botao>
  );
}
