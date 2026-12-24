"use server";

import { comAssistente, tentativaAssistente } from "@/lib/assistente";
// Server Actions do "Anunciar" (T17–T22). Cada passo salva o rascunho com o cliente do usuário
// (a RLS só deixa mexer no que é dele) e confere os dados antes, para dar a mensagem no campo certo.
// O banco confere tudo de novo (gatilhos de validação, limite do plano e moderação).
import { redirect } from "next/navigation";
import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { anuncioDaLoja, statusDaLoja } from "@/lib/dados/anuncios";
import { contaDaLoja } from "@/lib/dados/conta";
import { categoriaDoAnuncio, categoriaPorId, listarCategorias } from "@/lib/dados/categorias";
import { arvoreParaIA, dentroDoLimite, limparTextoBusca, perguntarCategorias } from "@/lib/sugestao-categoria-ia";
import { listarCidades } from "@/lib/dados/regiao";
import { lerConfigNumero } from "@/lib/dados/config";
import { avulsoParaMim } from "@/lib/dados/cobranca";
import { pagamentoDisponivel } from "@/lib/asaas";
import { traduzirErro } from "@/lib/erros";
import { centavosDoTexto, ehUuid } from "@/lib/formato";
import { filtrarAtributos, lerAtributos } from "@/components/anunciar/atributos";
import {
  DESTINO_SAIR,
  PASSOS,
  STATUS_PUBLICADO,
  proximoPasso,
  urlPasso,
  type EstadoForm,
  type SlugPasso,
} from "@/components/anunciar/passos";
import type { MeuAnuncio, Resultado } from "@/lib/tipos";

const NAO_ACHOU = "Anúncio não encontrado.";
const MAX_FOTOS_BANCO = 12; // check de anuncios.fotos no banco
const MAX_DESCRICAO = 4000; // check de anuncios.descricao no banco
const MAX_BAIRRO = 80;
const MAX_PRECO_CENTAVOS = 100_000_000_000; // R$ 1 bilhão: acima disso é erro de digitação

/** `ir`: etapa tocada no topo ("ir:preco"); salva o passo atual e vai direto para ela.
 *  `parcial`: rascunho pode ficar incompleto (Salvar e sair, ou pular para outra etapa). */
type Comum = { id: string; editar: boolean; sair: boolean; salvar: boolean; salvarRevisao: boolean; ir: SlugPasso | null; parcial: boolean; assistente?: string; navegacaoCliente: boolean };

function lerComum(form: FormData): Comum {
  const acao = String(form.get("acao") ?? "");
  const alvo = acao.startsWith("ir:") ? acao.slice(3) : "";
  const ir = PASSOS.some((p) => p.slug === alvo) ? (alvo as SlugPasso) : null;
  const sair = acao === "sair";
  return {
    id: String(form.get("id") ?? ""),
    editar: form.get("editar") === "1",
    navegacaoCliente: form.get("navegacao") === "cliente",
    sair,
    salvar: acao === "salvar",
    salvarRevisao: acao === "salvar-revisao",
    ir,
    assistente: tentativaAssistente(form.get("assistente")),
    parcial: sair || ir !== null,
  };
}

const publicado = (a: MeuAnuncio) => (STATUS_PUBLICADO as readonly string[]).includes(a.status);

// Formulários já hidratados navegam só depois da resposta, sem depender do
// redirecionamento da transição. Sem JavaScript permanece a resposta 303.
function abrirDestino(irPara: string, noCliente: boolean): EstadoForm {
  if (noCliente) return { irPara };
  redirect(irPara);
}

/** Define o destino após gravar o passo. */
function seguirDepoisDeSalvar(passo: SlugPasso, c: Comum): EstadoForm {
  if (c.sair || c.salvar) {
    return abrirDestino(`${DESTINO_SAIR}?salvo=${encodeURIComponent(c.id)}`, c.salvar || c.navegacaoCliente);
  }
  if (c.salvarRevisao) return { irPara: urlPasso("revisar", c.id, c.editar, false, c.assistente) };
  // Confirme a gravação antes de o navegador carregar a outra etapa.
  if (c.ir) return { irPara: urlPasso(c.ir, c.id, c.editar, false, c.assistente) };
  const prox = proximoPasso(passo);
  const irPara = prox ? urlPasso(prox, c.id, c.editar, false, c.assistente) : DESTINO_SAIR;
  return abrirDestino(irPara, c.navegacaoCliente);
}

async function abrir(id: string): Promise<MeuAnuncio | null> {
  if (!ehUuid(id)) return null;
  const a = await anuncioDaLoja(id);
  return a && a.status !== "congelado" && a.status !== "excluido" ? a : null;
}

/**
 * Grava as colunas no anúncio. Erro do banco já volta traduzido.
 * Com `antes` (anúncio já publicado): se a moderação do banco segurou o texto da edição,
 * leva para a tela "em análise" em vez de seguir como se nada tivesse acontecido.
 */
async function gravar(id: string, colunas: Record<string, unknown>, antes?: MeuAnuncio, versao?: string): Promise<EstadoForm> {
  const db = await createClient();
  let atualizacao = db.from("anuncios").update(colunas).eq("id", id);
  if (versao) atualizacao = atualizacao.eq("atualizado_em", versao);
  const { data, error } = await atualizacao.select("id, status").maybeSingle();
  if (error) return { erro: traduzirErro(error) };
  if (!data) return { erro: { mensagem: versao ? "O anúncio mudou. Recarregue esta página e confira os dados antes de salvar." : NAO_ACHOU } };
  if (antes && publicado(antes) && antes.status !== "em_analise" && data.status === "em_analise") {
    redirect(`/anunciar/pronto?id=${encodeURIComponent(id)}&status=analise`);
  }
  return null;
}

/* ------------------------------ Começar ------------------------------ */

/**
 * Cria um rascunho novo e abre o passo 1 (botão "Começar um anúncio novo").
 * Com `avulso` (botão "Fazer um anúncio avulso" da tela de limite), cria mesmo no limite do plano,
 * desde que o avulso seja oferecido para a pessoa e o pagamento esteja ligado. O banco segue
 * barrando o excesso de rascunhos e só põe no ar com vaga no plano ou avulso pago.
 */
export async function novoRascunho(opcoes?: {
  navegacaoCliente?: boolean;
  iniciarFotos?: string;
  avulso?: boolean;
  chave?: string;
  assistente?: string;
  parecidoDe?: string;
  sugestao?: { vitrineId: string; titulo: string; categoriaId?: string };
}): Promise<EstadoForm> {
  const conta = await contaDaLoja();
  if (!conta) return { erro: { mensagem: "Entre na sua conta para continuar.", codigo: "28000" } };
  if (opcoes?.iniciarFotos && (!conta.vitrine || conta.vitrine.status === "suspensa" || !conta.podePublicar)) {
    return { erro: { mensagem: "Confira se a loja pode criar um anúncio." } };
  }
  if (!conta.vitrine) redirect("/quero-vender");
  if (conta.vitrine.status === "suspensa") redirect("/anunciar");
  // T16: limite do plano aparece ANTES do passo 1, na tela /anunciar (menos no caminho do avulso)
  if (!conta.podePublicar) {
    const avulso = opcoes?.avulso === true && (await pagamentoDisponivel()) ? await avulsoParaMim(conta.vitrine) : null;
    if (!avulso) redirect("/anunciar");
  }
  if (opcoes?.chave && !ehUuid(opcoes.chave)) return { erro: { mensagem: "Não foi possível começar. Abra esta página novamente." } };
  if (opcoes?.iniciarFotos && (opcoes.iniciarFotos !== conta.vitrine.id || !opcoes.chave)) {
    return { erro: { mensagem: "A loja mudou. Confira a loja selecionada antes de escolher as fotos." } };
  }
  const sugestao = opcoes?.sugestao;
  let preenchimento: { titulo?: string; categoria_id?: string } = {};
  if (sugestao) {
    if (sugestao.vitrineId !== conta.vitrine.id) return { erro: { mensagem: "A loja selecionada mudou. Volte ao Meu Marketing da loja para continuar." } };
    const titulo = typeof sugestao.titulo === "string" ? sugestao.titulo.trim().replace(/\s+/g, " ").slice(0, 90) : "";
    const categoria = sugestao.categoriaId && ehUuid(sugestao.categoriaId) ? await categoriaPorId(sugestao.categoriaId) : null;
    if (titulo.length < 2 || (sugestao.categoriaId && !categoria)) {
      return { erro: { mensagem: "A sugestão mudou. Atualize o Meu Marketing e tente novamente." } };
    }
    // Busca pode estar filtrada por uma categoria principal. Só folhas recebem anúncios.
    preenchimento = { titulo, ...(categoria && categoria.filhas.length === 0 ? { categoria_id: sugestao.categoriaId } : {}) };
  }
  if (opcoes?.parecidoDe) {
    const original = ehUuid(opcoes.parecidoDe) && !conta.ajudante && !conta.equipe ? await abrir(opcoes.parecidoDe) : null;
    if (!original || original.vitrine_id !== conta.vitrine.id || !original.titulo?.trim()) return { erro: { mensagem: NAO_ACHOU } };
    // Pré-preenchimento mínimo. Fotos, localização, preço e condições precisam ser revistos para o novo produto.
    const categoria = original.categoria_id ? await categoriaPorId(original.categoria_id) : null;
    preenchimento = { titulo: original.titulo.trim().slice(0, 90), ...(categoria && categoria.filhas.length === 0 ? { categoria_id: original.categoria_id! } : {}) };
  }
  const db = await createClient();
  const { data, error } = await db
    .from("anuncios")
    .insert({ ...(opcoes?.chave ? { id: opcoes.chave } : {}), vitrine_id: conta.vitrine.id, status: "rascunho", ...preenchimento })
    .select("id")
    .single();
  if (error?.code === "23505" && opcoes?.chave) {
    const existente = await anuncioDaLoja(opcoes.chave);
    if (opcoes.iniciarFotos) {
      return existente?.status === "rascunho" && existente.vitrine_id === opcoes.iniciarFotos && !existente.fotos.length
        ? { ok: existente.id } : { erro: { mensagem: "Confira seus rascunhos antes de continuar." } };
    }
    if (existente?.status === "rascunho" && (!sugestao || existente.vitrine_id === sugestao.vitrineId)) {
      return abrirDestino(urlPasso("fotos", existente.id, false, false, tentativaAssistente(opcoes.assistente)), opcoes.navegacaoCliente === true);
    }
  }
  if (error || !data) return { erro: traduzirErro(error) };
  if (opcoes?.iniciarFotos) return { ok: String(data.id) };
  return abrirDestino(urlPasso("fotos", String(data.id), false, false, tentativaAssistente(opcoes?.assistente)), opcoes?.navegacaoCliente === true);
}

/* ------------------------------- Fotos ------------------------------- */

// A retomada pode acontecer no Início, inclusive depois de uma troca de conta ou loja.
export async function abrirFilaFotos(id: string, usuario: string, vitrine: string, iniciar: boolean, rascunho: boolean) {
  if (!usuario || (await auth()).userId !== usuario || !ehUuid(id) || !ehUuid(vitrine)) return null;
  const anuncio = await anuncioDaLoja(id);
  if (!anuncio && iniciar && rascunho) {
    const novo = await novoRascunho({ iniciarFotos: vitrine, chave: id });
    return novo?.ok === id ? [] as string[] : null;
  }
  if (!anuncio || anuncio.vitrine_id !== vitrine || anuncio.status === "excluido" || anuncio.status === "congelado" ||
    (anuncio.status === "rascunho") !== rascunho) return null;
  return anuncio.fotos;
}

export async function confirmarFotoFila(id: string, usuario: string, vitrine: string, rascunho: boolean, url: string, antes: string[]) {
  const atuais = await abrirFilaFotos(id, usuario, vitrine, false, rascunho);
  if (!atuais || !Array.isArray(antes)) return null;
  if (atuais.includes(url)) return atuais;
  const resultado = await salvarFotos(id, [...antes, url], antes);
  if (resultado.ok) return [...antes, url];
  return resultado.fotosAtuais?.includes(url) ? resultado.fotosAtuais : null;
}

/**
 * Salva a lista de fotos (na ordem; a primeira é a capa). Chamado pelo passo Fotos
 * a cada envio, troca de ordem ou remoção.
 */
export async function salvarFotos(id: string, fotos: string[], fotosAntes?: string[]): Promise<Resultado & { fotosAtuais?: string[] }> {
  const { userId } = await auth();
  if (!userId) return { ok: false, erro: { mensagem: "Entre na sua conta para continuar.", codigo: "28000" } };
  const anuncio = await abrir(id);
  if (!anuncio) return { ok: false, erro: { mensagem: NAO_ACHOU } };

  const conta = await contaDaLoja(false, anuncio.vitrine_id);
  if (!conta?.vitrine) return { ok: false, erro: { mensagem: NAO_ACHOU } };
  const regiao = conta.vitrine.microrregiao_id;
  const maximo = Math.min((await lerConfigNumero("anuncio.fotos_maximo", regiao)) ?? MAX_FOTOS_BANCO, MAX_FOTOS_BANCO);
  if (!Array.isArray(fotos) || fotos.length > maximo) {
    return { ok: false, erro: { mensagem: `Use no máximo ${maximo} fotos.`, campo: "fotos" } };
  }
  // Fotos ficam na pasta do dono da loja (o ajudante também envia para lá).
  const prefixo = `/storage/v1/object/public/anuncios/${conta.vitrine.dono_id}/`;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const origemOlaki = base ? new URL(base) : null;
  // Foto que já está salva neste anúncio continua valendo: depois da troca de ID do Clerk ela pode
  // estar na pasta do ID antigo (o banco aceita pelo mesmo motivo, ver 20261124010000_fotos_pasta_antiga).
  // Assim o dono consegue reordenar, tirar e pôr foto nova. Foto que entra agora vai para a pasta atual.
  const jaNoAnuncio = new Set(Array.isArray(anuncio.fotos) ? anuncio.fotos : []);
  const valida = (u: unknown) => {
    if (typeof u === "string" && jaNoAnuncio.has(u)) return true;
    if (typeof u !== "string" || u.length > 500 || !origemOlaki) return false;
    try {
      const url = new URL(u);
      const resto = url.pathname.startsWith(prefixo) ? url.pathname.slice(prefixo.length) : "";
      return (
        url.protocol === origemOlaki.protocol &&
        url.host === origemOlaki.host && // só o Storage do Mercado da Região (o banco confere de novo com fotos.origem)
        !url.search &&
        !url.hash &&
        /^[A-Za-z0-9._/-]+$/.test(resto) &&
        !resto.split("/").some((parte) => parte === "" || parte === "." || parte === "..")
      );
    } catch {
      return false;
    }
  };
  if (!fotos.every(valida) || new Set(fotos).size !== fotos.length) {
    return { ok: false, erro: { mensagem: "Use só fotos enviadas pelo Mercado da Região.", campo: "fotos" } };
  }
  if (publicado(anuncio) && fotos.length < ((await lerConfigNumero("anuncio.fotos_minimo", regiao)) ?? 0)) {
    return { ok: false, erro: { mensagem: "Anúncio publicado precisa de foto. Coloque outra antes de tirar esta.", campo: "fotos" } };
  }

  const db = await createClient();
  const anteriores = fotosAntes ?? anuncio.fotos;
  if (!Array.isArray(anteriores) || anteriores.length > MAX_FOTOS_BANCO || !anteriores.every((f) => typeof f === "string" && f.length <= 500)) {
    return { ok: false, erro: { mensagem: "Lista de fotos inválida." } };
  }
  // Comparação atômica: outra aba ou o Merc não podem perder fotos por uma lista desatualizada.
  const { data, error } = await db.from("anuncios").update({ fotos }).eq("id", id)
    .filter("fotos", "eq", `{${anteriores.map((f) => JSON.stringify(f)).join(",")}}`).select("id").maybeSingle();
  if (error) return { ok: false, erro: traduzirErro(error) };
  if (data) return { ok: true, dados: undefined };
  const atual = await db.from("anuncios").select("fotos").eq("id", id).eq("vitrine_id", conta.vitrine.id).maybeSingle();
  if (atual.error || !atual.data) return { ok: false, erro: { mensagem: "Não foi possível confirmar as fotos. Tente de novo." } };
  const fotosAtuais = (atual.data.fotos ?? []) as string[];
  // Uma resposta perdida pode ter sido gravada. Repetir a mesma lista é seguro.
  if (JSON.stringify(fotosAtuais) === JSON.stringify(fotos)) return { ok: true, dados: undefined };
  return { ok: false, fotosAtuais, erro: { mensagem: "As fotos mudaram em outra janela ou pela Lia. A lista salva foi atualizada nesta tela. Confira e tente novamente." } };
}

/* ----------------------------- Categoria ----------------------------- */

/** Texto da sugestão de categoria (campo escondido): espaços limpos, até 60 letras. */
function limparSugestao(valor: FormDataEntryValue | null): string {
  return String(valor ?? "").replace(/\s+/g, " ").trim().slice(0, 60);
}

/**
 * Manda a sugestão à equipe. Erro volta como mensagem que avisa que a categoria JÁ foi salva,
 * para a pessoa não achar que perdeu a escolha.
 */
async function sugerirCategoria(id: string, texto: string): Promise<EstadoForm> {
  if (!texto) return null;
  const db = await createClient();
  const { error } = await db.rpc("sugerir_categoria", { p_anuncio: id, p_texto: texto });
  if (!error) return null;
  return { erro: { mensagem: `Categoria salva. A sugestão não foi enviada: ${traduzirErro(error).mensagem}` } };
}

/** Texto do campo "O que você está anunciando?": sem espaços sobrando, até 90 letras (limite do banco). */
function limparTituloInicial(valor: FormDataEntryValue | null): string | null {
  const t = String(valor ?? "").replace(/\s+/g, " ").trim().slice(0, 90);
  return t.length >= 2 ? t : null;
}

export async function salvarCategoria(_antes: EstadoForm, form: FormData): Promise<EstadoForm> {
  const c = lerComum(form);
  const anuncio = await abrir(c.id);
  if (!anuncio) return { erro: { mensagem: NAO_ACHOU } };

  const categoriaId = String(form.get("categoria_id") ?? "");
  if (!categoriaId) {
    if (c.parcial && !publicado(anuncio)) {
      if (c.ir) return seguirDepoisDeSalvar("categoria", c);
      redirect(DESTINO_SAIR);
    }
    return { erro: { mensagem: "Escolha a categoria do anúncio.", campo: "categoria" } };
  }
  // "O que você está anunciando?" vira o começo do título, só se o anúncio ainda não tem título.
  const tituloInicial = anuncio.titulo?.trim() ? null : limparTituloInicial(form.get("titulo_inicial"));
  // anúncio que já esteve no ar (no ar, pausado...) e continua na mesma categoria (mesmo escondida no painel): segue sem mudar nada
  const sugestao = limparSugestao(form.get("sugestao_categoria"));
  if (categoriaId === anuncio.categoria_id && anuncio.publicado_em) {
    await registrarEscolhaIA(c.id, form.get("texto_ia"));
    const falha = await sugerirCategoria(c.id, sugestao);
    if (falha) return falha;
    return seguirDepoisDeSalvar("categoria", c);
  }
  const achada = ehUuid(categoriaId) ? await categoriaPorId(categoriaId) : null;
  if (!achada) return { erro: { mensagem: "Essa categoria não está mais disponível. Escolha outra.", campo: "categoria" } };
  // só a folha recebe anúncio: se tem filhas, escolhe uma dentro dela
  if (achada.filhas.length) {
    return { erro: { mensagem: `Escolha uma categoria dentro de "${achada.categoria.nome}".`, campo: "categoria" } };
  }

  if (categoriaId !== anuncio.categoria_id) {
    const origem = anuncio.categoria_id ? await categoriaDoAnuncio(anuncio.categoria_id) : null;
    if (anuncio.categoria_id && !origem) return { erro: { mensagem: "Não foi possível conferir a categoria atual. Tente novamente." } };
    const r = await gravar(c.id, {
      categoria_id: categoriaId,
      atributos: filtrarAtributos(anuncio.atributos, achada.categoria.campos, origem?.categoria.campos ?? []),
      ...(tituloInicial ? { titulo: tituloInicial } : {}),
    }, undefined, anuncio.atualizado_em);
    if (r) {
      if (publicado(anuncio) && r.erro?.campo && r.erro.campo !== "categoria") {
        r.erro.mensagem += " Esse anúncio já está publicado: para trocar de categoria, preencha antes os campos novos ou crie outro anúncio.";
      }
      return r;
    }
    // Trocou de categoria sem sugerir nada: a sugestão antiga (feita na categoria anterior) deixa de valer.
    if (!sugestao) {
      const db = await createClient();
      await db.rpc("cancelar_sugestao_categoria", { p_anuncio: c.id });
    }
  } else if (tituloInicial) {
    const r = await gravar(c.id, { titulo: tituloInicial }, undefined, anuncio.atualizado_em);
    if (r) return r;
  }
  await registrarEscolhaIA(c.id, form.get("texto_ia"));
  const falha = await sugerirCategoria(c.id, sugestao);
  if (falha) return falha;
  return seguirDepoisDeSalvar("categoria", c);
}

/**
 * Para medir os acertos da IA: guarda a categoria que ficou no anúncio (o banco lê do próprio anúncio)
 * ao lado da última sugestão da IA, se ela for do mesmo texto que estava na tela. Senão, o banco não faz nada. Erro aqui nunca
 * atrapalha quem anuncia.
 */
async function registrarEscolhaIA(id: string, textoIA: FormDataEntryValue | null): Promise<void> {
  // Texto cujas sugestões da IA estavam na tela ao salvar. Sem ele, a pessoa não viu sugestão: nada a medir.
  const texto = limparTextoBusca(textoIA);
  if (!texto) return;
  try {
    const db = await createClient();
    await db.rpc("registrar_escolha_categoria_ia", { p_anuncio: id, p_texto: texto });
  } catch {
    // Sem registro desta vez.
  }
}

/**
 * Etapa 2: até 3 categorias finais (ids) que a IA acha mais prováveis para o que a pessoa escreveu
 * em "O que você está anunciando?". Só com login. Sem chave, fora do limite ou com falha: lista vazia,
 * e a tela fica só com a busca local. Com o id do anúncio, a resposta fica guardada para o painel
 * "Acertos da IA" (texto, até 3 categorias e a chance de cada).
 */
export async function categoriasSugeridasIA(texto: string, anuncioId?: string): Promise<string[]> {
  const limpo = limparTextoBusca(texto);
  if (!process.env.TYPESAFE_API_KEY || !limpo) return [];
  const { userId } = await auth();
  if (!userId || !dentroDoLimite(userId)) return [];
  let sugestoes: Awaited<ReturnType<typeof perguntarCategorias>>;
  try {
    sugestoes = await perguntarCategorias(await arvoreParaIA(listarCategorias), texto);
  } catch {
    return [];
  }
  if (!sugestoes) return [];
  // Guarda o que a IA respondeu para este anúncio (o banco confere se a pessoa cuida dele). Erro: segue sem guardar.
  if (anuncioId && ehUuid(anuncioId)) {
    try {
      const db = await createClient();
      await db.rpc("registrar_sugestao_categoria_ia", { p_anuncio: anuncioId, p_texto: limpo, p_sugestoes: sugestoes });
    } catch {
      // Sem registro desta vez.
    }
  }
  return sugestoes.map((s) => s.id);
}

/** O vendedor desiste da sugestão pendente deste anúncio (a equipe não recebe mais o pedido). */
export async function cancelarSugestaoCategoria(_antes: EstadoForm, form: FormData): Promise<EstadoForm> {
  const c = lerComum(form);
  const anuncio = await abrir(c.id);
  if (!anuncio) return { erro: { mensagem: NAO_ACHOU } };
  const db = await createClient();
  const { error } = await db.rpc("cancelar_sugestao_categoria", { p_anuncio: anuncio.id });
  if (error) return { erro: traduzirErro(error) };
  return { ok: "Sugestão cancelada." };
}

/* ----------------------------- Detalhes ------------------------------ */

export async function salvarDetalhes(_antes: EstadoForm, form: FormData): Promise<EstadoForm> {
  const c = lerComum(form);
  const anuncio = await abrir(c.id);
  if (!anuncio) return { erro: { mensagem: NAO_ACHOU } };
  const categoriaDoForm = form.get("categoria_id");
  if (categoriaDoForm != null && categoriaDoForm !== (anuncio.categoria_id ?? "")) {
    return { erro: { mensagem: "A categoria mudou. Recarregue esta página para ver os campos atuais." } };
  }
  const exigir = !c.parcial || publicado(anuncio); // rascunho pode sair incompleto

  const campos: Record<string, string> = {};
  const titulo = String(form.get("titulo") ?? "").replace(/\s+/g, " ").trim();
  if (titulo.length > 90) campos.titulo = "O título pode ter no máximo 90 letras.";
  else if (exigir && titulo.length < 5) campos.titulo = "Escreva um título com pelo menos 5 letras. Ex.: Moto Titan 150 2015.";

  const descricao = String(form.get("descricao") ?? "").replace(/\r\n/g, "\n").trim();
  if (descricao.length > MAX_DESCRICAO) campos.descricao = `A descrição pode ter no máximo ${MAX_DESCRICAO} letras.`;

  // já esteve no ar: usa a categoria dele mesmo se o painel esconder (os campos continuam editáveis)
  const cat = anuncio.categoria_id
    ? await (anuncio.publicado_em ? categoriaDoAnuncio(anuncio.categoria_id) : categoriaPorId(anuncio.categoria_id))
    : null;
  const definicoes = cat?.categoria.campos ?? [];
  const lidos = lerAtributos(definicoes, form, exigir);
  Object.assign(campos, lidos.erros);

  if (Object.keys(campos).length) {
    return { erro: { mensagem: "Confira os campos marcados." }, campos };
  }

  // atributos de fora da categoria (anúncio antigo) são mantidos como estão
  const chaves = new Set(definicoes.map((campo) => campo.chave));
  const extras = Object.fromEntries(Object.entries(anuncio.atributos).filter(([chave]) => !chaves.has(chave)));
  const r = await gravar(
    c.id,
    {
      titulo: titulo || null,
      descricao: descricao || null,
      atributos: { ...extras, ...lidos.atributos },
    },
    anuncio,
    anuncio.atualizado_em,
  );
  if (r) {
    if (r.erro?.campo) r.campos = { [r.erro.campo === "titulo" || r.erro.campo === "descricao" ? r.erro.campo : `attr_${r.erro.campo}`]: r.erro.mensagem };
    return r;
  }
  return seguirDepoisDeSalvar("detalhes", c);
}

/* ------------------------------- Preço ------------------------------- */

export async function salvarPreco(_antes: EstadoForm, form: FormData): Promise<EstadoForm> {
  const c = lerComum(form);
  const anuncio = await abrir(c.id);
  if (!anuncio) return { erro: { mensagem: NAO_ACHOU } };

  const aCombinar = form.get("a_combinar") === "on";
  const exigir = !c.parcial || publicado(anuncio); // anúncio no ar não fica sem preço por engano
  const aceitaTroca = form.get("aceita_troca") === "on";
  const texto = String(form.get("preco") ?? "").trim();
  let centavos: number | null = null;

  if (!aCombinar) {
    centavos = centavosDoTexto(texto);
    if (texto && centavos === null) return { erro: { mensagem: "Use um preço como 1.500,50, com no máximo duas casas decimais." }, campos: { preco: "Ex.: 1.500,50. Use no máximo duas casas decimais." } };
    if (centavos !== null && centavos > MAX_PRECO_CENTAVOS) return { erro: { mensagem: "Esse preço está alto demais. Confira." }, campos: { preco: "Confira o valor." } };
    if (centavos === 0) return { erro: { mensagem: "O preço não pode ser zero. Marque \"A combinar\" se preferir." }, campos: { preco: "O preço não pode ser zero." } };
    if (centavos === null && exigir) {
      return { erro: { mensagem: "Coloque o preço ou marque \"A combinar\"." }, campos: { preco: "Coloque o preço ou marque \"A combinar\"." } };
    }
  }

  const colunas: Record<string, unknown> = { preco_centavos: centavos, aceita_troca: aceitaTroca };
  // "Preço antes" só vem quando o campo apareceu (edição, com a coluna no banco). Vazio ou "a combinar" apaga.
  if (form.get("tem_preco_antes") === "1") {
    const textoAntes = aCombinar ? "" : String(form.get("preco_antes") ?? "").trim();
    const antes = textoAntes ? centavosDoTexto(textoAntes) : null;
    if (textoAntes && antes === null) return { erro: { mensagem: "Use um preço antes como 1.500,50, com no máximo duas casas decimais." }, campos: { preco_antes: "Ex.: 1.500,50. Use no máximo duas casas decimais." } };
    if (antes !== null && antes > MAX_PRECO_CENTAVOS) return { erro: { mensagem: "Esse preço antes está alto demais. Confira." }, campos: { preco_antes: "Confira o valor." } };
    if (antes !== null && (centavos === null || antes <= centavos)) {
      return { erro: { mensagem: "O preço antes precisa ser maior que o preço de agora." }, campos: { preco_antes: "Coloque um valor maior que o preço de agora, ou deixe vazio." } };
    }
    colunas.preco_antes_centavos = antes;
  }

  const r = await gravar(c.id, colunas, anuncio);
  if (r) return r;
  return seguirDepoisDeSalvar("preco", c);
}

/* ------------------------------- Local ------------------------------- */

export async function salvarLocal(_antes: EstadoForm, form: FormData): Promise<EstadoForm> {
  const c = lerComum(form);
  const anuncio = await abrir(c.id);
  if (!anuncio) return { erro: { mensagem: NAO_ACHOU } };
  const conta = await contaDaLoja(false, anuncio.vitrine_id);
  if (!conta?.vitrine) return { erro: { mensagem: "Entre na sua conta para continuar.", codigo: "28000" } };

  const cidade = String(form.get("cidade") ?? "").trim();
  const bairro = String(form.get("bairro") ?? "").replace(/\s+/g, " ").trim();
  const exigir = !c.parcial || publicado(anuncio);

  if (!cidade && exigir) return { erro: { mensagem: "Escolha a cidade." }, campos: { cidade: "Escolha a cidade." } };
  if (cidade) {
    const cidades = await listarCidades(conta.vitrine.microrregiao_id);
    if (!cidades.length) return { erro: { mensagem: "Não foi possível carregar as cidades desta região. Tente de novo." }, campos: { cidade: "As cidades estão indisponíveis." } };
    if (!cidades.some((x) => x.nome === cidade)) {
      return { erro: { mensagem: "Escolha uma cidade da lista." }, campos: { cidade: "Escolha uma cidade da lista." } };
    }
  }
  if (bairro.length > MAX_BAIRRO) return { erro: { mensagem: "Bairro muito comprido." }, campos: { bairro: `Use no máximo ${MAX_BAIRRO} letras.` } };

  const r = await gravar(c.id, { cidade: cidade || null, bairro: bairro || null });
  if (r) return r;
  return seguirDepoisDeSalvar("local", c);
}

/* ------------------------------ Publicar ----------------------------- */

export async function publicarAnuncio(_antes: EstadoForm, form: FormData): Promise<EstadoForm> {
  const c = lerComum(form);
  const anuncio = await abrir(c.id);
  if (!anuncio) return { erro: { mensagem: NAO_ACHOU } };

  if (publicado(anuncio)) {
    // já está no ar: cada passo já salvou as mudanças
    redirect(`${DESTINO_SAIR}?salvo=${encodeURIComponent(anuncio.id)}`);
  }

  const db = await createClient();
  const { data, error } = await db.rpc("publicar_anuncio", { anuncio_id: c.id });
  if (error) return { erro: traduzirErro(error) };
  const status = typeof data === "string" ? data : "";
  if (status === "em_analise") redirect(comAssistente(`/anunciar/pronto?id=${encodeURIComponent(c.id)}&status=analise`, c.assistente));
  if (status === "ativo") redirect(comAssistente(`/anunciar/pronto?id=${encodeURIComponent(c.id)}`, c.assistente));
  // P5c: loja em montagem — o produto fica pronto e vai ao ar quando o dono aceitar a loja.
  if (status === "pronto") redirect(comAssistente(`/anunciar/pronto?id=${encodeURIComponent(c.id)}&status=pronto`, c.assistente));
  return { erro: traduzirErro(null) };
}

/** Continua uma tentativa antiga sem transferir o catálogo da loja para o navegador. */
export async function situacaoRetomada(id: string) {
  const situacao = await statusDaLoja(id);
  if (situacao === "ativo" || situacao === "em_analise") return "pronto";
  if (situacao !== "rascunho") return null;
  return (await anuncioDaLoja(id))?.pronto_em ? "pronto" : "rascunho";
}
