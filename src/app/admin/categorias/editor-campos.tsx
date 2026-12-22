"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Plus, Trash2 } from "lucide-react";
import { estiloCampo } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { Chip } from "@/components/ui/chip";
import { TIPOS_CAMPO } from "@/lib/admin/regras-cadastros";
import type { TipoCampo } from "@/lib/tipos";
import type { CampoEditado } from "@/lib/tipos-cadastros";
import { useConfirmar } from "@/components/ui/confirmar";

// Editor dos campos que a subcategoria pede no anúncio (tela 9). Vai para o servidor como JSON no
// campo escondido "campos"; o servidor e o banco conferem tudo de novo antes de gravar.
// A chave de cada campo sai do nome na criação e não muda depois (os anúncios guardam o valor por ela).

const rotulo = "block text-sm font-semibold text-beringela";

type Item = CampoEditado & { _id: number };

const vazio = (): CampoEditado => ({
  chave: "",
  rotulo: "",
  tipo: "texto",
  obrigatorio: false,
  filtro: false,
  opcoes: "",
  unidade: "",
  min: "",
  max: "",
});

export function EditorCampos({ inicial, temAnuncios }: { inicial: CampoEditado[]; temAnuncios: boolean }) {
  const proximo = useRef(inicial.length);
  const confirmar = useConfirmar();
  const [itens, setItens] = useState<Item[]>(() => inicial.map((c, i) => ({ ...c, _id: i })));

  const mudar = (id: number, parte: Partial<CampoEditado>) => setItens((l) => l.map((c) => (c._id === id ? { ...c, ...parte } : c)));
  const mover = (i: number, d: -1 | 1) =>
    setItens((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const n = [...l];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const tirar = async (c: Item) => {
    if (c.chave && temAnuncios && !(await confirmar({ titulo: `Tirar o campo "${c.rotulo}"?`, texto: "Os anúncios guardam o valor, mas ele deixa de aparecer.", acao: "Tirar campo", perigo: true }))) return;
    setItens((l) => l.filter((x) => x._id !== c._id));
  };
  const adicionar = () => setItens((l) => [...l, { ...vazio(), _id: proximo.current++ }]);

  const json = JSON.stringify(itens.map(({ _id, ...c }) => c)); // eslint-disable-line @typescript-eslint/no-unused-vars

  return (
    <fieldset className="min-w-0 space-y-2 border-t border-borda">
      <legend className="pr-2 text-base font-semibold text-beringela">Campos do anúncio ({itens.length})</legend>
      <input type="hidden" name="campos" value={json} />
      {itens.length === 0 && (
        <p className="text-sm text-texto-suave">Adicione os detalhes que o vendedor deve preencher, como marca e ano.</p>
      )}
      <ol className="divide-y divide-borda">
        {itens.map((c, i) => {
          const base = `campo-${c._id}`;
          return (
            <li key={c._id} className="@container/campo">
              <details className="group" open={!c.chave}>
                <summary className="grid min-h-toque cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto] items-center gap-x-1 py-1 text-sm text-beringela @sm/campo:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] [&::-webkit-details-marker]:hidden">
                  <span className="col-span-full min-w-0 font-semibold @sm/campo:col-span-1">{c.rotulo || `Campo ${i + 1}`}</span>
                  <span className="min-w-0 text-legenda text-texto-suave @sm/campo:text-right">
                    {TIPOS_CAMPO.find((t) => t.valor === c.tipo)?.rotulo}
                    {c.obrigatorio && " · Obrigatório"}
                    {c.filtro && " · Filtro"}
                  </span>
                  <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
                </summary>
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1 basis-full @sm/campo:basis-0">
                    <label htmlFor={`${base}-nome`} className={rotulo}>
                      Campo {i + 1}: nome
                    </label>
                    <input
                      id={`${base}-nome`}
                      value={c.rotulo}
                      onChange={(e) => mudar(c._id, { rotulo: e.target.value })}
                      maxLength={60}
                      required
                      placeholder="Ex.: Ano"
                      className={estiloCampo}
                    />
                  </div>
                  <div className="flex flex-wrap gap-2 @sm/campo:pt-6">
                    <Botao variante="texto" tamanho="toque" onClick={() => mover(i, -1)} disabled={i === 0}
                      aria-label={`Subir o campo ${c.rotulo || i + 1}`} icone={<ArrowUp />} className="px-2 text-sm">
                      Subir
                    </Botao>
                    <Botao variante="texto" tamanho="toque" onClick={() => mover(i, 1)} disabled={i === itens.length - 1}
                      aria-label={`Descer o campo ${c.rotulo || i + 1}`} icone={<ArrowDown />} className="px-2 text-sm">
                      Descer
                    </Botao>
                  </div>
                </div>

                <div className="mt-3" role="group" aria-label={`Tipo do campo ${c.rotulo || i + 1}`}>
                  <p className={rotulo}>Tipo</p>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {TIPOS_CAMPO.map((t) => (
                      <Chip tamanho="toque" key={t.valor} ativo={c.tipo === t.valor} onClick={() => mudar(c._id, { tipo: t.valor as TipoCampo })}>
                        {t.rotulo}
                      </Chip>
                    ))}
                  </div>
                  <p className="mt-1 text-legenda text-texto-suave">{TIPOS_CAMPO.find((t) => t.valor === c.tipo)?.dica}</p>
                  {c.chave && temAnuncios && (
                    <p className="mt-1 text-legenda text-aviso">Este campo já pode ter valores nos anúncios: mudar o tipo pode deixar valores antigos fora dos filtros.</p>
                  )}
                </div>

                {c.tipo === "lista" && (
                  <div className="mt-3">
                    <label htmlFor={`${base}-opcoes`} className={rotulo}>
                      Opções (uma por linha)
                    </label>
                    <textarea
                      id={`${base}-opcoes`}
                      value={c.opcoes}
                      onChange={(e) => mudar(c._id, { opcoes: e.target.value })}
                      rows={4}
                      placeholder={"Manual\nAutomático"}
                      className={`${estiloCampo} h-auto py-2`}
                    />
                  </div>
                )}

                {c.tipo === "numero" && (
                  <div className="mt-3 grid grid-cols-1 gap-3 @sm/campo:grid-cols-3">
                    <div>
                      <label htmlFor={`${base}-unidade`} className={rotulo}>
                        Unidade
                      </label>
                      <input id={`${base}-unidade`} value={c.unidade} onChange={(e) => mudar(c._id, { unidade: e.target.value })} maxLength={12} placeholder="km" className={estiloCampo} />
                    </div>
                    <div>
                      <label htmlFor={`${base}-min`} className={rotulo}>
                        Mínimo
                      </label>
                      <input id={`${base}-min`} value={c.min} onChange={(e) => mudar(c._id, { min: e.target.value })} inputMode="decimal" placeholder="—" className={estiloCampo} />
                    </div>
                    <div>
                      <label htmlFor={`${base}-max`} className={rotulo}>
                        Máximo
                      </label>
                      <input id={`${base}-max`} value={c.max} onChange={(e) => mudar(c._id, { max: e.target.value })} inputMode="decimal" placeholder="—" className={estiloCampo} />
                    </div>
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2 pb-2">
                  <label className="flex min-h-toque items-center gap-2 text-sm text-beringela">
                    <input type="checkbox" checked={c.obrigatorio} onChange={(e) => mudar(c._id, { obrigatorio: e.target.checked })} className="size-5 accent-laranja-escuro" />
                    Obrigatório
                  </label>
                  <label className="flex min-h-toque items-center gap-2 text-sm text-beringela">
                    <input type="checkbox" checked={c.filtro} onChange={(e) => mudar(c._id, { filtro: e.target.checked })} className="size-5 accent-laranja-escuro" />
                    Filtro na busca
                  </label>
                  <Botao type="button" variante="perigo" onClick={() => tirar(c)} icone={<Trash2 />} className="max-w-full px-2 md:ml-auto">
                    Tirar campo
                  </Botao>
                </div>
              </details>
            </li>
          );
        })}
      </ol>

      <Botao type="button" variante="secundario" onClick={adicionar} className="max-w-full px-2 text-sm" icone={<Plus />}>
        Adicionar campo
      </Botao>
    </fieldset>
  );
}
