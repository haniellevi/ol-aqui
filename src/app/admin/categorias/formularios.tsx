"use client";

import { NativeSelect } from "@/components/ui/native-select";
import { useActionState, useState } from "react";
import { ArrowDown, ArrowUp, Check, ChevronDown, Plus, Trash2 } from "lucide-react";
import { Aviso, estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { IconeCategoria, NOMES_ICONES } from "@/components/ui/icone-categoria";
import type { EstadoForm } from "@/lib/admin/estado";
import { paraEditor } from "@/lib/admin/regras-cadastros";
import type { CategoriaAdmin } from "@/lib/tipos-cadastros";
import { enviarSemLimpar } from "../textos/enviar-sem-limpar";
import { apagarCategoria, criarCategoria, moverCategoria, salvarCategoria } from "./actions";
import { EditorCampos } from "./editor-campos";
import { confirmarAntes, useConfirmar } from "@/components/ui/confirmar";

// Formulários da tela 9 (Categorias e campos). Cada botão mostra a bolinha girando, troca o texto e
// não deixa enviar duas vezes. Se der erro, o que foi digitado continua no lugar.

const rotulo = "block text-sm font-semibold text-beringela";

function Retorno({ estado }: { estado: EstadoForm }) {
  if (!estado) return null;
  return estado.erro ? <Aviso tipo="erro">{estado.erro}</Aviso> : estado.ok ? <Aviso tipo="ok">{estado.ok}</Aviso> : null;
}

const nomes: Record<string, string> = {
  car: "Carro", bike: "Bicicleta", truck: "Caminhão", wrench: "Chave de boca", tractor: "Trator", cog: "Engrenagem",
  beef: "Carne", sprout: "Muda", wheat: "Trigo", house: "Casa", "building-2": "Prédio", map: "Mapa", trees: "Árvores",
  store: "Loja", sofa: "Sofá", armchair: "Poltrona", refrigerator: "Geladeira", lamp: "Abajur", hammer: "Martelo",
  smartphone: "Celular", laptop: "Notebook", tv: "Televisão", "gamepad-2": "Videogame", shirt: "Camiseta",
  footprints: "Pegadas", "shopping-bag": "Sacola", sparkles: "Brilho", "hand-helping": "Ajuda",
  "brick-wall": "Parede", zap: "Raio", "spray-can": "Spray", "graduation-cap": "Formatura",
  ellipsis: "Reticências", briefcase: "Pasta", "user-search": "Busca de pessoas", package: "Caixa",
  dumbbell: "Halter", baby: "Bebê", "paw-print": "Pata",
};

function EscolhaIcone({ inicial }: { inicial: string | null }) {
  const [atual, setAtual] = useState(inicial && NOMES_ICONES.includes(inicial) ? inicial : "");
  const [aberta, setAberta] = useState(false);
  return (
    <details className="group" onToggle={(e) => setAberta(e.currentTarget.open)}>
      <summary className="flex min-h-toque cursor-pointer list-none items-center gap-2 text-sm font-semibold text-beringela [&::-webkit-details-marker]:hidden">
        <IconeCategoria nome={atual} className="size-5 shrink-0" />
        {atual ? `Ícone · ${nomes[atual] ?? atual}` : "Escolher ícone"}
        <ChevronDown className="ml-auto size-4 shrink-0 group-open:rotate-180" aria-hidden />
      </summary>
      {aberta ? (
        <fieldset className="flex min-w-0 flex-wrap gap-2">
          <legend className="sr-only">Ícone da categoria</legend>
          {NOMES_ICONES.map((nome) => (
            <label key={nome} title={nomes[nome]} className="relative grid size-toque cursor-pointer place-items-center rounded-campo border border-borda text-beringela hover:bg-fundo has-checked:border-beringela has-checked:bg-selecao has-focus-visible:outline-2 has-focus-visible:outline-laranja-escuro">
              <input type="radio" name="icone" value={nome} checked={nome === atual} onChange={() => setAtual(nome)} aria-label={nomes[nome] ?? nome} className="sr-only" />
              <IconeCategoria nome={nome} className="size-5" />
              {nome === atual && <Check className="absolute top-0 right-0 size-3.5" aria-hidden />}
            </label>
          ))}
        </fieldset>
      ) : <input type="hidden" name="icone" value={atual} />}
    </details>
  );
}

export function FormNovaCategoria({ principais }: { principais: Pick<CategoriaAdmin, "id" | "nome" | "ativa">[] }) {
  const [estado, acao, pendente] = useActionState(criarCategoria, null);
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="mt-3 space-y-2 [overflow-wrap:anywhere]">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label htmlFor="nova-cat-nome" className={rotulo}>
            Nome
          </label>
          <input id="nova-cat-nome" name="nome" required minLength={2} maxLength={60} placeholder="Ex.: TV" className={estiloCampo} />
        </div>
        <div>
          <label htmlFor="nova-cat-pai" className={rotulo}>
            Fica dentro de
          </label>
          <NativeSelect id="nova-cat-pai" name="pai_id" defaultValue={principais[0]?.id ?? ""} className="mt-1">
            {principais.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome}
                {p.ativa ? "" : " (escondida)"}
              </option>
            ))}
            <option value="">Nenhuma: é uma categoria principal</option>
          </NativeSelect>
          <p className="mt-1 text-legenda text-texto-suave">Até 3 níveis. Os anúncios ficam no último nível de cada grupo.</p>
        </div>
      </div>
      <EscolhaIcone inicial={null} />
      <Botao type="submit" tamanho="acao" carregando={pendente} textoCarregando="Criando..." icone={<Plus />} className="w-full px-2 md:w-auto md:px-5">
        Criar categoria
      </Botao>
      <Retorno estado={estado} />
    </form>
  );
}

export function BotoesOrdem({ id, nome, primeiro, ultimo }: { id: string; nome: string; primeiro: boolean; ultimo: boolean }) {
  const [estado, acao, pendente] = useActionState(moverCategoria, null);
  const [direcao, setDirecao] = useState<"subir" | "descer" | null>(null);
  return (
    <div className="min-w-0 space-y-2">
      <form
        onSubmit={enviarSemLimpar(acao, (e) => {
          const botao = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
          setDirecao((botao?.value as "subir" | "descer") ?? null);
          return true;
        })}
        className="flex flex-wrap gap-2"
      >
        <input type="hidden" name="id" value={id} />
        {(["subir", "descer"] as const).map((valor) => {
          const subir = valor === "subir";
          const texto = subir ? "Subir" : "Descer";
          return (
            <Botao
              key={valor}
              type="submit"
              variante="texto"
              tamanho="toque"
              name="direcao"
              value={valor}
              disabled={(subir ? primeiro : ultimo) || pendente}
              aria-label={`${texto} ${nome}`}
              carregando={pendente && direcao === valor}
              icone={subir ? <ArrowUp /> : <ArrowDown />}
              className="px-2 text-sm"
            >
              {texto}
            </Botao>
          );
        })}
      </form>
      {pendente && <span className="text-legenda text-texto-suave" role="status">Mudando a ordem...</span>}
      {estado?.erro && <Aviso tipo="erro">{estado.erro}</Aviso>}
    </div>
  );
}

export function FormCategoria({
  categoria,
  principais,
}: {
  categoria: CategoriaAdmin;
  principais: Pick<CategoriaAdmin, "id" | "nome" | "ativa">[];
}) {
  const [estado, acao, pendente] = useActionState(salvarCategoria, null);
  const sub = !!categoria.pai_id;
  const temFilhas = categoria.filhas > 0;
  return (
    <form onSubmit={enviarSemLimpar(acao)} className="space-y-2 [overflow-wrap:anywhere]">
      <input type="hidden" name="id" value={categoria.id} />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div>
          <label htmlFor="cat-nome" className={rotulo}>
            Nome
          </label>
          <input id="cat-nome" name="nome" required minLength={2} maxLength={60} defaultValue={categoria.nome} className={estiloCampo} />
          <p className="mt-1 text-legenda text-texto-suave">Endereço fixo · /c/…/{categoria.slug}</p>
        </div>
        {sub && (
          <div>
            <label htmlFor="cat-pai" className={rotulo}>
              Fica dentro de
            </label>
            <NativeSelect id="cat-pai" name="pai_id" defaultValue={categoria.pai_id ?? ""} className="mt-1">
              {principais.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                  {p.ativa ? "" : " (escondida)"}
                </option>
              ))}
            </NativeSelect>
            <p className="mt-1 text-legenda text-texto-suave">A mudança também move os anúncios. Até 3 níveis.</p>
          </div>
        )}
      </div>

      <EscolhaIcone inicial={categoria.icone} />

      <label className="flex min-h-toque items-start gap-2 text-sm text-beringela">
        <input type="checkbox" name="ativa" defaultChecked={categoria.ativa} className="mt-1 size-5 shrink-0 accent-laranja-escuro" />
        <span>
          Aparece no cadastro e na lista de categorias
          <span className="block text-legenda text-texto-suave">
            Ao esconder, os anúncios continuam no ar e na busca.
            {temFilhas && " As subcategorias também ficam escondidas."}
          </span>
        </span>
      </label>

      {sub && !temFilhas ? (
        <EditorCampos inicial={categoria.campos.map(paraEditor)} temAnuncios={categoria.anuncios_total > 0} />
      ) : (
        <p className="py-2 text-sm text-texto-suave">
          Edite os campos do anúncio na última subcategoria de cada grupo.
        </p>
      )}

      <Botao type="submit" tamanho="acao" carregando={pendente} textoCarregando="Salvando..." className="w-full px-2 md:w-auto md:px-5">
        Salvar categoria
      </Botao>
      <Retorno estado={estado} />
    </form>
  );
}

export function BotaoApagarCategoria({ categoria }: { categoria: CategoriaAdmin }) {
  const [estado, acao, pendente] = useActionState(apagarCategoria, null);
  const confirmar = useConfirmar();
  return (
    <form onSubmit={confirmarAntes(confirmar, {
      titulo: "Apagar categoria de vez?",
      texto: <><strong className="block font-semibold text-beringela">{categoria.nome}</strong>Não dá para desfazer.</>,
      acao: "Apagar categoria",
      perigo: true,
    }, enviarSemLimpar(acao))} className="space-y-2">
      <input type="hidden" name="id" value={categoria.id} />
      <Botao type="submit" variante="perigo" className="max-w-full px-2" carregando={pendente} textoCarregando="Apagando..." icone={<Trash2 />}>
        Apagar categoria
      </Botao>
      <Retorno estado={estado} />
    </form>
  );
}
