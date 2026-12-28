"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useEffect, useRef } from "react";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Alert } from "@/components/ui/alert";
import type { EstadoForm } from "@/lib/admin/estado";
import { UFS } from "@/lib/admin/regras-cadastros";
import type { CidadeAdmin, RegiaoAdmin } from "@/lib/tipos-cadastros";
import { enviarSemLimpar } from "../textos/enviar-sem-limpar";
import { adicionarCidade, apagarRegiao, criarRegiao, removerCidade, salvarRegiao, trocarCidadeAtiva } from "./actions";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";

// Formulários da tela 7 (Regiões e cidades). Cada botão mostra a bolinha girando, troca o texto e
// não deixa enviar duas vezes. Se der erro, o que foi digitado continua no lugar.

const rotulo = "block text-sm font-semibold text-beringela";

function Retorno({ estado }: { estado: EstadoForm }) {
  if (!estado) return null;
  return estado.erro ? <Aviso tipo="erro">{estado.erro}</Aviso> : estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null;
}

function SeletorUf({ id, padrao = "PI" }: { id: string; padrao?: string }) {
  return (
    <NativeSelect id={id} name="uf" required defaultValue={padrao} className="mt-1">
      {UFS.map((uf) => (
        <option key={uf} value={uf}>
          {uf}
        </option>
      ))}
    </NativeSelect>
  );
}

export function FormNovaRegiao() {
  const [estado, acao, pendente] = useActionState(criarRegiao, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="grid grid-cols-1 gap-2 @3xs/painel:grid-cols-[minmax(0,1fr)_6rem]">
      <div className="col-span-full">
        <label htmlFor="nova-regiao-nome" className={rotulo}>
          Nome da região
        </label>
        <input id="nova-regiao-nome" name="nome" required minLength={2} maxLength={80} placeholder="Ex.: Sul" className={estiloCampo} />
      </div>
      <div>
        <label htmlFor="nova-regiao-sede" className={rotulo}>
          Cidade-sede
        </label>
        <input id="nova-regiao-sede" name="sede" required minLength={2} maxLength={80} placeholder="Ex.: Itu" className={estiloCampo} />
      </div>
      <div>
        <label htmlFor="nova-regiao-uf" className={rotulo}>
          Estado
        </label>
        <SeletorUf id="nova-regiao-uf" padrao="BA" />
      </div>
      <div>
        <label htmlFor="nova-regiao-ddd" className={rotulo}>
          DDD da região
        </label>
        <input id="nova-regiao-ddd" name="ddd" required inputMode="numeric" maxLength={2} pattern="[0-9]{2}" placeholder="Ex.: 89" className={estiloCampo} />
        <p className="mt-1 text-legenda text-texto-suave">Os números de WhatsApp sem DDD recebem este.</p>
      </div>
      <div className="col-span-full">
        <Botao type="submit" tamanho="acao" carregando={pendente} textoCarregando="Criando..." icone={<Plus />} larguraTotal className="px-2 md:w-auto md:px-4">
          Criar região
        </Botao>
      </div>
      <div className="col-span-full empty:hidden">
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

export function FormRegiao({ regiao, cidades }: { regiao: RegiaoAdmin; cidades: CidadeAdmin[] }) {
  const [estado, acao, pendente] = useActionState(salvarRegiao, null);
  const ativas = cidades.filter((c) => c.ativa);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="grid grid-cols-1 gap-2 md:grid-cols-2">
      <input type="hidden" name="id" value={regiao.id} />
      <div>
        <label htmlFor="regiao-nome" className={rotulo}>
          Nome da região
        </label>
        <input id="regiao-nome" name="nome" required minLength={2} maxLength={80} defaultValue={regiao.nome} className={estiloCampo} />
      </div>
      <div>
        <label htmlFor="regiao-sede" className={rotulo}>
          Cidade-sede
        </label>
        <NativeSelect id="regiao-sede" name="cidade_sede" required defaultValue={regiao.cidade_sede ?? ""} className="mt-1">
          {!regiao.cidade_sede && <option value="">Escolha a sede</option>}
          {ativas.map((c) => (
            <option key={c.id} value={c.nome}>
              {c.nome}-{c.uf}
            </option>
          ))}
        </NativeSelect>
        <p className="mt-1 text-legenda text-texto-suave">Só cidades ativas desta região.</p>
      </div>
      <div className="col-span-full">
        <Botao type="submit" tamanho="acao" carregando={pendente} textoCarregando="Salvando..." larguraTotal className="px-2 md:w-auto md:px-4">
          Salvar região
        </Botao>
      </div>
      <div className="col-span-full empty:hidden">
        <Retorno estado={estado} />
      </div>
    </form>
  );
}

export function FormAdicionarCidade({ regiaoId, ufPadrao }: { regiaoId: string; ufPadrao: string }) {
  const [estado, acao, pendente] = useActionState(adicionarCidade, null);
  const ref = useRef<HTMLFormElement>(null);
  // deu certo: limpa o nome para adicionar a próxima
  useEffect(() => {
    if (estado?.ok) {
      const campo = ref.current?.elements.namedItem("nome");
      if (campo instanceof HTMLInputElement) campo.value = "";
    }
  }, [estado]);
  return (
    <form ref={ref} onSubmit={enviarSemLimpar(acao)} className="grid grid-cols-1 gap-2 @3xs/painel:grid-cols-[minmax(0,1fr)_6rem]">
      <input type="hidden" name="regiao_id" value={regiaoId} />
      <div>
        <label htmlFor="cidade-nova-nome" className={rotulo}>
          Nome da cidade
        </label>
        <input id="cidade-nova-nome" name="nome" required minLength={2} maxLength={80} placeholder="Ex.: Itu" className={estiloCampo} />
      </div>
      <div>
        <label htmlFor="cidade-nova-uf" className={rotulo}>
          Estado
        </label>
        <SeletorUf id="cidade-nova-uf" padrao={ufPadrao} />
      </div>
      <div>
        <label htmlFor="cidade-nova-ddd" className={rotulo}>
          DDD (se for outro da região)
        </label>
        <input id="cidade-nova-ddd" name="ddd" inputMode="numeric" maxLength={2} pattern="[0-9]{2}" placeholder="Vazio = o da região" className={estiloCampo} />
      </div>
      <div className="col-span-full">
        <Botao type="submit" variante="secundario" carregando={pendente} textoCarregando="Adicionando..." icone={<Plus />} larguraTotal className="px-2 md:w-auto md:px-4">
          Adicionar cidade
        </Botao>
      </div>
      <div className="col-span-full empty:hidden">
        <Retorno estado={estado} />
      </div>
      {estado?.aviso && (
        <div className="col-span-full">
          <Alert variant="warning">{estado.aviso}</Alert>
        </div>
      )}
    </form>
  );
}

export function AcoesCidade({ cidade, regiaoId, uso }: { cidade: CidadeAdmin; regiaoId: string; uso: string }) {
  const [estadoAtiva, acaoAtiva, trocando] = useActionState(trocarCidadeAtiva, null);
  const [estadoRemover, acaoRemover, removendo] = useActionState(removerCidade, null);
  const confirmar = useConfirmar();
  const ocupado = trocando || removendo;
  const podeRemover = !uso && !cidade.e_sede;
  return (
    <>
      <div className="flex min-w-0 flex-wrap gap-2 empty:hidden">
        {!cidade.e_sede && (
          <form onSubmit={enviarSemLimpar(acaoAtiva)} className="min-w-0">
            <input type="hidden" name="id" value={cidade.id} />
            <input type="hidden" name="regiao_id" value={regiaoId} />
            <input type="hidden" name="ativa" value={cidade.ativa ? "0" : "1"} />
            <Botao
              type="submit"
              variante="secundario"
              aria-label={`${cidade.ativa ? "Desativar" : "Ativar"} ${cidade.nome}-${cidade.uf}`}
              className="max-w-full px-2"
              disabled={ocupado}
              carregando={trocando}
              textoCarregando={cidade.ativa ? "Desativando..." : "Ativando..."}
              icone={cidade.ativa ? <EyeOff /> : <Eye />}
            >
              {cidade.ativa ? "Desativar" : "Ativar"}
            </Botao>
          </form>
        )}
        {podeRemover && (
          <form
            className="min-w-0"
            onSubmit={confirmarAntes(confirmar, { titulo: `Remover ${cidade.nome}-${cidade.uf} de vez?`, acao: "Remover", perigo: true }, enviarSemLimpar(acaoRemover))}
          >
            <input type="hidden" name="id" value={cidade.id} />
            <input type="hidden" name="regiao_id" value={regiaoId} />
            <Botao
              type="submit"
              variante="perigo"
              aria-label={`Remover ${cidade.nome}-${cidade.uf}`}
              className="max-w-full px-2"
              disabled={ocupado}
              carregando={removendo}
              textoCarregando="Removendo..."
              icone={<Trash2 />}
            >
              Remover
            </Botao>
          </form>
        )}
      </div>
      {cidade.e_sede && <p className="text-legenda text-texto-suave">Para desativar, escolha outra sede.</p>}
      <div className="col-span-full space-y-2 empty:hidden">
        <Retorno estado={estadoAtiva} />
        <Retorno estado={estadoRemover} />
      </div>
    </>
  );
}

export function BotaoApagarRegiao({ regiao }: { regiao: RegiaoAdmin }) {
  const [estado, acao, pendente] = useActionState(apagarRegiao, null);
  const confirmar = useConfirmar();
  return (
    <form onSubmit={confirmarAntes(confirmar, { titulo: `Apagar a região "${regiao.nome}"?`, texto: "As cidades dela também são apagadas. Não dá para desfazer.", acao: "Apagar região", perigo: true }, enviarSemLimpar(acao))} className="space-y-2">
      <input type="hidden" name="id" value={regiao.id} />
      <Botao type="submit" variante="perigo" className="max-w-full px-2" carregando={pendente} textoCarregando="Apagando..." icone={<Trash2 />}>
        Apagar região
      </Botao>
      <Retorno estado={estado} />
    </form>
  );
}
