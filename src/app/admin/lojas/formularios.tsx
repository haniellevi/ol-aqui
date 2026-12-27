"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useState, type FormEvent } from "react";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { CampoGestao } from "@/components/admin/form-gestao";
import { Botao } from "@/components/ui/botao";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";
import { acaoLoja, analisarVerificacao, revisarLoja, decidirVerificacaoPf, decidirVerificacaoLoja, resolverAvisoVerificacaoLoja, revogarVendedorPf } from "./actions";
import { motivosDecisaoVerificacaoLoja, type TitularVerificacaoLoja } from "@/lib/verificacao-loja/constantes";
import { MOTIVOS_VERIFICACAO_PF } from "@/lib/verificacao-vendedor";
import type { AcaoLoja, LojaAdmin } from "@/lib/tipos-cobranca";

// Formulários da tela 5. Cada ação pede o motivo (fica no histórico) e mostra "carregando".

/** Valor do botão que enviou o formulário (as decisões são botões com name="decisao"). */
function botaoApertado(e: FormEvent<HTMLFormElement>): string | null {
  return ((e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value ?? null;
}

function Retorno({ estado }: { estado: { ok?: string; erro?: string } | null }) {
  if (!estado) return null;
  return estado.erro ? <Aviso tipo="erro">{estado.erro}</Aviso> : estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null;
}

type AcaoOperacional = Exclude<AcaoLoja, "dar_selo" | "tirar_selo">;

const ROTULO: Record<AcaoOperacional, string> = {
  cortesia: "Dar dias de cortesia",
  trocar_plano: "Trocar o plano",
  suspender: "Suspender",
  reativar: "Reativar",
};

/** `permitidas`: ações que o papel pode fazer (null = todas, administrador). O banco confere de novo. */
export function FormAcaoLoja({
  loja,
  planos,
  permitidas = null,
}: {
  loja: LojaAdmin;
  planos: { codigo: string; nome: string }[];
  permitidas?: AcaoLoja[] | null;
}) {
  const [estado, acao, pendente] = useActionState(acaoLoja, null);
  const opcoes: AcaoOperacional[] = (
    [
      "cortesia",
      "trocar_plano",
      loja.status === "suspensa" ? "reativar" : "suspender",
    ] as AcaoOperacional[]
  ).filter((a) => permitidas === null || permitidas.includes(a));
  const [escolha, setEscolha] = useState<AcaoOperacional>(opcoes[0] ?? "suspender");
  const perigo = escolha === "suspender";
  const confirmar = useConfirmar();

  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, () => escolha === "suspender" ? { titulo: "Suspender a loja?", texto: "A loja e os anúncios ativos saem do ar agora. Você pode reativar depois.", acao: "Suspender", perigo: true } : null)} className="grid grid-cols-2 items-end gap-3 @3xl/painel:grid-cols-4">
      <input type="hidden" name="vitrine" value={loja.id} />
      <label className="col-span-2 text-sm font-semibold">
        O que fazer
        <NativeSelect name="acao" value={escolha} onChange={(e) => setEscolha(e.target.value as AcaoOperacional)} className="mt-1">
          {opcoes.map((a) => (
            <option key={a} value={a}>
              {ROTULO[a]}
            </option>
          ))}
        </NativeSelect>
      </label>
      {escolha === "trocar_plano" && (
        <label className="text-sm font-semibold @max-3xs/painel:col-span-full">
          Plano
          <NativeSelect name="plano" required className="mt-1" defaultValue="">
            <option value="" disabled>
              Escolha
            </option>
            {planos.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nome}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}
      {(escolha === "cortesia" || escolha === "trocar_plano") && (
        <label className="text-sm font-semibold @max-3xs/painel:col-span-full">
          {escolha === "cortesia" ? "Quantos dias" : "Vale por (dias)"}
          <input name="dias" type="number" min={1} max={365} required={escolha === "cortesia"} className={estiloCampo} />
        </label>
      )}
      <div className="col-span-full">
        <CampoGestao rotulo="Motivo (fica no histórico)" name="motivo" required minLength={3} maxLength={300} dica="Por exemplo, compensação pela queda do site." />
      </div>
      {escolha === "trocar_plano" && loja.plano_proximo && (
        <p className="col-span-2 text-legenda text-aviso @3xl/painel:col-span-4">
          Esta loja tem uma troca já paga para {loja.plano_proximo_nome ?? loja.plano_proximo}. Trocar o plano aqui desfaz essa troca marcada.
        </p>
      )}
      {escolha === "trocar_plano" && (
        <p className="col-span-2 text-legenda text-texto-suave @3xl/painel:col-span-4">
          Plano pago ou teste: diga por quantos dias vale. Plano grátis não vence (deixe os dias em branco). Nada é cobrado.
        </p>
      )}
      <div className="col-span-2 flex justify-end @3xl/painel:col-span-4">
        <Botao type="submit" variante={perigo ? "perigo" : "secundario"} carregando={pendente} textoCarregando="Salvando...">
          {ROTULO[escolha]}
        </Botao>
      </div>
      <div className="col-span-2 @3xl/painel:col-span-4">
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

type DecisaoLoja = "aprovar" | "correcao" | "recusar";

export function FormRevisaoLoja({
  loja, revisao, motivos, whatsappConfirmado, instagramValido, aprovada, soPelaFila = false,
}: {
  loja: string;
  revisao: number;
  motivos: { valor: string; rotulo: string }[];
  whatsappConfirmado: boolean;
  instagramValido: boolean;
  aprovada: boolean;
  /** Loja sem CNPJ guardado: aqui não se aprova, porque não há documento para conferir (o banco também barra). */
  soPelaFila?: boolean;
}) {
  const podeAprovar = !aprovada && !soPelaFila;
  const [estado, acao, pendente] = useActionState(revisarLoja, null);
  const [decisao, setDecisao] = useState<DecisaoLoja>("aprovar");
  const [motivo, setMotivo] = useState("");
  const [conferido, setConferido] = useState({ dados: false, link: false, whatsapp: false });
  const confirmar = useConfirmar();
  const itens = [
    ["dados", "Conferi o nome, a titularidade e os dados comerciais cadastrados."],
    ["link", "Abri a vitrine e conferi o site e o Instagram cadastrados."],
    ["whatsapp", "Conferi os contatos comerciais e o controle de números diferentes do WhatsApp confirmado da conta."],
  ] as const;

  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, (e) => aprovada && botaoApertado(e) === "recusar" ? { titulo: "Revogar a verificação desta loja?", texto: "A loja perde o selo de verificada.", acao: "Revogar", perigo: true } : null)} className="mt-4 flex flex-col gap-3">
      <input type="hidden" name="loja" value={loja} />
      <input type="hidden" name="revisao" value={revisao} />
      {!aprovada && soPelaFila && (
        <p className="text-sm">O selo desta loja só sai pela fila, com o documento ou o comprovante do CNPJ. Sem pedido na fila, a loja precisa enviar.</p>
      )}
      {podeAprovar && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Conferências para aprovar</legend>
          {itens.map(([campo, rotulo]) => (
            <label key={campo} className="flex min-h-toque items-start gap-2 text-sm">
              <input
                type="checkbox"
                name={campo}
                checked={conferido[campo]}
                onChange={(e) => setConferido({ ...conferido, [campo]: e.target.checked })}
                className="mt-0.5 size-5 shrink-0 accent-laranja-escuro"
              />
              {rotulo}
            </label>
          ))}
          {!instagramValido && <p className="text-sm font-semibold text-aviso">Peça a correção do Instagram cadastrado antes de aprovar.</p>}
          {!whatsappConfirmado && <p className="text-sm font-semibold text-aviso">A aprovação exige que o responsável confirme o WhatsApp da conta.</p>}
        </fieldset>
      )}
      <label className="text-sm font-semibold">
        Motivo para pedir correção ou {aprovada ? "revogar" : "recusar"}
        <NativeSelect name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-1">
          <option value="">Selecione o motivo</option>
          {motivos.map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo}</option>)}
        </NativeSelect>
      </label>
      <div className="flex flex-wrap gap-2">
        {podeAprovar && (
          <Botao type="submit" variante="secundario" name="decisao" value="aprovar" onClick={() => setDecisao("aprovar")}
            disabled={pendente || !whatsappConfirmado || !instagramValido || !Object.values(conferido).every(Boolean)}
            carregando={pendente && decisao === "aprovar"} textoCarregando="Salvando...">
            Aprovar e conceder selo
          </Botao>
        )}
        <Botao type="submit" name="decisao" value="correcao" onClick={() => setDecisao("correcao")}
          variante="secundario" disabled={pendente || !motivo}
          carregando={pendente && decisao === "correcao"} textoCarregando="Salvando...">
          Pedir correção
        </Botao>
        <Botao type="submit" name="decisao" value="recusar" onClick={() => setDecisao("recusar")}
          variante="perigo" disabled={pendente || !motivo}
          carregando={pendente && decisao === "recusar"} textoCarregando="Salvando...">
          {aprovada ? "Revogar verificação" : "Recusar verificação"}
        </Botao>
      </div>
      <Retorno estado={estado} />
    </form>
  );
}

/** `podeAprovar` = false quando documento/selfie não tem arquivo para conferir (o banco também barra). */
export function FormVerificacao({ id, podeAprovar = true }: { id: string; podeAprovar?: boolean }) {
  const [estado, acao, pendente] = useActionState(analisarVerificacao, null);
  const [decisao, setDecisao] = useState<"aprovar" | "recusar">("aprovar");
  return (
    <form action={acao} className="flex flex-col gap-2">
      <input type="hidden" name="verificacao" value={id} />
      <label className="text-sm font-semibold">
        Motivo (obrigatório para recusar)
        <input name="motivo" maxLength={300} className={estiloCampo} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" variante="secundario" carregando={pendente && decisao === "aprovar"} textoCarregando="Salvando..." disabled={pendente || !podeAprovar} name="decisao" value="aprovar" onClick={() => setDecisao("aprovar")}>
          Aprovar
        </Botao>
        <Botao type="submit" variante="perigo" carregando={pendente && decisao === "recusar"} textoCarregando="Salvando..." disabled={pendente} name="decisao" value="recusar" onClick={() => setDecisao("recusar")}>
          Recusar
        </Botao>
      </div>
      <Retorno estado={estado} />
    </form>
  );
}

export function FormRevogarVendedorPf({ vitrine, nome }: { vitrine: string; nome: string }) {
  const [estado, acao, pendente] = useActionState(revogarVendedorPf, null);
  const confirmar = useConfirmar();
  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, { titulo: "Revogar a verificação deste vendedor?", texto: "O selo sai dos anúncios dele.", acao: "Revogar", perigo: true })} className="mt-3 space-y-3">
      <input type="hidden" name="vitrine" value={vitrine} />
      <input type="hidden" name="nome" value={nome} />
      <p className="text-sm text-texto-suave">Ao revogar, o selo sai dos anúncios e o vendedor pode enviar os arquivos novamente.</p>
      <Botao type="submit" disabled={pendente} variante="secundario">Revogar verificação</Botao>
      <Retorno estado={estado} />
    </form>
  );
}

export function FormDecidirVerificacaoPf({ id, dadosAtuais }: { id: string; dadosAtuais: boolean }) {
  const [estadoAprovar, aprovar, aprovando] = useActionState(decidirVerificacaoPf.bind(null, true), null);
  const [estadoRecusar, recusar, recusando] = useActionState(decidirVerificacaoPf.bind(null, false), null);
  const pendente = aprovando || recusando;
  const [motivo, setMotivo] = useState("");
  const [conferidos, setConferidos] = useState<string[]>([]);
  const itens = [
    ["dados", "Os dados oficiais correspondem ao vendedor"],
    ["documento", "Conferi o documento oficial com foto"],
    ["endereco", "Conferi o comprovante de endereço"],
  ];
  return (
    <form className="mt-3 space-y-3">
      <input type="hidden" name="id" value={id} />
      {dadosAtuais ? (
        <fieldset className="space-y-2">
          <legend className="font-semibold">Conferências para aprovar</legend>
          {itens.map(([campo, texto]) => (
            <label key={campo} className="flex min-h-toque items-start gap-2 text-sm">
              <input type="checkbox" name={campo} checked={conferidos.includes(campo)}
                onChange={(e) => setConferidos(e.target.checked ? [...conferidos, campo] : conferidos.filter((c) => c !== campo))}
                className="mt-0.5 size-5 shrink-0 accent-laranja-escuro" />
              {texto}
            </label>
          ))}
        </fieldset>
      ) : <p className="text-sm font-semibold text-aviso">Os dados do perfil mudaram. Peça um novo envio.</p>}
      <label className="block text-sm font-semibold">
        Motivo para pedir novo envio
        <NativeSelect name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-1">
          <option value="">Selecione o motivo</option>
          {Object.entries(MOTIVOS_VERIFICACAO_PF).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
        </NativeSelect>
      </label>
      <div className="flex flex-wrap gap-2">
        <Botao type="submit" variante="secundario" formAction={aprovar} disabled={pendente || !dadosAtuais || conferidos.length !== itens.length}>Aprovar identidade</Botao>
        <Botao type="submit" formAction={recusar} variante="secundario" disabled={pendente || !motivo}>Pedir novo envio</Botao>
      </div>
      <Retorno estado={estadoAprovar} />
      <Retorno estado={estadoRecusar} />
    </form>
  );
}

type DecisaoPedidoLoja = "aprovar" | "correcao" | "recusar" | "confirmar" | "tirar_selo";

/** Decisão da equipe sobre um pedido de verificação de loja. `equipe`: aprovar, pedir correção ou recusar; `revisao_amostra`: confirmar ou tirar o selo. */
export function FormDecidirVerificacaoLoja({ id, status, titular = "cnpj" }: { id: string; status: "equipe" | "revisao_amostra"; titular?: TitularVerificacaoLoja }) {
  const [estado, acao, pendente] = useActionState(decidirVerificacaoLoja, null);
  const [decisao, setDecisao] = useState<DecisaoPedidoLoja>("aprovar");
  const [motivo, setMotivo] = useState("");
  const [conferido, setConferido] = useState(false);
  const amostra = status === "revisao_amostra";
  const botao = (valor: DecisaoPedidoLoja) => ({ name: "decisao", value: valor, onClick: () => setDecisao(valor), carregando: pendente && decisao === valor, textoCarregando: "Salvando..." });
  const confirmar = useConfirmar();
  return (
    <form action={acao} onSubmit={confirmarAntes(confirmar, (e) => amostra && botaoApertado(e) === "tirar_selo" ? { titulo: "Tirar o selo desta loja?", texto: "A loja perde o selo de verificada.", acao: "Tirar o selo", perigo: true } : null)} className="mt-3 flex flex-col gap-3">
      <input type="hidden" name="pedido" value={id} />
      {!amostra && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold">Conferências para aprovar</legend>
          <label className="flex min-h-toque items-start gap-2 text-sm">
            <input type="checkbox" name="conferido" checked={conferido} onChange={(e) => setConferido(e.target.checked)}
              className="mt-0.5 size-5 shrink-0 accent-laranja-escuro" />
            {titular === "pf" ? "A foto, o nome completo e a data de nascimento do documento conferem." : "Conferi o comprovante de endereço e o CNPJ da loja."}
          </label>
        </fieldset>
      )}
      <label className="text-sm font-semibold">
        {amostra ? "Motivo para tirar o selo" : "Motivo para pedir correção ou recusar"}
        <NativeSelect name="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} className="mt-1">
          <option value="">Selecione o motivo</option>
          {motivosDecisaoVerificacaoLoja(titular).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
        </NativeSelect>
      </label>
      <div className="flex flex-wrap gap-2">
        {amostra ? (
          <>
            <Botao type="submit" variante="secundario" disabled={pendente} {...botao("confirmar")}>Confirmar aprovação</Botao>
            <Botao type="submit" variante="secundario" disabled={pendente || !motivo} {...botao("tirar_selo")}>Tirar o selo</Botao>
          </>
        ) : (
          <>
            <Botao type="submit" variante="secundario" disabled={pendente || !conferido} {...botao("aprovar")}>Aprovar e conceder selo</Botao>
            <Botao type="submit" variante="secundario" disabled={pendente || !motivo} {...botao("correcao")}>Pedir correção</Botao>
            <Botao type="submit" variante="perigo" disabled={pendente || !motivo} {...botao("recusar")}>Recusar verificação</Botao>
          </>
        )}
      </div>
      <Retorno estado={estado} />
    </form>
  );
}

/** "Visto" num aviso da equipe sobre uma loja verificada. */
export function FormAvisoVerificacaoLoja({ id }: { id: string }) {
  const [estado, acao, pendente] = useActionState(resolverAvisoVerificacaoLoja, null);
  return (
    <form action={acao}>
      <input type="hidden" name="id" value={id} />
      <Botao type="submit" variante="texto" tamanho="toque" carregando={pendente}>Visto</Botao>
      {estado?.erro && <p role="alert" className="mt-1 text-legenda text-perigo">{estado.erro}</p>}
    </form>
  );
}
