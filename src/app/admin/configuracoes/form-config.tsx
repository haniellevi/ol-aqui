"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useId, useRef } from "react";
import { estiloCampo } from "@/components/admin/ui";
import { RetornoGestao, useGestaoForm } from "@/components/admin/form-gestao";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { classesCampo } from "@/components/ui/input";
import { Campo } from "@/components/ui/campo";
import { useCampoTelefone } from "@/components/ui/use-campo-telefone";
import { CampoBusca } from "@/components/admin/campo-busca";
import { CHAVES_COM_CONFIRMACAO, DIAS_DA_SEMANA, efeitoDaMudanca, emCentavos, valorGravadoLegivel, valorParaForm, type Opcao, type TipoValor } from "@/lib/admin/config";
import { criarExcecao, removerExcecao, salvarConfig } from "./actions";

/** Até este tanto de opções, lista simples; acima, campo com filtro digitando. */
const LISTA_CURTA = 6;

const AJUDA: Record<TipoValor, string> = {
  numero: "",
  centavos: "",
  lista_de_numeros: "Um prazo por linha, em horas inteiras. Ex.: 24.",
  dias_da_semana: "",
  texto: "Deixe vazio para não usar.",
  lista: "Um item por linha.",
  mapa: "Um item por linha. Use categoria = valor.",
  json: "Formato JSON.",
  simnao: "",
};

function CampoWhatsappSuporte({ valor }: { valor: string }) {
  const telefone = useCampoTelefone(valor, { aceitaFixo: true });
  return <Campo id={useId()} rotulo="WhatsApp do suporte" name="valor" opcional {...telefone.campo} erro={telefone.erro} />;
}

function CampoValor({ tipo, valor, chave, opcoes, rotulo }: { tipo: TipoValor; valor: unknown; chave: string; opcoes?: Opcao[]; rotulo: string }) {
  const ajudaId = useId();
  if (chave === "contato.whatsapp_suporte") return <CampoWhatsappSuporte valor={String(valor ?? "")} />;
  const texto = valorParaForm(tipo, valor);
  const ajuda = [AJUDA[tipo], emCentavos(chave) ? "Digite em reais, com vírgula. Ex.: 9,90." : ""].filter(Boolean).join(" ");
  if (tipo === "simnao") {
    return (
      <NativeSelect name="valor" aria-label={rotulo} defaultValue={texto}>
        <option value="true">Sim</option>
        <option value="false">Não</option>
      </NativeSelect>
    );
  }
  if (tipo === "dias_da_semana") {
    const marcados = texto.split("\n");
    return (
      <fieldset>
        <legend className="sr-only">{rotulo}</legend>
        <div className="grid grid-cols-2 gap-x-2 @3xs/painel:grid-cols-3">
          {DIAS_DA_SEMANA.map((dia, n) => (
            <label key={dia} className="flex min-h-toque min-w-0 items-center gap-2 text-sm text-beringela">
              <input type="checkbox" name="valor" value={n} defaultChecked={marcados.includes(String(n))} className="size-5 shrink-0 accent-laranja-escuro" />
              <span className="first-letter:uppercase">{dia}</span>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (opcoes && opcoes.length > LISTA_CURTA) {
    // lista longa: a pessoa digita algumas letras e a lista filtra na hora
    const comAtual = opcoes.some((o) => o.valor === texto) || !texto ? opcoes : [{ valor: texto, nome: `${texto} (valor atual, fora da lista)` }, ...opcoes];
    return <CampoBusca nome="valor" opcoes={comAtual} valorInicial={texto} rotulo={rotulo} placeholder="Digite para filtrar" />;
  }
  if (opcoes && opcoes.length > 0) {
    const conhecido = opcoes.some((o) => o.valor === texto);
    return (
      <NativeSelect name="valor" aria-label={rotulo} defaultValue={texto}>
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
      {tipo === "numero" || tipo === "centavos" || tipo === "texto" ? (
        <input name="valor" aria-label={rotulo} aria-describedby={ajuda ? ajudaId : undefined} defaultValue={texto} inputMode={tipo === "numero" || tipo === "centavos" ? "decimal" : "text"} className={estiloCampo} />
      ) : (
        <textarea
          name="valor"
          aria-label={rotulo}
          aria-describedby={ajuda ? ajudaId : undefined}
          defaultValue={texto}
          rows={Math.min(8, Math.max(3, texto.split("\n").length))}
          className={`${classesCampo} admin-campo py-2 font-mono`}
        />
      )}
      {ajuda && <p id={ajudaId} className="mt-1 text-legenda text-texto-suave">{ajuda}</p>}
    </>
  );
}

export function FormConfig({ id, chave, tipo, valor, opcoes, rotulo = chave, versao }: { id: string; chave: string; tipo: TipoValor; valor: unknown; opcoes?: Opcao[]; rotulo?: string; versao: string }) {
  const [estado, enviar, pendente] = useGestaoForm(salvarConfig);
  const confirmar = useConfirmar();
  const formulario = useRef<HTMLFormElement>(null);
  // Nome que a pessoa entende: Sim/Não e o nome da opção escolhida, não o código guardado (true, pf, sandbox).
  const nomeDo = (texto: string) => (tipo === "simnao" ? (texto === "true" ? "Sim" : "Não") : (opcoes?.find((o) => o.valor === texto)?.nome ?? texto));
  const textoDe = (texto: string) => nomeDo(texto.trim()).replaceAll("\n", " · ") || "vazio";
  const antes = textoDe(valorParaForm(tipo, valor));
  // Chave que cobra, manda mensagem ou vale para todos: mostra o valor antigo e o novo antes de salvar.
  const pedeConfirmacao = CHAVES_COM_CONFIRMACAO.has(chave);
  const aoEnviar = pedeConfirmacao
    ? confirmarAntes(confirmar, () => {
        const campo = formulario.current?.elements.namedItem("valor") as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;
        const digitado = campo?.value ?? "";
        // Chave em centavos: o "Depois" sai em reais, como o servidor vai gravar. Se ele recusaria, não pergunta: o servidor avisa.
        const depois = tipo === "centavos" ? valorGravadoLegivel(tipo, digitado) : textoDe(digitado);
        if (depois === null) return null;
        if (depois === antes) return null;
        // Diz o efeito real quando a chave tem frase própria (ex.: Produção cobra de verdade; zero desliga).
        const efeito = efeitoDaMudanca(chave, tipo, digitado) ?? "A mudança vale para todas as regiões que seguem a regra geral.";
        return {
          titulo: "Confirmar a mudança?",
          texto: `Antes: ${antes}. Depois: ${depois}. ${efeito}`,
          acao: "Salvar",
        };
      }, enviar)
    : enviar;
  return (
    <form ref={formulario} method="post" onSubmit={aoEnviar} aria-label={rotulo} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="versao" value={versao} />
      <input type="hidden" name="tipo" value={tipo} />
      <CampoValor key={valorParaForm(tipo, valor)} tipo={tipo} valor={valor} chave={chave} opcoes={opcoes} rotulo={rotulo} />
      <div className="flex flex-wrap items-center gap-2">
        <Botao type="submit" variante="secundario" tamanho="toque" carregando={pendente} textoCarregando="Salvando...">Salvar</Botao>
        <RetornoGestao estado={estado} />
      </div>
    </form>
  );
}

export function FormExcecao({
  chave,
  rotulo,
  tipo,
  valor,
  regioes,
  opcoes,
}: {
  chave: string;
  rotulo: string;
  tipo: TipoValor;
  valor: unknown;
  regioes: { id: string; nome: string }[];
  opcoes?: Opcao[];
}) {
  const [estado, enviar, pendente] = useGestaoForm(criarExcecao);
  return (
    <details className="rounded-campo bg-fundo px-2">
      <summary className="min-h-toque cursor-pointer py-3 text-sm font-semibold text-beringela">Criar exceção regional</summary>
      <form key={regioes.length} method="post" onSubmit={enviar} aria-label={`Exceção regional de ${rotulo}`} className="space-y-2 py-2">
        <input type="hidden" name="chave" value={chave} />
        <input type="hidden" name="tipo" value={tipo} />
        <NativeSelect name="microrregiao_id" required aria-label="Região da exceção" defaultValue="">
          <option value="" disabled>
            Região
          </option>
          {regioes.map((r) => (
            <option key={r.id} value={r.id}>
              {r.nome}
            </option>
          ))}
        </NativeSelect>
        <CampoValor tipo={tipo} valor={valor} chave={chave} opcoes={opcoes} rotulo={`Valor regional de ${rotulo}`} />
        <Botao type="submit" variante="secundario" tamanho="toque" carregando={pendente} textoCarregando="Criando...">Criar exceção</Botao>
        <RetornoGestao estado={estado} />
      </form>
    </details>
  );
}

export function RemoverExcecao({ id, regiao, rotulo }: { id: string; regiao: string; rotulo: string }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useActionState(removerExcecao, null);
  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, {
      titulo: "Remover exceção regional?",
      texto: `A região ${regiao} voltará a usar o valor geral de “${rotulo}”.`,
      acao: "Remover",
      perigo: true,
    })}>
      <input type="hidden" name="id" value={id} />
      <Botao type="submit" variante="texto" tamanho="toque" aria-label={`Remover exceção de ${regiao}`} className="max-w-full px-1 text-sm text-perigo" carregando={pendente} textoCarregando="Removendo...">Remover exceção</Botao>
      <RetornoGestao estado={estado} />
    </form>
  );
}
