import type { ReactNode } from "react";
import { LinkArea } from "@/components/admin/link-area";
import { Aviso } from "@/components/admin/ui";
import { Botao } from "@/components/ui/botao";
import { NativeSelect } from "@/components/ui/native-select";
import type { exigirAdmin } from "@/lib/admin/auth";
import { SITUACAO_INDICACAO } from "@/lib/premiado/regras";

// O que as abas do Mercado Premiado usam em comum: endereço, filtro, datas e aviso de falha.

export const ABAS = [
  { id: "periodo", nome: "Período" },
  { id: "sorteio", nome: "Sorteio" },
  { id: "suspeitos", nome: "Suspeitos" },
  { id: "regras", nome: "Regras" },
] as const;
export type Aba = (typeof ABAS)[number]["id"];
export type Db = Awaited<ReturnType<typeof exigirAdmin>>["supabase"];
export type Regiao = { id: string; nome: string };
export type Endereco = { aba: Aba; situacao?: string; regiao?: string; edicao?: string; pagina?: number; falhas?: number };

export const SEM_CONTA = "Conta apagada";
export const link = "inline-flex min-h-toque min-w-toque items-center text-sm font-semibold text-laranja-escuro underline";
export const dia = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Fortaleza" });

/** O período fecha quando o sábado começa: para a pessoa, é o fim da sexta. */
export const ultimoDia = (fecha: string) => new Date(Date.parse(fecha) - 60_000);
export const fechamento = (sabado: string) => `${sabado}T00:00:00-03:00`;
const diaCurto = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeZone: "America/Fortaleza" });
/** O último dia da lista, "18/12/2026": só a data cabe no filtro do celular, embaixo de "Lista até". */
export const nomeDoPeriodo = (sabado: string) => diaCurto.format(ultimoDia(fechamento(sabado)));

export function endereco({ aba, situacao, regiao, edicao, pagina, falhas }: Endereco) {
  const q = new URLSearchParams({ aba });
  if (situacao && situacao !== SITUACAO_INDICACAO[0].id) q.set("situacao", situacao);
  if (regiao) q.set("regiao", regiao);
  if (edicao) q.set("edicao", edicao);
  if (pagina && pagina > 1) q.set("pagina", String(pagina));
  if (falhas && falhas > 1) q.set("falhas", String(falhas));
  return `/admin/premiado?${q}`;
}

export function Falha({ href, children }: { href: string; children: ReactNode }) {
  return <Aviso tipo="erro">{children} <LinkArea className={link} href={href}>Tentar novamente</LinkArea></Aviso>;
}

/** Filtro por endereço (GET): funciona sem JavaScript e o link pode ser guardado. */
export function Filtro({ aba, children }: { aba: Aba; children: ReactNode }) {
  return (
    <form action="/admin/premiado" method="get" aria-label="Filtros" className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="aba" value={aba} />
      {children}
      <Botao type="submit" variante="secundario" tamanho="toque">Ver</Botao>
    </form>
  );
}

export function Escolha({ rotulo, name, valor, opcoes }: { rotulo: string; name: string; valor: string; opcoes: { id: string; nome: string }[] }) {
  return (
    <label className="min-w-0 flex-1 basis-32 text-sm font-semibold text-beringela md:max-w-xs">
      {rotulo}
      <NativeSelect key={valor} name={name} defaultValue={valor} className="mt-1">
        {opcoes.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
      </NativeSelect>
    </label>
  );
}
