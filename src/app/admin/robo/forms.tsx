"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useState, useTransition } from "react";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { CampoBusca, type OpcaoBusca } from "@/components/admin/campo-busca";
import { reais } from "@/lib/admin/formato";
import type { ModeloAoVivo } from "@/lib/aki/catalogo-ao-vivo";
import type { ModeloIA, ProvedorIA, ResultadoTeste } from "@/lib/aki/tipos";
import {
  buscarModelos,
  escolherModelo,
  ligarGeral,
  ligarRegiao,
  resolverBuscaVazia,
  salvarLimites,
  salvarModelo,
  salvarTextos,
  testarModelo,
} from "./actions";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { RetornoGestao as Retorno, useGestaoForm } from "@/components/admin/form-gestao";
import { Alert } from "@/components/ui/alert";

const NOMES_PROVEDOR: Record<ProvedorIA, string> = { openrouter: "OpenRouter", anthropic: "Anthropic", openai: "OpenAI" };

const us = (n: number | null) => (n == null ? "?" : `US$ ${n.toLocaleString("pt-BR", { maximumFractionDigits: 3 })}`);

/** Linha de apoio de cada modelo na lista: preço e data. */
function detalheModelo(m: ModeloAoVivo): string {
  const preco = m.preco_entrada_usd == null ? "preço não informado" : `entrada ${us(m.preco_entrada_usd)} · saída ${us(m.preco_saida_usd)} por milhão`;
  return [preco, m.lancado_em ? `lançado em ${m.lancado_em.split("-").reverse().join("/")}` : ""].filter(Boolean).join(" · ");
}

/** Mesma regra do servidor: lê imagem, usa ferramentas e tem preço. */
const serveParaOAki = (m: ModeloAoVivo) => m.le_imagem && m.usa_ferramentas && m.preco_entrada_usd !== null && m.preco_saida_usd !== null;

/** A página pode ser consultada sem disparar chamadas aos provedores. */
function useModelosAoVivo(provedor: ProvedorIA) {
  const [carregando, iniciar] = useTransition();
  const [lista, setLista] = useState<{ provedor: ProvedorIA; modelos: ModeloAoVivo[]; erro?: string } | null>(null);
  const atual = lista?.provedor === provedor ? lista : null;
  function consultar() {
    iniciar(async () => {
      try {
        const r = await buscarModelos(provedor);
        setLista(r.ok ? { provedor, modelos: r.modelos } : { provedor, modelos: [], erro: r.erro });
      } catch {
        setLista({ provedor, modelos: [], erro: "A consulta falhou. Tente novamente." });
      }
    });
  }
  return {
    carregando, modelos: atual?.modelos ?? [], erro: atual?.erro,
    botao: !atual || atual.erro
      ? <Botao variante="secundario" className="max-w-full" tamanho="toque" carregando={carregando} textoCarregando="Consultando..." onClick={consultar}>
          {atual?.erro ? "Consultar novamente" : "Consultar modelos"}
        </Botao>
      : null,
  };
}

function SeletorProvedor({ valor, onMudar, chaves, nome }: { valor: string; onMudar: (p: ProvedorIA) => void; chaves?: Record<string, boolean>; nome?: string }) {
  return (
    <label className="block text-sm font-semibold">
      Provedor
      <NativeSelect name={nome} value={valor} onChange={(e) => onMudar(e.target.value as ProvedorIA)} className="mt-1">
        {!valor && (
          <option value="" disabled>
            Escolha o provedor
          </option>
        )}
        {(Object.keys(NOMES_PROVEDOR) as ProvedorIA[]).map((p) => (
          <option key={p} value={p}>
            {NOMES_PROVEDOR[p]}
            {chaves && !chaves[p] ? " (falta a chave)" : ""}
          </option>
        ))}
      </NativeSelect>
    </label>
  );
}

export function FormLigarGeral({ ligado }: { ligado: boolean }) {
  const [estado, enviar, pendente] = useGestaoForm(ligarGeral);
  const confirmar = useConfirmar();
  const acao = ligado ? "Desligar a Lia" : "Ligar a Lia";
  return (
    <form method="post" onSubmit={confirmarAntes(confirmar, {
      titulo: acao + "?",
      texto: "A mudança vale para todas as regiões que seguem a regra geral. As exceções continuam como estão.",
      perigo: ligado, acao,
    }, enviar)} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <input type="hidden" name="ligar" value={ligado ? "0" : "1"} />
      <p className="text-sm">Regra geral · <strong className={ligado ? "text-verde-escuro" : "text-perigo"}>{ligado ? "Ligada" : "Desligada"}</strong></p>
      <Botao type="submit" tamanho="toque" variante="secundario" className="max-w-full px-3 text-sm" carregando={pendente} textoCarregando="Salvando...">{acao}</Botao>
      <Retorno estado={estado} />
    </form>
  );
}

export function FormRegiao({ id, nome, situacao }: { id: string; nome: string; situacao: "ligado" | "desligado" | "geral" }) {
  const [estado, enviar, pendente] = useGestaoForm(ligarRegiao);
  const inicial = situacao === "geral" ? "geral" : situacao === "ligado" ? "ligar" : "desligar";
  const [modo, setModo] = useState(inicial);
  const confirmar = useConfirmar();
  return (
    <form method="post" onSubmit={confirmarAntes(confirmar, {
      titulo: modo === "geral" ? "Remover a exceção?" : modo === "ligar" ? "Ligar a Lia?" : "Desligar a Lia?",
      texto: modo === "geral" ? `A região ${nome} voltará a seguir a regra geral.` : `A mudança vale só para ${nome}.`,
      acao: "Salvar", perigo: modo !== "ligar",
    }, enviar)} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="microrregiao_id" value={id} />
      <label className="min-w-0 flex-1 basis-44 text-sm font-semibold">
        {nome}
        <NativeSelect name="modo" value={modo} onChange={(e) => setModo(e.target.value)} className="mt-1" disabled={pendente}>
          <option value="geral">Seguir o geral</option>
          <option value="ligar">Ligada aqui</option>
          <option value="desligar">Desligada aqui</option>
        </NativeSelect>
      </label>
      <Botao type="submit" variante="secundario" tamanho="toque" aria-label={`Salvar região ${nome}`} disabled={modo === inicial} carregando={pendente} textoCarregando="Salvando...">Salvar</Botao>
      <Retorno estado={estado} />
    </form>
  );
}

/* ----------------------------- Provedor e modelo ----------------------------- */

export function FormModeloEscolhido({
  tipo,
  titulo,
  atual,
  modelos,
  chaves,
}: {
  tipo: "conversa" | "foto";
  titulo: string;
  /** "provedor|modelo" salvo agora */
  atual: string;
  /** catálogo (ativos que servem): usado só para avisar se o salvo saiu de uso */
  modelos: ModeloIA[];
  chaves: Record<string, boolean>;
}) {
  const [estado, enviar, pendente] = useGestaoForm(escolherModelo);
  const confirmar = useConfirmar();
  const [teste, setTeste] = useState<ResultadoTeste | null>(null);
  const [testando, iniciarTeste] = useTransition();
  const [provAtual, ...resto] = atual.split("|");
  const modeloAtual = resto.join("|");
  const provedorValido = (Object.keys(NOMES_PROVEDOR) as string[]).includes(provAtual);
  // provedor salvo inválido (ex.: "deepseek"): começa pelo OpenRouter, que tem a lista pública
  const [provedor, setProvedor] = useState<ProvedorIA>(provedorValido ? (provAtual as ProvedorIA) : "openrouter");
  const [modelo, setModelo] = useState(provedorValido && provAtual === provedor ? modeloAtual : "");
  const { carregando, modelos: aoVivo, erro, botao } = useModelosAoVivo(provedor);
  const servem = aoVivo.filter(serveParaOAki);
  const opcoes: OpcaoBusca[] = servem.map((m) => ({ valor: m.modelo, nome: m.nome, detalhe: `${m.modelo} · ${detalheModelo(m)}` }));
  // o modelo salvo continua aparecendo mesmo que tenha saído da lista do provedor
  if (modelo && !opcoes.some((o) => o.valor === modelo)) opcoes.unshift({ valor: modelo, nome: modelo, detalhe: "modelo salvo agora" });
  const atualServe = modelos.some((m) => `${m.provedor}|${m.modelo}` === atual);
  const escolhido = modelo ? `${provedor}|${modelo}` : "";

  return (
    <div className="space-y-2 border-t border-borda pt-2">
      <form method="post" onSubmit={enviar} className="space-y-2">
        <input type="hidden" name="tipo" value={tipo} />
        <input type="hidden" name="modelo" value={escolhido} />
        <h3 className="text-base font-semibold text-beringela">{titulo}</h3>
        <p className="text-legenda text-texto-suave">Atual · {modeloAtual ? atual.replace("|", " · ") : "Nenhum"}</p>
        <SeletorProvedor
          valor={provedor}
          chaves={chaves}
          onMudar={(p) => {
            setProvedor(p);
            setModelo("");
            setTeste(null);
          }}
        />
        {botao}
        {!botao && <div className="text-sm font-semibold">
          Modelo
          <CampoBusca
            key={`${provedor}|${carregando}`}
            rotulo={titulo}
            opcoes={opcoes}
            valorInicial={modelo}
            desativado={carregando || !!erro}
            placeholder={carregando ? "Carregando a lista do provedor…" : "Digite parte do nome. Ex.: deepseek flash"}
            onEscolher={(v) => {
              setModelo(v);
              setTeste(null);
            }}
          />
          {!carregando && !erro && (
            <p className="mt-1 text-legenda font-normal text-texto-suave">
              {servem.length} {servem.length === 1 ? "modelo compatível" : "modelos compatíveis"}. Ao salvar, o modelo entra no catálogo com o preço do provedor.
            </p>
          )}
        </div>}
        {erro && <Aviso tipo="erro">{erro}</Aviso>}
        {!atualServe && (
          <p className="text-legenda text-aviso">
            Escolha e salve um modelo compatível para usar esta função.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {!botao && <Botao type="submit" variante="secundario" tamanho="toque" disabled={testando || !escolhido} carregando={pendente} textoCarregando="Salvando...">Salvar</Botao>}
          <Botao variante="secundario" tamanho="toque" disabled={pendente || !escolhido}
            carregando={testando} textoCarregando="Testando..."
            onClick={async () => {
              if (!await confirmar({ titulo: "Testar o modelo?", texto: <>O provedor pode cobrar pelo teste de <span className="[overflow-wrap:anywhere]">{modelo}</span>. O modelo em uso não muda.</>, acao: "Testar" })) return;
              iniciarTeste(async () => {
                setTeste(null);
                try {
                  setTeste(await testarModelo(tipo, escolhido));
                } catch {
                  setTeste({ ok: false, erro: "Não foi possível confirmar o resultado do teste." });
                }
              });
            }}
          >Testar</Botao>
        </div>
        <Retorno estado={estado} />
      </form>
      {teste &&
        (teste.ok ? (
          <Alert variant="success" role="status" className="flex flex-col gap-1">
            <p>
              <strong>Resposta:</strong> {teste.resposta}
            </p>
            <p>
              Tempo: {(teste.latenciaMs / 1000).toFixed(1)} s · Custo: {teste.custoCentavos == null ? "não gravado" : reais(teste.custoCentavos)} · Modelo: {teste.modelo}
            </p>
          </Alert>
        ) : (
          <Aviso tipo="erro">{teste.erro}</Aviso>
        ))}
    </div>
  );
}

/* --------------------------- Limites e orçamento --------------------------- */

export function FormLimites(p: { limite: number; orcamentoReais: string; alerta: number; cotacao: number; reservaTokens: number }) {
  const [estado, enviar, pendente] = useGestaoForm(salvarLimites);
  return (
    <form method="post" onSubmit={enviar} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <label className="text-sm font-semibold">
        Mensagens por pessoa ao dia
        <input name="limite_diario" required type="number" min={0} max={1000} defaultValue={p.limite} className={estiloCampo} />
      </label>
      <label className="text-sm font-semibold">
        Orçamento do mês (R$)
        <input name="orcamento_reais" required inputMode="decimal" defaultValue={p.orcamentoReais} className={estiloCampo} />
      </label>
      <label className="text-sm font-semibold">
        Alerta de uso (%)
        <input name="alerta_percentual" required type="number" min={1} max={100} defaultValue={p.alerta} className={estiloCampo} />
      </label>
      <label className="text-sm font-semibold">
        Cotação do dólar (R$)
        <input name="cotacao_dolar" required inputMode="decimal" defaultValue={String(p.cotacao).replace(".", ",")} className={estiloCampo} />
      </label>
      <label className="text-sm font-semibold sm:col-span-full">
        Reserva por resposta (tokens de entrada)
        <input name="reserva_tokens_entrada" required type="number" min={0} max={1000000} defaultValue={p.reservaTokens} className={estiloCampo} />
      </label>
      <p className="text-legenda text-texto-suave sm:col-span-full">
        A Lia reserva o custo estimado e depois desconta o gasto real. Quando o saldo acaba, as respostas param até o próximo mês ou um aumento do orçamento.
      </p>
      <div className="sm:col-span-full">
        <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full" carregando={pendente} textoCarregando="Salvando...">Salvar limites</Botao>
      </div>
      <div className="sm:col-span-full">
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

/* --------------------------------- Textos --------------------------------- */

export function FormTextos(p: { boasVindas: string; avisoIa: string; sugestoes: string[]; temas: string[] }) {
  const [estado, enviar, pendente] = useGestaoForm(salvarTextos);
  return (
    <form method="post" onSubmit={enviar} className="space-y-2">
      <label className="block text-sm font-semibold">
        Mensagem de boas-vindas
        <textarea name="boas_vindas" required rows={3} maxLength={600} defaultValue={p.boasVindas} className={`${estiloCampo} h-auto py-2`} />
      </label>
      <label className="block text-sm font-semibold">
        Aviso de IA no topo da conversa
        <textarea name="aviso_ia" required rows={2} maxLength={300} defaultValue={p.avisoIa} className={`${estiloCampo} h-auto py-2`} />
      </label>
      <label className="block text-sm font-semibold">
        Sugestões de perguntas (uma por linha, até 6)
        <textarea name="sugestoes" rows={4} defaultValue={p.sugestoes.join("\n")} className={`${estiloCampo} h-auto py-2`} />
      </label>
      <label className="block text-sm font-semibold">
        Temas proibidos (um por linha, até 30)
        <textarea name="temas_proibidos" rows={4} defaultValue={p.temas.join("\n")} className={`${estiloCampo} h-auto py-2`} />
      </label>
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full" carregando={pendente} textoCarregando="Salvando...">Salvar textos</Botao>
      <Retorno estado={estado} />
    </form>
  );
}

/* --------------------------- Catálogo de modelos --------------------------- */

const usd = (n: number | null) => (n == null ? "" : String(n));

export function FormModelo({ modelo }: { modelo?: ModeloIA }) {
  const novo = !modelo;
  const [estado, enviar, pendente] = useGestaoForm(salvarModelo);
  const [provedor, setProvedor] = useState<ProvedorIA>(modelo?.provedor ?? "openrouter");
  // novo modelo: a lista vem do provedor e, ao escolher, preenche nome, preços e capacidades
  const { carregando, modelos: aoVivo, erro, botao } = useModelosAoVivo(provedor);
  const [pre, setPre] = useState<ModeloAoVivo | null>(null);
  const base = modelo ?? pre;
  const chaveCampos = novo ? `${provedor}|${pre?.modelo ?? ""}` : modelo.id;
  return (
    <form method="post" onSubmit={enviar} className="grid min-w-0 grid-cols-1 items-end gap-2 @3xs/painel:grid-cols-2 @3xl/painel:grid-cols-4">
      {novo ? (
        <>
          <SeletorProvedor
            nome="provedor"
            valor={provedor}
            onMudar={(p) => {
              setProvedor(p);
              setPre(null);
            }}
          />
          <div className="col-span-full text-sm font-semibold @3xl/painel:col-span-3">
            {botao}
            {!botao && <>Modelo
            <CampoBusca
              key={`${provedor}|${carregando}`}
              nome="modelo"
              rotulo="Modelo do provedor"
              opcoes={aoVivo.map((m) => ({ valor: m.modelo, nome: m.nome, detalhe: `${m.modelo} · ${detalheModelo(m)}` }))}
              desativado={carregando || !!erro}
              placeholder={carregando ? "Carregando a lista do provedor…" : "Digite parte do nome para filtrar"}
              onEscolher={(v) => setPre(aoVivo.find((m) => m.modelo === v) ?? null)}
            />
            </>}
            {erro && (
              <div className="mt-1">
                <Aviso tipo="erro">{erro}</Aviso>
              </div>
            )}
          </div>
        </>
      ) : (
        <input type="hidden" name="id" value={modelo.id} />
      )}
      {base && <>
        <label key={`nome-${chaveCampos}`} className="col-span-full text-sm font-semibold">
          Nome no painel
          <input name="nome" required maxLength={80} defaultValue={base?.nome} className={estiloCampo} />
        </label>
        <label key={`e-${chaveCampos}`} className="text-sm font-semibold">
          Entrada (US$/milhão)
          <input name="preco_entrada_usd" inputMode="decimal" defaultValue={usd(base?.preco_entrada_usd ?? null)} className={estiloCampo} />
        </label>
        <label key={`s-${chaveCampos}`} className="text-sm font-semibold">
          Saída (US$/milhão)
          <input name="preco_saida_usd" inputMode="decimal" defaultValue={usd(base?.preco_saida_usd ?? null)} className={estiloCampo} />
        </label>
        <label key={`cl-${chaveCampos}`} className="text-sm font-semibold">
          Leitura de cache (US$/milhão)
          <input name="preco_cache_leitura_usd" inputMode="decimal" defaultValue={usd(base?.preco_cache_leitura_usd ?? null)} className={estiloCampo} />
        </label>
        <label key={`ce-${chaveCampos}`} className="text-sm font-semibold">
          Escrita de cache (US$/milhão)
          <input name="preco_cache_escrita_usd" inputMode="decimal" defaultValue={usd(base?.preco_cache_escrita_usd ?? null)} className={estiloCampo} />
        </label>
        <p className="col-span-full text-legenda text-texto-suave">Deixe o preço de cache em branco para usar o preço de entrada.</p>
        <div key={`caps-${chaveCampos}`} className="col-span-full flex flex-wrap gap-x-4 gap-y-2 @3xl/painel:col-span-4">
          <label className="flex min-h-toque items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="le_imagem" defaultChecked={base?.le_imagem ?? false} className="size-5 accent-laranja-escuro" />
            Lê imagem
          </label>
          <label className="flex min-h-toque items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="usa_ferramentas" defaultChecked={base?.usa_ferramentas ?? false} className="size-5 accent-laranja-escuro" />
            Usa ferramentas
          </label>
          <label className="flex min-h-toque items-center gap-2 text-sm font-semibold">
            <input type="checkbox" name="ativo" defaultChecked={modelo?.ativo ?? !!pre} className="size-5 accent-laranja-escuro" />
            Ativo (aparece na escolha)
          </label>
          {(modelo?.provedor ?? provedor) === "anthropic" && (
            <label className="flex min-h-toque items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="fallback_servidor" defaultChecked={modelo?.fallback_servidor ?? false} className="size-5 accent-laranja-escuro" />
              Outro modelo responde se este recusar
            </label>
          )}
        </div>
        <label className="col-span-full text-sm font-semibold @3xl/painel:col-span-4">
          Observação
          <input name="observacao" maxLength={300} defaultValue={modelo?.observacao ?? ""} className={estiloCampo} />
        </label>
        <div className="col-span-full">
          <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full" carregando={pendente} textoCarregando="Salvando...">
            {novo ? "Adicionar modelo" : "Salvar modelo"}
          </Botao>
        </div>
      </>}
      <div className="col-span-full @3xl/painel:col-span-4">
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

/* ---------------------------- Buscas sem resultado ---------------------------- */

export function FormResolverBusca({ id, termo }: { id: number; termo: string }) {
  const [estado, enviar, pendente] = useGestaoForm(resolverBuscaVazia);
  const confirmar = useConfirmar();
  return (
    <form method="post" onSubmit={confirmarAntes(confirmar, {
      titulo: "Marcar como resolvida?",
      texto: <>A busca <span className="[overflow-wrap:anywhere]">“{termo}”</span> sairá da lista e ficará no histórico.</>,
      acao: "Marcar como resolvida",
    }, enviar)} className="flex min-w-0 flex-col items-end gap-1">
      <input type="hidden" name="id" value={id} />
      <Botao type="submit" variante="secundario" tamanho="toque" className="max-w-full" aria-label={`Resolvido · ${termo}`} carregando={pendente} textoCarregando="Salvando...">Resolvido</Botao>
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </form>
  );
}
