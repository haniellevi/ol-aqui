"use client";

import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { Cartao } from "@/components/admin/ui";
import { useGestaoForm, CampoGestao, MotivoGestao, RetornoGestao } from "@/components/admin/form-gestao";
import { apagarDeVez, lixeiraAnuncioEquipe, lixeiraConta, lixeiraLoja } from "./actions";

type Tipo = "conta" | "loja";

/** Restaurar um item da lixeira: volta como estava, com loja e anúncios. */
export function FormRestaurar({ tipo, id }: { tipo: Tipo; id: string }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useGestaoForm(tipo === "conta" ? lixeiraConta : lixeiraLoja);
  return <form method="post" className="space-y-2" onSubmit={confirmarAntes(confirmar, {
    titulo: `Restaurar esta ${tipo}?`,
    texto: tipo === "conta" ? "A loja e os anúncios também voltam como estavam." : "A vitrine e os anúncios voltam como estavam.",
    acao: "Restaurar",
  }, acao)}>
    <input type="hidden" name="id" value={id} /><input type="hidden" name="operacao" value="restaurar" />
    <MotivoGestao /><Botao type="submit" tamanho="toque" variante="secundario" carregando={pendente} textoCarregando="Restaurando...">Restaurar</Botao>
    <RetornoGestao estado={estado} />
  </form>;
}

/** Apagar de vez agora, sem esperar os 30 dias. Exige o nome exato. Só o super admin vê (o banco confere). */
export function FormApagarDeVez({ tipo, id, nome }: { tipo: Tipo | "anuncio"; id: string; nome: string }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useGestaoForm(apagarDeVez);
  return <details className="rounded-card border border-perigo px-3 py-1 [overflow-wrap:anywhere]">
    <summary className="min-h-toque cursor-pointer content-center py-1 text-sm font-semibold text-perigo">Apagar de vez agora</summary>
    <p className="mt-2 text-sm">Não dá para desfazer. Pagamentos e conteúdo congelado como prova ficam guardados.</p>
    <form method="post" className="my-2 space-y-2" onSubmit={confirmarAntes(confirmar, {
      titulo: "Apagar de vez agora?", texto: `A exclusão de “${nome}” não pode ser desfeita.`, acao: "Apagar de vez", perigo: true,
    }, acao)}>
      <input type="hidden" name="tipo" value={tipo} /><input type="hidden" name="alvo" value={id} />
      <CampoGestao rotulo={`Digite ${nome} para confirmar`} name="confirmacao" required autoComplete="off" />
      <label className="flex min-h-toque cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="confirmar" required className="size-5 shrink-0" />Li o efeito e quero apagar de vez.</label>
      <MotivoGestao /><Botao type="submit" tamanho="toque" variante="perigo" carregando={pendente} textoCarregando="Apagando...">Apagar de vez</Botao>
      <RetornoGestao estado={estado} />
    </form>
  </details>;
}

/** Ficha do usuário: mover a conta para a lixeira ou restaurar. */
export function FormLixeiraConta({ id, naLixeira, apagarApos }: { id: string; naLixeira: boolean; apagarApos: string | null }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useGestaoForm(lixeiraConta);
  return <Cartao className="mt-2 md:mt-6"><h2 className="mb-2 text-sm font-semibold md:text-lg">{naLixeira ? "Conta na lixeira" : "Excluir conta"}</h2>
    <p className="mb-2 text-sm text-texto-suave">{naLixeira
      ? `Esta conta está na lixeira. Os dados serão apagados em ${apagarApos ? new Date(apagarApos).toLocaleDateString("pt-BR") : "30 dias"}, exceto pagamentos e conteúdo congelado como prova. Restaurar devolve a conta, a loja e os anúncios.`
      : "A conta, a loja e os anúncios saem do ar e ficam 30 dias na lixeira. Depois, apagamos os dados, exceto pagamentos e conteúdo congelado como prova. Use para pedidos de exclusão (LGPD). Para punição, use Suspender."}</p>
    <form method="post" className="mt-2 space-y-2" onSubmit={confirmarAntes(confirmar, {
      titulo: naLixeira ? "Restaurar esta conta?" : "Mover esta conta para a lixeira?",
      texto: "A loja e os anúncios acompanham a conta.", acao: naLixeira ? "Restaurar" : "Mover para a lixeira", perigo: !naLixeira,
    }, acao)}><input type="hidden" name="id" value={id} />
      <input type="hidden" name="operacao" value={naLixeira ? "restaurar" : "excluir"} />
      <MotivoGestao /><Botao type="submit" tamanho="toque" variante={naLixeira ? "secundario" : "perigo"} carregando={pendente} textoCarregando={naLixeira ? "Restaurando..." : "Movendo..."}>{naLixeira ? "Restaurar conta" : "Mover conta para a lixeira"}</Botao>
      <RetornoGestao estado={estado} />
    </form>
  </Cartao>;
}

/** Ficha da loja: mover a loja para a lixeira ou restaurar. */
export function FormLixeiraLoja({ id, naLixeira, comConta }: { id: string; naLixeira: boolean; comConta: boolean }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useGestaoForm(lixeiraLoja);
  return <Cartao className="mt-2 border-perigo md:mt-6"><h2 className="text-sm font-semibold text-perigo md:text-lg">{naLixeira ? "Loja na lixeira" : "Excluir loja"}</h2>
    <p className="mt-2 text-sm">{naLixeira
      ? comConta ? "Esta loja saiu junto com a conta do titular. Para devolver, restaure a conta na ficha do titular." : "Esta loja está na lixeira. Restaurar devolve a vitrine e os anúncios."
      : "A vitrine e os anúncios saem do ar e ficam 30 dias na lixeira. Depois, apagamos de vez a vitrine e os anúncios, exceto os congelados como prova. A conta do titular continua."}</p>
    {!(naLixeira && comConta) && <form method="post" className="mt-2 space-y-2" onSubmit={confirmarAntes(confirmar, {
      titulo: naLixeira ? "Restaurar esta loja?" : "Mover esta loja para a lixeira?",
      texto: "Os anúncios acompanham a loja. A conta do titular não muda.", acao: naLixeira ? "Restaurar" : "Mover para a lixeira", perigo: !naLixeira,
    }, acao)}><input type="hidden" name="id" value={id} />
      <input type="hidden" name="operacao" value={naLixeira ? "restaurar" : "excluir"} />
      <MotivoGestao /><Botao type="submit" tamanho="toque" variante={naLixeira ? "secundario" : "perigo"} carregando={pendente} textoCarregando={naLixeira ? "Restaurando..." : "Movendo..."}>{naLixeira ? "Restaurar loja" : "Mover loja para a lixeira"}</Botao>
      <RetornoGestao estado={estado} />
    </form>}
  </Cartao>;
}

/** Super admin: manda o anúncio de outra pessoa para a lixeira. O dono é avisado e pode restaurar em 30 dias. */
export function FormLixeiraAnuncio({ id }: { id: string }) {
  const confirmar = useConfirmar();
  const [estado, acao, pendente] = useGestaoForm(lixeiraAnuncioEquipe);
  return <details className="rounded-card border border-perigo px-3 py-1 [overflow-wrap:anywhere]">
    <summary className="min-h-toque cursor-pointer content-center py-1 text-sm font-semibold text-perigo">Mandar para a lixeira</summary>
    <p className="mt-2 text-sm">O anúncio sai do ar. O dono recebe um aviso com o motivo e pode restaurar em Meus anúncios em até 30 dias.</p>
    <form method="post" className="my-2 space-y-2" onSubmit={confirmarAntes(confirmar, {
      titulo: "Tirar o anúncio do ar?", texto: "O dono vai receber o motivo da exclusão.", acao: "Mandar para a lixeira", perigo: true,
    }, acao)}>
      <input type="hidden" name="id" value={id} />
      <label className="flex min-h-toque cursor-pointer items-center gap-2 text-sm"><input type="checkbox" name="confirmar" required className="size-5 shrink-0" />Li o efeito e quero tirar este anúncio do ar.</label>
      <MotivoGestao /><Botao type="submit" tamanho="toque" variante="perigo" carregando={pendente} textoCarregando="Movendo...">Mandar para a lixeira</Botao>
      <RetornoGestao estado={estado} />
    </form>
  </details>;
}
