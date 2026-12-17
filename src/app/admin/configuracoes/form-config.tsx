"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useId } from "react";
import { Aviso, estiloBotaoSec, estiloCampo } from "@/components/admin/ui";
import { Campo } from "@/components/ui/campo";
import { useCampoTelefone } from "@/components/ui/use-campo-telefone";
import { CampoBusca } from "@/components/admin/campo-busca";
import { emCentavos, valorParaForm, type Opcao, type TipoValor } from "@/lib/admin/config";
import { criarExcecao, salvarConfig } from "./actions";

/** Até este tanto de opções, lista simples; acima, campo com filtro digitando. */
const LISTA_CURTA = 6;

const AJUDA: Record<TipoValor, string> = {
  numero: "",
  texto: "Deixe vazio para não usar.",
  lista: "Um item por linha.",
  mapa: "Um item por linha, no formato: categoria = valor",
  json: "Formato JSON.",
  simnao: "",
};

function CampoWhatsappSuporte({ valor }: { valor: string }) {
  const telefone = useCampoTelefone(valor, { aceitaFixo: true });
  return <Campo id={useId()} rotulo="WhatsApp do suporte" name="valor" opcional {...telefone.campo} erro={telefone.erro} />;
}

function CampoValor({ tipo, valor, chave, opcoes }: { tipo: TipoValor; valor: unknown; chave: string; opcoes?: Opcao[] }) {
  const ajudaId = useId();
  if (chave === "contato.whatsapp_suporte") return <CampoWhatsappSuporte valor={String(valor ?? "")} />;
  const texto = valorParaForm(tipo, valor);
  const ajuda = [AJUDA[tipo], emCentavos(chave) ? "Valores em centavos (R$ 9,90 = 990)." : ""].filter(Boolean).join(" ");
  if (tipo === "simnao") {
    return (
      <NativeSelect name="valor" aria-label={`Valor de ${chave}`} defaultValue={texto} className="mt-1">
        <option value="true">Sim</option>
        <option value="false">Não</option>
      </NativeSelect>
    );
  }
  if (opcoes && opcoes.length > LISTA_CURTA) {
    // lista longa: a pessoa digita algumas letras e a lista filtra na hora
    const comAtual = opcoes.some((o) => o.valor === texto) || !texto ? opcoes : [{ valor: texto, nome: `${texto} (valor atual, fora da lista)` }, ...opcoes];
    return <CampoBusca nome="valor" opcoes={comAtual} valorInicial={texto} rotulo={chave} placeholder="Digite parte do nome para filtrar" />;
  }
  if (opcoes && opcoes.length > 0) {
    const conhecido = opcoes.some((o) => o.valor === texto);
    return (
      <NativeSelect name="valor" aria-label={`Valor de ${chave}`} defaultValue={texto} className="mt-1">
        {!conhecido && <option value={texto}>{texto || "(vazio)"} (valor atual, fora da lista)</option>}
        {opcoes.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.nome}
          </option>
        ))}
      </NativeSelect>
    );
  }
  return (
    <>
      {tipo === "numero" || tipo === "texto" ? (
        <input name="valor" aria-label={`Valor de ${chave}`} aria-describedby={ajuda ? ajudaId : undefined} defaultValue={texto} inputMode={tipo === "numero" ? "decimal" : "text"} className={estiloCampo} />
      ) : (
        <textarea
          name="valor"
          aria-label={`Valor de ${chave}`}
          aria-describedby={ajuda ? ajudaId : undefined}
          defaultValue={texto}
          rows={Math.min(8, Math.max(3, texto.split("\n").length))}
          className={`${estiloCampo} h-auto py-2 font-mono`}
        />
      )}
      {ajuda && <p id={ajudaId} className="mt-1 text-legenda text-texto-suave">{ajuda}</p>}
    </>
  );
}

export function FormConfig({ id, chave, tipo, valor, opcoes }: { id: string; chave: string; tipo: TipoValor; valor: unknown; opcoes?: Opcao[] }) {
  const [estado, acao, pendente] = useActionState(salvarConfig, null);
  return (
    <form action={acao} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="tipo" value={tipo} />
      <CampoValor tipo={tipo} valor={valor} chave={chave} opcoes={opcoes} />
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={pendente} className={estiloBotaoSec}>
          {pendente ? "Salvando…" : "Salvar"}
        </button>
        {estado?.ok && <span role="status" className="text-sm font-semibold text-verde-escuro">{estado.ok}</span>}
      </div>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}

export function FormExcecao({
  chave,
  tipo,
  valor,
  regioes,
  opcoes,
}: {
  chave: string;
  tipo: TipoValor;
  valor: unknown;
  regioes: { id: string; nome: string }[];
  opcoes?: Opcao[];
}) {
  const [estado, acao, pendente] = useActionState(criarExcecao, null);
  return (
    <details className="rounded-card bg-fundo px-3">
      <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-beringela">Criar exceção para uma região</summary>
      <form action={acao} className="space-y-2 pb-3">
        <input type="hidden" name="chave" value={chave} />
        <input type="hidden" name="tipo" value={tipo} />
        <NativeSelect name="microrregiao_id" aria-label={`Região da exceção de ${chave}`} defaultValue="" className="mt-1">
          <option value="" disabled>
            Escolha a região
          </option>
          {regioes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </NativeSelect>
        <CampoValor tipo={tipo} valor={valor} chave={chave} opcoes={opcoes} />
        <button disabled={pendente} className={estiloBotaoSec}>
          {pendente ? "Criando…" : "Criar exceção"}
        </button>
        {estado?.ok && <Aviso tipo="ok">{estado.ok}</Aviso>}
        {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
      </form>
    </details>
  );
}
