import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChevronDown, Ticket } from "lucide-react";
import { Aviso } from "@/components/conta/aviso";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { LigarLembrete } from "@/components/premiado/ligar-lembrete";
import { LinkIndicacao } from "@/components/premiado/link-indicacao";
import { PegarNumero } from "@/components/premiado/pegar-numero";
import { EsperandoResultado, resumoRecolhido, UltimoSorteio } from "@/components/premiado/ultimo-sorteio";
import { Badge } from "@/components/ui/badge";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { lerConfig, lerConfigNumero } from "@/lib/dados/config";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { meusNumeros, resumoPremiado, type NumeroDaSorte } from "@/lib/dados/premiado";
import { chavesPush } from "@/lib/premiado/push";
import { NOME_ACAO, PAGINA_PUBLICA_PRONTA, quantosNumeros, ultimoDiaDaLista, voltaEm, type AcaoPremiada } from "@/lib/premiado/regras";
import { LINK_NUMEROS, LINK_PREMIADO, linkPedirRadar } from "@/lib/rotas";

export const metadata: Metadata = { title: "Meus números" };

const PRIMEIROS = 12;

export default async function PaginaNumeros() {
  const [meus, conta] = await Promise.all([meusNumeros(), meuPerfilEVitrine(true)]);
  // Desligado na região da conta: a página do programa explica. Ela não redireciona, então não há volta em círculo.
  if (meus && !meus.ligado) redirect(LINK_PREMIADO);
  if (!meus?.fechaEm || !meus.situacao) {
    return (
      <PaginaConta>
        <TopoConta titulo="Meus números" />
        <Vazio titulo="Não conseguimos carregar seus números" texto="Eles continuam guardados. Confira sua internet e tente de novo.">
          <Botao href={LINK_NUMEROS} tamanho="acao" larguraTotal>Tentar de novo</Botao>
        </Vazio>
      </PaginaConta>
    );
  }

  const participa = meus.situacao !== "nao_participa";
  const regiao = conta?.perfil.microrregiao_id ?? null;
  const [resumo, indicou, indicado, exigeAcao] = await Promise.all([
    regiao ? resumoPremiado(regiao) : null,
    participa ? lerConfigNumero("premiado.numeros_indicou", regiao) : null,
    participa ? lerConfigNumero("premiado.numeros_indicado", regiao) : null,
    participa ? lerConfig<unknown>("premiado.exigir_acao_real", regiao) : null,
  ]);
  // Sem as chaves no servidor, nenhum aparelho recebe: o botão não aparece.
  const chaveLembrete = participa ? chavesPush()?.publica : null;
  const grupos = (Object.keys(NOME_ACAO) as AcaoPremiada[])
    .map((acao) => ({ acao, numeros: meus.numeros.filter((n) => n.acao === acao) }))
    .filter((g) => g.numeros.length > 0);

  return (
    <PaginaConta>
      <TopoConta
        titulo="Meus números"
        texto={`${meus.total > 0 ? `Você tem ${quantosNumeros(meus.total)}` : "Você ainda não tem números"} · a lista fecha ${ultimoDiaDaLista(meus.fechaEm)}`}
      />
      {meus.esperando && (
        <EsperandoResultado fechouEm={meus.esperando.fechouEm}>
          <p className="text-sm text-texto-suave">{meus.esperando.numeros.length === 1 ? "Seu número nela:" : "Seus números nela:"}</p>
          <ListaNumeros numeros={meus.esperando.numeros.map((numero) => ({ numero, estado: "valendo" }))} />
        </EsperandoResultado>
      )}
      {participa ? (
        <>
          <PegarNumero
            situacao={meus.situacao}
            volta={meus.proximoDia ? voltaEm(meus.proximoDia) : null}
            temOutro={meus.numeros.some((n) => n.acao === "captura")}
          />
          {chaveLembrete && <LigarLembrete chave={chaveLembrete} />}
          <LinkIndicacao indicou={indicou} indicado={indicado} exigeAcao={typeof exigeAcao === "boolean" ? exigeAcao : null} />
        </>
      ) : (
        <Aviso>Esta conta não participa do sorteio. Contas da equipe e contas bloqueadas não recebem números.</Aviso>
      )}

      {grupos.length > 0 ? (
        <section aria-labelledby="titulo-lista" className="flex min-w-0 flex-col gap-3 rounded-card border border-borda bg-cartao p-3 md:p-4">
          <div>
            <h2 id="titulo-lista" className="text-lg font-semibold text-beringela">Como você ganhou</h2>
            {meus.numeros.some((n) => n.estado === "em_analise") && (
              <p className="text-sm text-texto-suave">Em análise: a equipe confere antes de o número valer.</p>
            )}
          </div>
          {grupos.map(({ acao, numeros }) => (
            <div key={acao} className="flex min-w-0 flex-col gap-1">
              <h3 className="text-rotulo font-semibold text-texto">{NOME_ACAO[acao]}</h3>
              <ListaNumeros numeros={numeros} />
            </div>
          ))}
        </section>
      ) : participa && (
        <Vazio icone={<Ticket />} titulo="Seus números aparecem aqui" texto="Publique um anúncio, peça no Radar ou indique um amigo para ganhar.">
          <Botao href="/anunciar" variante="secundario" tamanho="toque">Anunciar</Botao>
          <Botao href={linkPedirRadar()} variante="secundario" tamanho="toque">Pedir no Radar</Botao>
        </Vazio>
      )}

      {!meus.esperando && resumo?.esperando && <EsperandoResultado fechouEm={resumo.esperando} />}
      {resumo?.ultimo && <UltimoSorteio ultimo={resumo.ultimo} />}
      {PAGINA_PUBLICA_PRONTA && <Botao href={LINK_PREMIADO} variante="texto" tamanho="toque">Regras e regulamento</Botao>}
    </PaginaConta>
  );
}

type NumeroNaLista = Pick<NumeroDaSorte, "numero" | "estado">;

/** Os primeiros à vista; o resto recolhido. */
function ListaNumeros({ numeros }: { numeros: NumeroNaLista[] }) {
  return <>
    <Linha numeros={numeros.slice(0, PRIMEIROS)} />
    {numeros.length > PRIMEIROS && (
      <details className="group">
        <summary className={resumoRecolhido}>
          <ChevronDown className="size-4 shrink-0 group-open:rotate-180" aria-hidden />
          <span>{`Ver mais ${quantosNumeros(numeros.length - PRIMEIROS)}`}</span>
        </summary>
        <Linha numeros={numeros.slice(PRIMEIROS)} />
      </details>
    )}
  </>;
}

function Linha({ numeros }: { numeros: NumeroNaLista[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1">
      {numeros.map((n) => (
        <li key={n.numero} className="flex min-w-0 flex-wrap items-center gap-x-1">
          <span className="text-base font-semibold text-beringela tabular-nums">{n.numero}</span>
          {n.estado === "em_analise" && <Badge variant="warning">Em análise</Badge>}
        </li>
      ))}
    </ul>
  );
}
