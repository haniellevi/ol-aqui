import type { ReactNode } from "react";
import { Loader2, Search, X } from "lucide-react";
import { buttonVariants } from "@/components/ui/button-variants";
import { classesEntradaGrupo, classesGrupoCampo } from "@/components/ui/input";
import { manterFiltros, type ParametrosUrl } from "@/components/busca/parametros";
import { EntradaComSugestoes } from "@/components/busca/entrada-com-sugestoes";

// Busca "O que você procura?" (DESIGN.md, seção 9): uma só por tela, sem laranja (o laranja da tela fica
// para a ação principal). Estilo vem das peças oficiais: caixa de `input.tsx` e lupa do botão "busca".
// Formulário GET para /busca: funciona sem JavaScript
// e o endereço do resultado pode ser compartilhado. Com `sugestoes`, mostra categorias, lojas
// e anúncios enquanto a pessoa digita (precisa de JavaScript; sem ele, fica a busca de sempre).
export function CampoBusca({
  valor = "",
  rotuloVisivel = false,
  manter = {},
  autoFocus = false,
  id = "busca-q",
  caminho = "/busca",
  sugestoes = false,
  regiao = "",
  placeholder,
  rotulo = "O que você procura?",
  maxLength = 120,
  buscaPrivada,
  filtroLocal,
  children,
  camposOcultos = {},
}: {
  camposOcultos?: Record<string, string>;
  valor?: string;
  /** Mostra o rótulo como título acima (Início). Senão fica só para o leitor de tela. */
  rotuloVisivel?: boolean;
  /** Parâmetros que continuam valendo ao buscar de novo (ex.: categoria, cidade). */
  manter?: ParametrosUrl;
  autoFocus?: boolean;
  id?: string;
  caminho?: string;
  /** Lista de sugestões abaixo do campo enquanto digita (cabeçalho e página de busca). */
  sugestoes?: boolean;
  /** Cidade escolhida: ao trocar, o campo recomeça e esquece as sugestões da cidade anterior. */
  regiao?: string;
  placeholder?: string;
  rotulo?: string;
  maxLength?: number;
  /** Uma ação privada envia o termo por POST, sem contato na URL nem sugestões públicas. */
  buscaPrivada?: { acao: (dados: FormData) => void; pendente: boolean; minLength: number };
  /** Filtra uma lista já carregada, sem enviar o texto para a busca de anúncios. */
  filtroLocal?: { aoDigitar: (texto: string) => void; rotuloLimpar: string };
  /** Filtro adicional incluído no mesmo envio da busca (ex.: categoria da loja). */
  children?: ReactNode;
}) {
  // Quando nem a dica cabe ao lado da lupa, o rótulo passa para a linha de cima.
  const dica = placeholder ?? rotulo;
  const dicaLonga = dica.includes(" ") && id !== "busca-topo";
  const classeRotulo = rotuloVisivel
    ? buscaPrivada ? "text-sm font-semibold" : "text-titulo font-semibold"
    : dicaLonga ? "sr-only text-sm font-semibold @max-2xs/busca:not-sr-only" : "sr-only";
  const entrada = dicaLonga ? `${classesEntradaGrupo} @max-2xs/busca:placeholder:text-transparent` : classesEntradaGrupo;
  return (
    <form action={buscaPrivada?.acao ?? (filtroLocal ? undefined : caminho)} method={buscaPrivada ? undefined : "get"} role="search" aria-label={children || filtroLocal || buscaPrivada ? rotulo : undefined}
      aria-busy={buscaPrivada?.pendente}
      onSubmit={filtroLocal && ((e) => {
        e.preventDefault();
        const campo = document.getElementById(id);
        if (valor.trim()) campo?.blur();
        else campo?.focus();
      })}
      className={children ? "flex flex-wrap items-end gap-2" : "flex flex-col gap-2"}>
      {children}
      {Object.entries(manterFiltros(manter)).flatMap(([k, v]) =>
        (Array.isArray(v) ? v : v ? [v] : []).filter(Boolean).map((valor, i) => <input key={`${k}-${i}`} type="hidden" name={k} value={valor} />),
      )}
      {Object.entries(camposOcultos).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <div className={`@container/busca flex min-w-0 flex-col gap-1${children ? " grow basis-36" : ""}`}>
        <label htmlFor={id} className={classeRotulo}>
          {rotulo}
        </label>
        <div className={classesGrupoCampo}>
          {sugestoes && !filtroLocal && !buscaPrivada ? (
            <EntradaComSugestoes key={`${regiao}|${valor}`} id={id} valor={valor} autoFocus={autoFocus} className={entrada} placeholder={dica} />
          ) : (
            <input
              id={id}
              type="search"
              {...(filtroLocal ? { value: valor, onChange: (e) => filtroLocal.aoDigitar(e.target.value) } : { name: "q", defaultValue: valor })}
              placeholder={dica}
              enterKeyHint="search"
              autoComplete="off"
              minLength={buscaPrivada?.minLength}
              required={!!buscaPrivada}
              readOnly={buscaPrivada?.pendente}
              maxLength={maxLength}
              autoFocus={autoFocus}
              className={filtroLocal ? `${entrada} [&::-webkit-search-cancel-button]:hidden` : entrada}
            />
          )}
          {filtroLocal && valor ? (
            <button type="button" aria-label={filtroLocal.rotuloLimpar}
              onClick={() => { filtroLocal.aoDigitar(""); document.getElementById(id)?.focus(); }}
              className={buttonVariants({ variant: "busca", size: "icon-lg" })}>
              <X className="size-5" aria-hidden />
            </button>
          ) : (
            <button type="submit" aria-label={buscaPrivada?.pendente ? "Buscando" : "Buscar"} disabled={buscaPrivada?.pendente} className={buttonVariants({ variant: "busca", size: "icon-lg" })}>
              {buscaPrivada?.pendente ? <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden /> : <Search className="size-5" aria-hidden />}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
