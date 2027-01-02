import { auth } from "@clerk/nextjs/server";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { contaEmExclusao } from "@/lib/conta-exclusao";
import { SITE } from "@/lib/formato";

// Conta normal: as consultas usam a sessão da pessoa e respeitam RLS.
// Conta na lixeira ou suspensa: a sessão não lê nada (o banco fecha o acesso), então a leitura usa a
// chave de serviço, e TODA consulta filtra pelo id de quem entrou (userId do Clerk). Teste: tests/registros-acesso-exportacao.test.cjs.
export const dynamic = "force-dynamic";

const COLUNAS_VITRINE =
  "id, tipo, slug, nome, descricao, logo_url, capa_url, cidade, bairro, plano, status, teste_expira_em, plano_expira_em, selo_loja_verificada, criado_em, banner_tipo, banner_url, banner_modelo, banner_cor, endereco, lat, lng, horarios, sobre, formas_pagamento, faz_entrega, entrega_obs";
// Anúncios: a lista é a que o banco concede a quem está logado (migração 20261126010000). "*" falha para quem
// está logado, porque o IP de criação e a revisão da equipe não são legíveis. Teste: tests/exportacao-dados.test.cjs.
const COLUNAS_ANUNCIOS_DONO =
  "id, vitrine_id, microrregiao_id, categoria, subcategoria, titulo, descricao, preco_centavos, aceita_troca, cidade, bairro, fotos, atributos, status, destaque_ate, visualizacoes, cliques_whatsapp, total_favoritos, busca, congelado_motivo, criado_em, atualizado_em, pago_ate, motivo_analise, categoria_id, vendido_pelo_olaki, vendido_em, publicado_em, subido_em, fixado_na_loja, excluido_em, status_antes_exclusao, excluido_com_loja, categoria_sugerida_id, categoria_sugestao_estado, categoria_sugerida_em, slug, saiu_do_ar_em, pronto_em, preco_antes_centavos";
// O IP da loja e os identificadores internos do gateway não saem pela API.
const COLUNAS_PROPOSTA =
  "id, pedido_id, vitrine_id, anuncio_id, mensagem, preco_centavos, foto_url, escolhida, escolhida_em, status, moderado_motivo, criado_em, atualizado_em";
const COLUNAS_MENSAGEM_CONVERSA = "id, conversa_id, criado_em, lado, tipo, texto, autor_id, anuncio_id, pedido_id, proposta_id";
const CABECALHOS = { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" };

// Continua também quando o servidor limita a página a menos linhas que o solicitado.
// Cada consulta deve ordenar por uma chave única para não repetir ou pular empates.
async function lerPaginas<T>(consulta: (inicio: number, fim: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const linhas: T[] = [];
  for (;;) {
    const { data, error } = await consulta(linhas.length, linhas.length + 499);
    if (error || !data) throw new Error("Falha na exportação");
    if (!data.length) return linhas;
    linhas.push(...data);
  }
}

/** Conta bloqueada ou revogada: a sessão não lê as tabelas. Mesmo caminho da lixeira. */
async function contaSuspensa(id: string) {
  const db = supabaseAdmin();
  const [bloqueada, revogada] = await Promise.all([
    db.from("contas_bloqueadas").select("usuario_id").eq("usuario_id", id).maybeSingle(),
    db.from("contas_revogadas").select("usuario_id").eq("usuario_id", id).maybeSingle(),
  ]);
  if (bloqueada.error || revogada.error) throw new Error("Falha na exportação");
  return Boolean(bloqueada.data || revogada.data);
}

/** Pedidos do selo da conta na lixeira ou suspensa, no mesmo formato de meus_pedidos_verificacao_loja (sem os bytes). */
async function pedidosDoSeloDaConta(leitor: ReturnType<typeof supabaseAdmin>, userId: string) {
  // A função do banco filtra pelo userId e não devolve bytes: só quantos documentos existem.
  const { data, error } = await leitor.rpc("conta_pedidos_selo", { p_perfil: userId });
  if (error || !Array.isArray(data)) throw new Error("Falha na exportação");
  return (data as {
    id: string; titular: string | null; status: string; motivo: string | null; criado_em: string; decidido_em: string | null;
    cnpj: string | null; nome_completo: string | null; nascimento: string | null; documentos_guardados: number;
  }[]).map((pedido) => ({
    id: pedido.id,
    caminho: pedido.titular === "pf" ? "pessoa_fisica" : "cnpj",
    status: pedido.status,
    motivo: pedido.motivo,
    criado_em: pedido.criado_em,
    decidido_em: pedido.decidido_em,
    cnpj: pedido.cnpj,
    nome_completo: pedido.nome_completo,
    nascimento: pedido.nascimento,
    documentos_guardados: pedido.documentos_guardados,
  }));
}

/** Primeiro nome de quem está do outro lado (nunca sobrenome). */
const primeiroNome = (nome: string | null | undefined) => (nome ?? "").trim().split(/\s+/)[0] || "Cliente";

/** Número de telefone escrito dentro de uma mensagem do outro lado sai mascarado. */
function mascararTelefones(texto: string | null) {
  if (!texto) return texto;
  return texto.replace(/\+?\d[\d\s().-]{6,}\d/g, (trecho) => (trecho.replace(/\D/g, "").length >= 8 ? "[número removido]" : trecho));
}

export async function GET() {
  const { userId } = await auth();
  if (!userId) return new Response("Entre na sua conta para continuar.", { status: 401, headers: CABECALHOS });

  try {
    const semAcesso = (await contaEmExclusao(userId)) || (await contaSuspensa(userId));
    const db = semAcesso ? supabaseAdmin() : await createClient();
    // Leituras de conversa e de verificação sempre por chave de serviço, cada uma filtrada pelo userId.
    const leitor = supabaseAdmin();
    const proprios = (tabela: string, colunas: string, dono = "usuario_id", ordem = "id") =>
      lerPaginas((inicio, fim) => db.from(tabela).select(colunas).eq(dono, userId).order(ordem).range(inicio, fim).returns<Record<string, unknown>[]>());
    const [perfil, vitrine, contatos, favoritos, pedidos, conversas, mensagens, aceites, notificacoes, preferencias, avaliacoes, verificacoes, atendimentos, mensagensAtendimento, indicacoes, seloLoja, premiado] = await Promise.all([
      // Conta normal: as funções do banco (usuario_id). Conta na lixeira ou suspensa: leitura filtrada pelo id.
      semAcesso ? leitor.from("perfis").select("*").eq("id", userId).maybeSingle() : db.rpc("meu_perfil"),
      db.from("vitrines_lojas").select(COLUNAS_VITRINE).eq("dono_id", userId).maybeSingle<{ id: string }>(),
      semAcesso
        ? leitor.from("vitrines_lojas").select("whatsapp, instagram, site_url, telefone_publico").eq("dono_id", userId).maybeSingle<{ whatsapp: string | null; instagram: string | null }>()
        : db.rpc("meus_contatos_vitrine").maybeSingle<{ whatsapp: string | null; instagram: string | null }>(),
      proprios("favoritos", "anuncio_id, criado_em", "usuario_id", "anuncio_id"),
      proprios("radar_pedidos", "*", "comprador_id"),
      proprios("robo_conversas", "id, titulo, criado_em, atualizado_em"),
      // Não embute as mensagens na conversa: a relação aninhada também tem limite de linhas.
      proprios("robo_mensagens", "id, conversa_id, papel, conteudo, tipo, criado_em"),
      proprios("aceites", "id, tipo, versao, aceito_em"),
      proprios("notificacoes", "id, tipo, titulo, texto, link, canal, dados, lida_em, enviada_em, criado_em"),
      lerPaginas((inicio, fim) => db.from("preferencias_avisos").select("tipo, canal, ligado, atualizado_em, consentido_em")
        .eq("usuario_id", userId).order("tipo").order("canal").range(inicio, fim)),
      proprios("robo_avaliacoes", "id, mensagem_id, nota, comentario, criado_em, atualizado_em"),
      proprios("perfis_verificacoes", "id, tipo, status, analisado_em, motivo_recusa, criado_em", "perfil_id"),
      proprios("atendimentos_anuncio", "id, anuncio_id, criado_em, atualizado_em", "anunciante_id"),
      lerPaginas((inicio, fim) => db.from("atendimento_mensagens")
        .select("id, conversa_id, autor, texto, criado_em, atendimentos_anuncio!inner(anunciante_id)")
        .eq("atendimentos_anuncio.anunciante_id", userId).order("id").range(inicio, fim)),
      // "Eu sei onde tem": os anúncios que a pessoa indicou (só as dela; RLS)
      proprios("radar_indicacoes", "id, pedido_id, anuncio_id, criado_em", "autor_id"),
      // Pedidos do selo da loja: só os da própria pessoa.
      semAcesso
        ? pedidosDoSeloDaConta(leitor, userId).then((data) => ({ data, error: null }))
        : db.rpc("meus_pedidos_verificacao_loja"),
      // Mercado Premiado: a função do banco filtra pelo userId e não diz quem é o amigo nem o endereço do aparelho.
      leitor.rpc("conta_premiado", { p_perfil: userId }),
    ]);
    const linhaPerfil = Array.isArray(perfil.data) ? perfil.data[0] : perfil.data;
    if (perfil.error || vitrine.error || contatos.error || seloLoja.error || !Array.isArray(seloLoja.data) || linhaPerfil?.id !== userId) throw new Error("Falha na exportação");
    if (premiado.error || !premiado.data || typeof premiado.data !== "object" || Array.isArray(premiado.data)) throw new Error("Falha na exportação");

    const daVitrine = (tabela: string, colunas: string) => vitrine.data
      ? lerPaginas((inicio, fim) => db.from(tabela).select(colunas).eq("vitrine_id", vitrine.data!.id).order("id").range(inicio, fim))
      : Promise.resolve([]);
    const [anuncios, propostasEnviadas, pagamentos, propostasRecebidas] = await Promise.all([
      daVitrine("anuncios", COLUNAS_ANUNCIOS_DONO),
      daVitrine("radar_propostas", COLUNAS_PROPOSTA),
      daVitrine("pagamentos", "id, tipo, plano_codigo, anuncio_id, valor_centavos, forma, status, vencimento, pago_em, criado_em"),
      // O pedido de origem é a ligação correta, inclusive para propostas que não foram escolhidas.
      lerPaginas((inicio, fim) => db.from("radar_propostas")
        .select(`${COLUNAS_PROPOSTA}, radar_pedidos!radar_propostas_pedido_id_fkey!inner(comprador_id)`)
        .eq("radar_pedidos.comprador_id", userId).eq("status", "ativa").order("id").range(inicio, fim)),
    ]);

    // Conversas com lojas: as que a pessoa começou (cliente) e as das lojas que ela tem (dono).
    const minhasLojas = await lerPaginas((inicio, fim) => leitor.from("vitrines_lojas").select("id, nome").eq("dono_id", userId).order("id").range(inicio, fim));
    const idsLojas = minhasLojas.map((loja) => loja.id);
    const [comoCliente, comoDono] = await Promise.all([
      lerPaginas((inicio, fim) => leitor.from("conversas").select("id, vitrine_id, origem, criado_em, ultima_msg_em, whatsapp_liberado_em, cliente_id")
        .eq("cliente_id", userId).order("id").range(inicio, fim)),
      idsLojas.length
        ? lerPaginas((inicio, fim) => leitor.from("conversas").select("id, vitrine_id, origem, criado_em, ultima_msg_em, whatsapp_liberado_em, cliente_id")
          .in("vitrine_id", idsLojas).order("id").range(inicio, fim))
        : Promise.resolve([]),
    ]);
    const todasConversas = [...comoCliente, ...comoDono.filter((c) => !comoCliente.some((x) => x.id === c.id))];
    const idsConversas = todasConversas.map((c) => c.id);
    const mensagensDasConversas = idsConversas.length
      ? await lerPaginas((inicio, fim) => leitor.from("conversa_mensagens").select(COLUNAS_MENSAGEM_CONVERSA)
        .in("conversa_id", idsConversas).order("id").range(inicio, fim))
      : [];
    const nomesClientes = new Map<string, string>();
    const clientesIds = [...new Set(todasConversas.map((c) => c.cliente_id).filter((id): id is string => !!id && id !== userId))];
    if (clientesIds.length) {
      const clientes = await lerPaginas((inicio, fim) => leitor.from("perfis").select("id, nome").in("id", clientesIds).order("id").range(inicio, fim));
      for (const cliente of clientes) nomesClientes.set(cliente.id, primeiroNome(cliente.nome));
    }
    const lojasDeFora = new Map<string, string>();
    const idsLojasDeFora = [...new Set(comoCliente.map((c) => c.vitrine_id).filter((id): id is string => !!id))];
    if (idsLojasDeFora.length) {
      const lojas = await lerPaginas((inicio, fim) => leitor.from("vitrines_lojas").select("id, nome").in("id", idsLojasDeFora).order("id").range(inicio, fim));
      for (const loja of lojas) lojasDeFora.set(loja.id, loja.nome);
    }

    const conversasComLojas = todasConversas.map((conversa) => {
      const souCliente = conversa.cliente_id === userId;
      // Do lado de fora: se sou cliente, a loja (nome público); se sou dono, o cliente só com o primeiro nome.
      const outro = souCliente
        ? { tipo: "loja", nome: lojasDeFora.get(conversa.vitrine_id ?? "") ?? "Loja excluída" }
        : { tipo: "cliente", nome: nomesClientes.get(conversa.cliente_id ?? "") ?? "Usuário excluído" };
      return {
        id: conversa.id,
        eu_sou: souCliente ? "cliente" : "loja",
        com: outro,
        origem: conversa.origem,
        criado_em: conversa.criado_em,
        ultima_msg_em: conversa.ultima_msg_em,
        whatsapp_liberado_em: conversa.whatsapp_liberado_em,
        mensagens: mensagensDasConversas
          .filter((mensagem) => mensagem.conversa_id === conversa.id)
          .map((mensagem) => {
            const minha = mensagem.autor_id === userId;
            return {
              id: mensagem.id,
              criado_em: mensagem.criado_em,
              papel: minha ? "voce" : "outro",
              tipo: mensagem.tipo,
              lado: mensagem.lado,
              texto: minha ? mensagem.texto : mascararTelefones(mensagem.texto),
              anuncio_id: mensagem.anuncio_id,
              pedido_id: mensagem.pedido_id,
              proposta_id: mensagem.proposta_id,
            };
          }),
      };
    });

    // Documentos de vendedor PF: só metadados (tipo, status e datas). Os bytes do arquivo nunca saem.
    const documentosPf = await lerPaginas((inicio, fim) => leitor.from("verificacoes_vendedor_pf")
      .select("id, status, motivo, criado_em, analisado_em, tipo_documento, tipo_comprovante")
      .eq("perfil_id", userId).order("criado_em").order("id").range(inicio, fim));

    const dados = {
      gerado_em: new Date().toISOString(),
      site: `Mercado da Região (${SITE})`,
      aviso: "Este arquivo reúne os dados disponíveis na sua conta. Guarde com cuidado: ele contém informações pessoais. Registros internos de segurança e cobrança não estão incluídos.",
      perfil: linhaPerfil,
      vitrine: vitrine.data ? { ...vitrine.data, ...contatos.data } : null,
      anuncios,
      propostas_radar_enviadas: propostasEnviadas,
      propostas_radar_recebidas: propostasRecebidas.map((proposta) => {
        const dadosProposta: Record<string, unknown> = { ...proposta };
        delete dadosProposta.radar_pedidos;
        return dadosProposta;
      }),
      pagamentos,
      favoritos,
      pedidos_radar: pedidos,
      indicacoes_radar: indicacoes,
      conversas_com_o_aki: conversas.map((conversa) => ({
        ...conversa,
        robo_mensagens: mensagens.filter((mensagem) => mensagem.conversa_id === conversa.id),
      })),
      conversas_com_lojas: conversasComLojas,
      conversas_de_atendimento: atendimentos.map((conversa) => ({
        ...conversa,
        mensagens: mensagensAtendimento.filter((mensagem) => mensagem.conversa_id === conversa.id)
          .map(({ id, autor, texto, criado_em }) => ({ id, autor, texto, criado_em })),
      })),
      avaliacoes_do_aki: avaliacoes,
      notificacoes,
      preferencias_de_avisos: preferencias,
      verificacoes,
      verificacoes_da_loja: seloLoja.data,
      documentos_vendedor_pf: documentosPf,
      mercado_premiado: premiado.data,
      aceites_dos_termos: aceites,
    };

    const dia = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(dados, null, 2), {
      headers: {
        ...CABECALHOS,
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="mercado-da-regiao-meus-dados-${dia}.json"`,
      },
    });
  } catch {
    // Nunca entregar um arquivo parcial com aparência de exportação bem-sucedida.
    return new Response("Não deu para juntar seus dados agora. Tente de novo.", { status: 500, headers: CABECALHOS });
  }
}
