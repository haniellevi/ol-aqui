"use client";

import coresArte from "@/lib/cores-arte.json";
import { useActionState, useEffect, useRef, useState } from "react";
import { Check, Save } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { CampoArquivo } from "@/components/ui/campo-arquivo";
import { Chip } from "@/components/ui/chip";
import { Aviso } from "@/components/conta/aviso";
import { BannerLoja } from "@/components/vitrine/banner-loja";
import { UpsellPlano } from "@/components/vitrine/upsell-plano";
import { abrirFoto, areaDoCorte, cortarBanner, type FotoAberta } from "@/components/vitrine/cortar-banner";
import { enviarFoto } from "@/lib/fotos";
import {
  descartarFotoBanner,
  prepararEnvioBanner,
  salvarBanner,
  type EstadoVitrine,
} from "@/app/(conta)/minha-conta/loja/vitrine-actions";
import { BANNER_MODELOS, type BannerModelo, type BannerTipo } from "@/lib/tipos-vitrine";

const NOME_MODELO: Record<BannerModelo, string> = { liso: "Liso", listras: "Listras", pontos: "Pontinhos" };

export function FormBanner({
  vitrineId,
  inicial,
  nome,
  logo,
  cores,
  podeFoto,
  disponivelFoto,
}: {
  vitrineId: string;
  inicial: { tipo: BannerTipo; url: string | null; modelo: BannerModelo; cor: string };
  nome: string;
  logo: string | null;
  cores: string[];
  podeFoto: boolean;
  /** "Disponível no Slim e no Full" (da tabela de planos). */
  disponivelFoto: string | null;
}) {
  const [mostrarResultado, setMostrarResultado] = useState(false);
  const [estado, acao, salvando] = useActionState<EstadoVitrine, FormData>(async (anterior, form) => {
    setMostrarResultado(true);
    try {
      return await salvarBanner(anterior, form);
    } catch {
      return { erro: "Confira a conexão e tente salvar a capa de novo." };
    }
  }, null);
  const [tipo, setTipo] = useState<BannerTipo>(podeFoto ? inicial.tipo : "modelo");
  const [url, setUrl] = useState(inicial.url ?? "");
  const [modelo, setModelo] = useState<BannerModelo>(inicial.modelo);
  const corInicial = inicial.cor.toUpperCase();
  const listaCores = cores.includes(corInicial) || !corInicial ? cores : [corInicial, ...cores];
  const [cor, setCor] = useState(corInicial || listaCores[0] || coresArte.beringela);

  const [foto, setFoto] = useState<(FotoAberta & { nome: string }) | null>(null);
  const [nomeEnviado, setNomeEnviado] = useState<string | null>(null);
  const [posicao, setPosicao] = useState(0.5);
  const [enviando, setEnviando] = useState(false);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const emCurso = useRef(false);
  const pendente = useRef<string | null>(null); // foto enviada e ainda não salva

  useEffect(() => () => foto?.liberar(), [foto]);
  useEffect(() => {
    if (estado?.ok) pendente.current = null;
  }, [estado]);

  async function escolher(arquivo: File) {
    if (!podeFoto || salvando || emCurso.current) return;
    emCurso.current = true;
    setEnviando(true);
    setErroFoto(null);
    try {
      const aberta = await abrirFoto(arquivo);
      setFoto({ ...aberta, nome: arquivo.name });
      setPosicao(0.5);
    } catch (e) {
      setErroFoto(e instanceof Error ? e.message : "Essa foto não abriu. Tente outra.");
    } finally {
      emCurso.current = false;
      setEnviando(false);
    }
  }

  async function usarFoto() {
    if (!podeFoto || !foto || salvando || emCurso.current) return;
    emCurso.current = true;
    setErroFoto(null);
    setEnviando(true);
    try {
      const cortada = await cortarBanner(foto, posicao);
      const envio = await prepararEnvioBanner(cortada.formato, vitrineId);
      if (!envio.ok) throw new Error(envio.erro.mensagem);
      const foi = await enviarFoto(cortada.blob, envio.dados.urlEnvio);
      if (!foi) throw new Error("Não deu para enviar a foto. Confira a internet e tente de novo.");
      if (pendente.current) void descartarFotoBanner(pendente.current).catch(() => undefined);
      pendente.current = envio.dados.urlPublica;
      setUrl(envio.dados.urlPublica);
      setNomeEnviado(foto.nome);
      setTipo("foto");
      setFoto(null);
    } catch (e) {
      setErroFoto(e instanceof Error && e.message ? e.message : "Não deu para usar esta foto. Tente outra.");
    } finally {
      emCurso.current = false;
      setEnviando(false);
    }
  }

  const area = foto ? areaDoCorte(foto.largura, foto.altura, posicao) : null;
  const ocupado = enviando || salvando;
  const resultado = mostrarResultado && !salvando ? estado : null;
  const erroImagem = podeFoto ? resultado?.campos?.banner : null;
  const erroCor = tipo === "modelo" ? resultado?.campos?.banner_cor : null;

  return (
    <form
      action={acao}
      onReset={(e) => e.preventDefault()}
      onChangeCapture={() => setMostrarResultado(false)}
      onClickCapture={(e) => { if ((e.target as HTMLElement).closest('button[type="button"]')) setMostrarResultado(false); }}
      className="flex min-w-0 flex-col gap-2 md:gap-3" noValidate
    >
      <input type="hidden" name="vitrine_id" value={vitrineId} />
      <input type="hidden" name="banner_tipo" value={tipo} />
      {/* a foto fica guardada mesmo com o modelo escolhido (plano menor não apaga nada) */}
      <input type="hidden" name="banner_url" value={url} />
      <input type="hidden" name="banner_cor" value={cor} />
      <input type="hidden" name="banner_modelo" value={modelo} />

      <div aria-live="polite" className="empty:absolute">
        {resultado?.erro && !erroImagem && !erroCor && <Aviso tipo="erro">{resultado.erro}</Aviso>}
        {resultado?.ok && <Aviso tipo="ok">Capa da loja salva.</Aviso>}
      </div>

      {podeFoto ? (
        <section aria-label="Enviar imagem de capa" className="flex min-w-0 flex-col gap-2 rounded-card border border-borda bg-cartao p-3">
          <CampoArquivo
            rotulo="Enviar imagem de capa"
            accept="image/*"
            textoBotao="Escolher imagem"
            textoTrocar={foto ? "Trocar imagem" : "Escolher imagem"}
            textoRemover="Cancelar"
            nome={foto?.nome ?? (tipo === "foto" ? nomeEnviado : null)}
            disabled={ocupado}
            onEscolher={escolher}
            onRemover={foto ? () => { setFoto(null); setErroFoto(null); } : undefined}
            dica={foto ? null : "Use uma foto ou arte de até 20 MB. O envio não usa créditos da Lia."}
            erro={erroFoto ?? erroImagem}
          />
          {enviando && !foto && <p role="status" className="text-sm">Abrindo imagem...</p>}
          {foto && area && (
            <>
              <div className="relative aspect-[3/1] w-full overflow-hidden rounded-campo bg-borda">
                {/* eslint-disable-next-line @next/next/no-img-element -- prévia local do corte */}
                <img
                  src={foto.url}
                  alt="Prévia do corte da imagem de capa"
                  className="absolute inset-0 size-full object-cover"
                  style={{ objectPosition: area.eixo === "x" ? `${posicao * 100}% 50%` : `50% ${posicao * 100}%` }}
                />
                {/* A vitrine mais larga tem 1120 × 64, razão 35:2. Marque a faixa que aparece mesmo nessa tela. */}
                <div aria-hidden className="pointer-events-none absolute inset-0 flex flex-col">
                  <div className="flex-1 bg-texto/40" />
                  <div className="aspect-[35/2] w-full shrink-0 border-y border-cartao" />
                  <div className="flex-1 bg-texto/40" />
                </div>
              </div>
              <p className="text-sm text-texto-suave">Em telas largas, só a faixa central aparece. Mantenha o essencial entre as linhas.</p>
              {(area.w < foto.largura || area.h < foto.altura) && (
                <label className="flex flex-col text-base font-semibold">
                  {area.eixo === "x" ? "Mover para os lados" : "Mover para cima ou para baixo"}
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(posicao * 100)}
                    onChange={(e) => setPosicao(Number(e.target.value) / 100)}
                    disabled={ocupado}
                    className="h-toque w-full accent-laranja-escuro"
                  />
                </label>
              )}
              <Botao tamanho="acao" larguraTotal icone={<Check />} carregando={enviando} textoCarregando="Enviando..." onClick={usarFoto}>
                Usar esta parte
              </Botao>
            </>
          )}
        </section>
      ) : (
        <UpsellPlano
          titulo="Enviar imagem de capa"
          texto="Seu plano atual permite usar um modelo pronto. Para enviar uma imagem, escolha um plano com essa opção."
          disponivel={disponivelFoto}
        />
      )}

      {!foto && podeFoto && url && (
        <fieldset>
          <legend className="sr-only">Tipo de capa</legend>
          <div className="flex flex-wrap gap-2">
            <Chip tamanho="toque" ativo={tipo === "foto"} onClick={() => setTipo("foto")} disabled={ocupado}>
              Minha imagem
            </Chip>
            <Chip tamanho="toque" ativo={tipo === "modelo"} onClick={() => setTipo("modelo")} disabled={ocupado}>
              Modelo pronto
            </Chip>
          </div>
        </fieldset>
      )}

      {!foto && (
        <section aria-labelledby="titulo-previa" className="flex flex-col gap-2">
          <h2 id="titulo-previa" className="text-base font-semibold">
            {tipo === "foto" ? "Prévia na vitrine" : "Modelo pronto"}
          </h2>
          <div className="overflow-hidden rounded-card border border-borda @max-3xs/conta:-mx-3">
            <BannerLoja tipo={tipo} url={url || null} modelo={modelo} cor={cor} nome={nome} logo={logo} compacto={tipo === "foto"} />
          </div>
        </section>
      )}

      {!foto && tipo === "modelo" && (
        <section aria-label="Personalizar modelo" className="flex flex-col gap-2 rounded-card border border-borda bg-cartao p-3">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-base font-semibold">Cor</legend>
            <div className="flex flex-wrap gap-2">
              {listaCores.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCor(c)}
                  aria-pressed={cor === c}
                  aria-label={`Cor ${c}`}
                  disabled={ocupado}
                  className={`grid size-toque place-items-center rounded-full border-4 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro ${
                    cor === c ? "border-laranja-escuro" : "border-cartao ring-1 ring-borda"
                  }`}
                  style={{ backgroundColor: c }}
                >
                  {cor === c && <Check className="size-5 rounded-full bg-cartao p-0.5 text-beringela" aria-hidden />}
                </button>
              ))}
            </div>
            {erroCor && (
              <p role="alert" className="text-sm font-semibold text-perigo">
                {erroCor}
              </p>
            )}
          </fieldset>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-base font-semibold">Desenho</legend>
            <div className="flex flex-wrap gap-2">
              {BANNER_MODELOS.map((m) => (
                <Chip key={m} tamanho="toque" ativo={modelo === m} onClick={() => setModelo(m)} disabled={ocupado}>
                  {NOME_MODELO[m]}
                </Chip>
              ))}
            </div>
          </fieldset>
        </section>
      )}

      {!foto && (
        <>
          {!resultado?.ok && (
            <p className="text-sm text-texto-suave">
              {tipo === "foto" ? "Confira a imagem e salve para exibir na loja." : "O modelo só aparece na vitrine depois de salvar."}
            </p>
          )}
          <Botao
            type="submit"
            tamanho="acao"
            larguraTotal
            icone={<Save />}
            carregando={salvando}
            textoCarregando="Salvando..."
            disabled={enviando || (tipo === "foto" && (!podeFoto || !url))}
          >
            Salvar capa
          </Botao>
        </>
      )}
    </form>
  );
}
