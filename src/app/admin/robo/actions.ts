"use server";
// Tela 11 · Robô Merc. Tudo grava com a sessão do admin (RLS confere e_admin()) e cai no
// histórico (gatilhos de configuracoes, robo_modelos e robo_buscas_vazias em logs_atividade).

import { revalidatePath } from "next/cache";
import { exigirAdmin } from "@/lib/admin/auth";
import { centavosDe } from "@/lib/admin/formato";
import type { EstadoForm } from "@/lib/admin/estado";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { adaptador, ErroProvedor, lerArgumentos, type ParteIA, type UsoIA } from "@/lib/aki/provedores";
import { ERROS_PROVEDOR } from "@/lib/aki/textos";
import { ehId } from "@/lib/aki/validar";
import { PROVEDORES, type ProvedorIA, type ResultadoTeste } from "@/lib/aki/tipos";
import { listarModelosAoVivo, serveParaOAki, type ModeloAoVivo } from "@/lib/aki/catalogo-ao-vivo";

const CAMINHO = "/admin/robo";
const NOME_CHAVE: Record<ProvedorIA, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
};

type Supa = Awaited<ReturnType<typeof exigirAdmin>>["supabase"];

async function gravarConfig(supabase: Supa, userId: string, chave: string, valor: unknown) {
  const { data, error } = await supabase
    .from("configuracoes")
    .update({ valor, atualizado_em: new Date().toISOString(), atualizado_por: userId })
    .eq("chave", chave)
    .is("microrregiao_id", null)
    .select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error(`A configuração ${chave} não existe no banco.`);
}

function inteiro(form: FormData, campo: string, min: number, max: number, rotulo: string): number {
  const valor = String(form.get(campo) ?? "").trim();
  const n = Number(valor);
  if (!valor || !Number.isInteger(n) || n < min || n > max) throw new Error(`${rotulo}: use um número inteiro de ${min} a ${max}.`);
  return n;
}

function linhas(form: FormData, campo: string, maxItens: number, maxLetras: number): string[] {
  return String(form.get(campo) ?? "")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxItens)
    .map((s) => s.slice(0, maxLetras));
}

const erroDe = (e: unknown): EstadoForm => ({ erro: e instanceof Error ? e.message : "Erro ao salvar." });

/* --------------------------- Ligar / desligar --------------------------- */

export async function ligarGeral(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const valor = form.get("ligar");
    if (valor !== "0" && valor !== "1") return { erro: "Confirme se deseja ligar ou desligar a Lia." };
    const ligar = valor === "1";
    await gravarConfig(supabase, userId, "robo.ativo", ligar);
    revalidatePath(CAMINHO);
    return { ok: ligar ? "Lia ligada para todas as regiões (menos as exceções)." : "Lia desligada (menos nas regiões com exceção ligada)." };
  } catch (e) {
    return erroDe(e);
  }
}

/** Exceção por região do robo.ativo: ligar, desligar ou seguir o geral (remove a exceção). */
export async function ligarRegiao(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const regiao = String(form.get("microrregiao_id") ?? "");
    const modo = String(form.get("modo") ?? "");
    if (!ehId(regiao) || !["ligar", "desligar", "geral"].includes(modo)) return { erro: "Escolha a região e o que fazer." };

    const { data: existente, error: falha } = await supabase
      .from("configuracoes")
      .select("id")
      .eq("chave", "robo.ativo")
      .eq("microrregiao_id", regiao)
      .maybeSingle();
    if (falha) return { erro: "Não foi possível conferir a regra da região. Tente de novo." };
    if (modo === "geral") {
      if (existente) {
        const { data, error } = await supabase.from("configuracoes").delete().eq("id", existente.id).select("id");
        if (error || !data?.length) return { erro: "Não foi possível remover a exceção. Confira a região e tente de novo." };
      }
    } else if (existente) {
      const { data, error } = await supabase
        .from("configuracoes")
        .update({ valor: modo === "ligar", atualizado_em: new Date().toISOString(), atualizado_por: userId })
        .eq("id", existente.id).select("id");
      if (error || !data?.length) return { erro: "Não foi possível mudar a regra da região. Confira e tente de novo." };
    } else {
      const { data: base, error: erroBase } = await supabase.from("configuracoes").select("grupo, descricao, publico").eq("chave", "robo.ativo").is("microrregiao_id", null).single();
      if (erroBase || !base) return { erro: "Não foi possível conferir a regra geral. Tente de novo." };
      const { error } = await supabase.from("configuracoes").insert({
        chave: "robo.ativo",
        microrregiao_id: regiao,
        valor: modo === "ligar",
        grupo: base.grupo,
        descricao: base.descricao,
        publico: base.publico,
        atualizado_por: userId,
      });
      if (error) return { erro: error.message };
    }
    revalidatePath(CAMINHO);
    return { ok: "Região atualizada." };
  } catch (e) {
    return erroDe(e);
  }
}

/* ---------------------------- Provedor e modelo ---------------------------- */

export type ResultadoModelos = { ok: true; modelos: ModeloAoVivo[] } | { ok: false; erro: string };

/** Lista ao vivo do provedor, para o campo de escolha do painel (só admin). */
export async function buscarModelos(provedor: string): Promise<ResultadoModelos> {
  try {
    await exigirAdmin();
    if (!(PROVEDORES as readonly string[]).includes(provedor)) return { ok: false, erro: "Escolha o provedor." };
    return { ok: true, modelos: await listarModelosAoVivo(provedor as ProvedorIA) };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : "Não consegui listar os modelos agora. Tente de novo em instantes." };
  }
}

/** Procura o modelo na lista ao vivo do provedor (null se não existir lá). */
async function modeloAoVivo(provedor: ProvedorIA, modelo: string): Promise<ModeloAoVivo | null> {
  const lista = await listarModelosAoVivo(provedor);
  return lista.find((m) => m.modelo === modelo) ?? null;
}

/**
 * Garante que o modelo escolhido está ativo no catálogo (o custo de cada resposta usa o preço de lá).
 * Se não estiver, copia nome, preços e capacidades da lista ao vivo do provedor.
 */
async function garantirNoCatalogo(supabase: Supa, userId: string, provedor: ProvedorIA, modelo: string): Promise<string | null> {
  const { data: m } = await supabase
    .from("robo_modelos")
    .select("id, ativo, le_imagem, usa_ferramentas")
    .eq("provedor", provedor)
    .eq("modelo", modelo)
    .maybeSingle();
  if (m?.ativo && m.le_imagem && m.usa_ferramentas) return null;

  const vivo = await modeloAoVivo(provedor, modelo);
  if (!vivo) return "Esse modelo não aparece mais na lista do provedor.";
  if (!serveParaOAki(vivo)) {
    return vivo.preco_entrada_usd === null || vivo.preco_saida_usd === null
      ? "Não achei o preço desse modelo. Cadastre o preço no catálogo de modelos, lá embaixo, e escolha de novo."
      : "Esse modelo não lê imagem ou não usa ferramentas, e a Lia precisa das duas coisas. Escolha outro.";
  }
  const dados = {
    nome: vivo.nome,
    le_imagem: true,
    usa_ferramentas: true,
    preco_entrada_usd: vivo.preco_entrada_usd,
    preco_saida_usd: vivo.preco_saida_usd,
    preco_cache_leitura_usd: vivo.preco_cache_leitura_usd,
    preco_cache_escrita_usd: vivo.preco_cache_escrita_usd,
    ativo: true,
    observacao: "Preço copiado da lista do provedor ao escolher o modelo.",
    atualizado_por: userId,
  };
  const { error } = m
    ? await supabase.from("robo_modelos").update(dados).eq("id", m.id)
    : await supabase.from("robo_modelos").insert({ ...dados, provedor, modelo });
  return error ? error.message : null;
}

export async function escolherModelo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const tipo = form.get("tipo") === "foto" ? "foto" : "conversa";
    const [provedor, ...resto] = String(form.get("modelo") ?? "").split("|");
    const modelo = resto.join("|");
    if (!(PROVEDORES as readonly string[]).includes(provedor) || !modelo) return { erro: "Escolha um modelo da lista." };
    const recusa = await garantirNoCatalogo(supabase, userId, provedor as ProvedorIA, modelo);
    if (recusa) return { erro: recusa };
    await gravarConfig(supabase, userId, `robo.provedor_${tipo}`, provedor);
    await gravarConfig(supabase, userId, `robo.modelo_${tipo}`, modelo);
    revalidatePath(CAMINHO);
    const semChave = !adaptador(provedor)?.temChave();
    return { ok: semChave ? `Salvo. Falta configurar a chave ${NOME_CHAVE[provedor as ProvedorIA]} no servidor para usar o modelo.` : "Salvo." };
  } catch (e) {
    return erroDe(e);
  }
}

// Foto de teste (32×32, laranja) embutida: prova que o modelo lê imagem sem depender de arquivo de fora.
const FOTO_TESTE =
  "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAIAAAD8GO2jAAAAKklEQVR42mP41KNBU8QwasGoBaMWjFowasGoBaMWjFowasGoBaMWDBULAAwRmFsnOcFSAAAAAElFTkSuQmCC";

/**
 * "Testar": testa o modelo ESCOLHIDO na lista (mesmo antes de salvar) com uma função do site
 * disponível; no teste da foto vai junto uma foto pequena e o modelo precisa usar a função para
 * dizer a cor. Mostra resposta, tempo e custo (gravado no livro-caixa como "teste").
 */
export async function testarModelo(tipo: "conversa" | "foto", escolhido: string): Promise<ResultadoTeste> {
  let gravarCusto: ((uso: UsoIA, latenciaMs: number, erro: string | null) => Promise<number | null>) | null = null;
  const inicio = Date.now();
  try {
    const { supabase, userId } = await exigirAdmin();
    const t = tipo === "foto" ? "foto" : "conversa";
    const [provedor, ...resto] = String(escolhido ?? "").split("|");
    const modelo = resto.join("|");
    const prov = adaptador(provedor);
    if (!prov || !modelo) return { ok: false, erro: "Escolha um modelo da lista primeiro." };
    // o mesmo filtro da escolha: ativo no catálogo, ou ainda fora dele mas servindo para o Merc na lista ao vivo
    const { data: noCatalogo } = await supabase
      .from("robo_modelos")
      .select("fallback_servidor")
      .eq("provedor", prov.nome)
      .eq("modelo", modelo)
      .eq("ativo", true)
      .eq("le_imagem", true)
      .eq("usa_ferramentas", true)
      .maybeSingle();
    let linha = noCatalogo;
    if (!linha) {
      const vivo = await modeloAoVivo(prov.nome, modelo).catch(() => null);
      if (!vivo || !vivo.le_imagem || !vivo.usa_ferramentas) {
        return { ok: false, erro: "Esse modelo não lê imagem ou não usa ferramentas, e a Lia precisa das duas coisas." };
      }
      linha = { fallback_servidor: false };
    }
    if (!prov.temChave()) return { ok: false, erro: `Falta a chave ${NOME_CHAVE[prov.nome]} no servidor. ${ERROS_PROVEDOR.sem_chave}` };

    gravarCusto = async (uso, latenciaMs, erro) => {
      // tipo "teste": não conta no limite de ninguém; sem a chave do servidor o teste funciona, só não grava
      try {
        const { data } = await supabaseAdmin().rpc("robo_registrar_resposta", {
          p_usuario: userId,
          p_conversa: null,
          p_tipo: "teste",
          p_provedor: prov.nome,
          p_modelo: modelo,
          p_tokens_entrada: uso.entrada,
          p_tokens_saida: uso.saida,
          p_tokens_cache_leitura: uso.cacheLeitura,
          p_tokens_cache_escrita: uso.cacheEscrita,
          p_latencia_ms: latenciaMs,
          p_erro: erro,
        });
        const l = Array.isArray(data) ? data[0] : data;
        return l?.custo_centavos == null ? null : Number(l.custo_centavos);
      } catch {
        return null;
      }
    };

    const ferramenta =
      t === "foto"
        ? { nome: "dizer_cor", descricao: "Diz a cor principal da foto.", parametros: { type: "object", properties: { cor: { type: "string" } }, required: ["cor"], additionalProperties: false } }
        : { nome: "dizer_oi", descricao: "Cumprimenta a pessoa.", parametros: { type: "object", properties: { frase: { type: "string" } }, required: ["frase"], additionalProperties: false } };
    const partes: ParteIA[] =
      t === "foto"
        ? [
            { tipo: "imagem", base64: FOTO_TESTE, mime: "image/png" },
            { tipo: "texto", texto: "Use a função dizer_cor para dizer a cor principal desta foto." },
          ]
        : [{ tipo: "texto", texto: "Use a função dizer_oi para dizer oi e seu nome em uma frase." }];

    const resp = await prov.conversar(
      {
        modelo,
        sistemaFixo: "Você é a Lia, ajudante do site Mercado da Região. Responda em português do Brasil.",
        mensagens: [{ papel: "usuario", partes }],
        ferramentas: [ferramenta],
        maxTokens: 300,
        esforco: "low",
        fallbackServidor: linha.fallback_servidor === true,
        sinal: AbortSignal.timeout(30_000),
      },
      () => undefined,
    );
    const latenciaMs = Date.now() - inicio;
    const custoCentavos = await gravarCusto(resp.uso, latenciaMs, null);
    revalidatePath(CAMINHO);

    const chamada = resp.chamadas.find((c) => c.nome === ferramenta.nome);
    const args = chamada ? lerArgumentos(chamada.argumentosBrutos) : null;
    const valor = args ? String(args.cor ?? args.frase ?? "").slice(0, 200) : "";
    if (!chamada) {
      return {
        ok: false,
        erro: `O modelo respondeu mas não usou a função do site${t === "foto" ? " para ler a foto" : ""}. A Lia precisa disso: escolha outro modelo. Resposta: ${resp.texto.trim().slice(0, 200) || "(vazia)"}`,
      };
    }
    const resposta = t === "foto" ? `Leu a foto e usou a função: cor = ${valor || "(vazio)"}` : `Usou a função: ${valor || "(vazio)"}`;
    return { ok: true, resposta, latenciaMs, custoCentavos, modelo: resp.modeloUsado };
  } catch (e) {
    if (e instanceof ErroProvedor) {
      // chamada que falhou no meio também custa: grava o que o provedor pode ter cobrado
      if (e.uso && gravarCusto) await gravarCusto(e.uso, Date.now() - inicio, `${e.tipo}: ${e.message}`.slice(0, 300));
      const detalhe = e.status ? ` (código ${e.status})` : "";
      return { ok: false, erro: `${ERROS_PROVEDOR[e.tipo]}${detalhe} Detalhe: ${e.message.slice(0, 200)}` };
    }
    return { ok: false, erro: e instanceof Error ? e.message : "O teste falhou." };
  }
}

/* --------------------------- Limites e orçamento --------------------------- */

export async function salvarLimites(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const limite = inteiro(form, "limite_diario", 0, 1000, "Mensagens por pessoa por dia");
    const orcamento = centavosDe(form.get("orcamento_reais"));
    if (orcamento === null || orcamento > 100_000_000) throw new Error("Orçamento do mês: digite um valor em reais.");
    const alerta = inteiro(form, "alerta_percentual", 1, 100, "Alerta");
    const cotacao = Number(String(form.get("cotacao_dolar") ?? "").replace(",", "."));
    if (!Number.isFinite(cotacao) || cotacao <= 0 || cotacao > 100) throw new Error("Cotação do dólar inválida. Ex.: 5,50");
    const reserva = inteiro(form, "reserva_tokens_entrada", 0, 1_000_000, "Tokens de entrada reservados por volta");
    await gravarConfig(supabase, userId, "robo.limite_diario_pessoa", limite);
    await gravarConfig(supabase, userId, "robo.orcamento_mensal_centavos", orcamento);
    await gravarConfig(supabase, userId, "robo.alerta_percentual", alerta);
    await gravarConfig(supabase, userId, "robo.cotacao_dolar", Math.round(cotacao * 10000) / 10000);
    await gravarConfig(supabase, userId, "robo.reserva_tokens_entrada", reserva);
    revalidatePath(CAMINHO);
    return { ok: "Limites salvos." };
  } catch (e) {
    return erroDe(e);
  }
}

/* --------------------------------- Textos --------------------------------- */

export async function salvarTextos(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const boasVindas = String(form.get("boas_vindas") ?? "").trim().slice(0, 600);
    const avisoIa = String(form.get("aviso_ia") ?? "").trim().slice(0, 300);
    if (!boasVindas) throw new Error("Escreva a mensagem de boas-vindas.");
    if (!avisoIa) throw new Error("O aviso de que é uma IA é obrigatório.");
    await gravarConfig(supabase, userId, "robo.boas_vindas", boasVindas);
    await gravarConfig(supabase, userId, "robo.aviso_ia", avisoIa);
    await gravarConfig(supabase, userId, "robo.sugestoes", linhas(form, "sugestoes", 6, 80));
    await gravarConfig(supabase, userId, "robo.temas_proibidos", linhas(form, "temas_proibidos", 30, 120));
    revalidatePath(CAMINHO);
    revalidatePath("/", "layout");
    return { ok: "Textos salvos." };
  } catch (e) {
    return erroDe(e);
  }
}

/* --------------------------- Catálogo de modelos --------------------------- */

function precoUsd(form: FormData, campo: string): number | null {
  const t = String(form.get(campo) ?? "").trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0 || n > 10000) throw new Error(`Preço inválido: ${t}`);
  return n;
}

export async function salvarModelo(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase, userId } = await exigirAdmin();
    const id = String(form.get("id") ?? "");
    const dados = {
      nome: String(form.get("nome") ?? "").trim().slice(0, 80),
      le_imagem: form.get("le_imagem") === "on",
      usa_ferramentas: form.get("usa_ferramentas") === "on",
      preco_entrada_usd: precoUsd(form, "preco_entrada_usd"),
      preco_saida_usd: precoUsd(form, "preco_saida_usd"),
      preco_cache_leitura_usd: precoUsd(form, "preco_cache_leitura_usd"),
      preco_cache_escrita_usd: precoUsd(form, "preco_cache_escrita_usd"),
      fallback_servidor: form.get("fallback_servidor") === "on",
      ativo: form.get("ativo") === "on",
      observacao: String(form.get("observacao") ?? "").trim().slice(0, 300) || null,
      atualizado_por: userId,
    };
    if (dados.nome.length < 2) throw new Error("Dê um nome ao modelo.");
    if (dados.ativo && (dados.preco_entrada_usd === null || dados.preco_saida_usd === null)) {
      throw new Error("Para ativar, preencha o preço de entrada e de saída (confira na página de preços do provedor).");
    }

    if (id) {
      if (!ehId(id)) return { erro: "Modelo inválido." };
      if (!dados.ativo || !dados.le_imagem || !dados.usa_ferramentas) {
        // não deixa tirar de uso o modelo que o Merc está usando agora (ele ficaria sem modelo)
        const { data: m } = await supabase.from("robo_modelos").select("provedor, modelo").eq("id", id).single();
        const { data: emUso } = await supabase
          .from("configuracoes")
          .select("chave, valor")
          .in("chave", ["robo.modelo_conversa", "robo.modelo_foto"]);
        const { data: provs } = await supabase.from("configuracoes").select("chave, valor").in("chave", ["robo.provedor_conversa", "robo.provedor_foto"]);
        const usado = ["conversa", "foto"].some(
          (t) =>
            (emUso ?? []).some((c) => c.chave === `robo.modelo_${t}` && c.valor === m?.modelo) &&
            (provs ?? []).some((c) => c.chave === `robo.provedor_${t}` && c.valor === m?.provedor),
        );
        if (usado) throw new Error("Esse modelo está em uso pela Lia. Escolha outro modelo para a conversa e a foto antes de desligar este.");
      }
      const { error } = await supabase.from("robo_modelos").update(dados).eq("id", id);
      if (error) throw new Error(error.message);
    } else {
      const provedor = String(form.get("provedor") ?? "");
      const modelo = String(form.get("modelo") ?? "").trim();
      if (!(PROVEDORES as readonly string[]).includes(provedor)) throw new Error("Escolha o provedor.");
      if (!/^[A-Za-z0-9._:/-]{2,120}$/.test(modelo)) throw new Error("Id do modelo inválido (use o id exato da página do provedor).");
      const { error } = await supabase.from("robo_modelos").insert({ ...dados, provedor, modelo });
      if (error) throw new Error(error.code === "23505" ? "Esse modelo já está no catálogo." : error.message);
    }
    revalidatePath(CAMINHO);
    return { ok: "Modelo salvo." };
  } catch (e) {
    return erroDe(e);
  }
}

/* ---------------------------- Buscas sem resultado ---------------------------- */

/** Marca uma busca sem resultado como resolvida (apaga da lista; fica no histórico). */
export async function resolverBuscaVazia(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  try {
    const { supabase } = await exigirAdmin();
    const id = Number(form.get("id"));
    if (!Number.isSafeInteger(id) || id <= 0) return { erro: "Busca inválida." };
    const { data, error } = await supabase.from("robo_buscas_vazias").delete().eq("id", id).select("id");
    if (error) return { erro: error.message };
    if (!data?.length) return { erro: "Essa busca já tinha sido resolvida. Atualize a página." };
    revalidatePath(CAMINHO);
    return { ok: "Resolvida." };
  } catch (e) {
    return erroDe(e);
  }
}
