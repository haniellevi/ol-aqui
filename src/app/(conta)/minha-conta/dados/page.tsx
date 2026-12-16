import type { Metadata } from "next";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { listarCidades } from "@/lib/dados/regiao";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { PaginaConta, TopoConta } from "@/components/conta/topo-conta";
import { FormDados } from "@/components/conta/form-dados";
import { FormWhatsapp } from "@/components/conta/form-whatsapp";
import { FotoPerfil } from "@/components/conta/foto-perfil";
import { Aviso } from "@/components/conta/aviso";

export const metadata: Metadata = { title: "Meus dados" };

export default async function PaginaMeusDados() {
  const conta = await meuPerfilEVitrine(true).catch(() => null);
  if (!conta) {
    return (
      <PaginaConta compacta>
        <TopoConta compacto titulo="Meus dados" />
        <Vazio titulo="Não conseguimos abrir seu perfil" texto="Seus dados continuam guardados.">
          <Botao href="/minha-conta/dados" tamanho="acao" larguraTotal>Tentar novamente</Botao>
        </Vazio>
      </PaginaConta>
    );
  }
  const { perfil } = conta;
  const cidades = await listarCidades(perfil.microrregiao_id).catch(() => null);
  return (
    <PaginaConta larga compacta>
      <TopoConta compacto titulo="Meus dados" acao={
        <Botao href="/minha-conta/dados/foto" variante="texto" tamanho="toque" className="max-w-full px-1">
          Dados de acesso
        </Botao>
      } />
      <div className="grid min-w-0 items-start gap-3 md:grid-cols-2 md:gap-4">
        <div className="flex min-w-0 flex-col gap-3 md:gap-4">
          <FotoPerfil foto={perfil.avatar_url} />
          {cidades ? (
            <FormDados nome={perfil.nome} cidade={perfil.cidade} bairro={perfil.bairro} cidades={cidades} />
          ) : (
            <div className="flex flex-col gap-2">
              <Aviso tipo="erro">Não conseguimos abrir a lista de cidades. Seus dados continuam guardados.</Aviso>
              <Botao href="/minha-conta/dados" variante="secundario" tamanho="toque">Tentar novamente</Botao>
            </div>
          )}
        </div>
        <FormWhatsapp numero={perfil.whatsapp} confirmado={!!perfil.whatsapp && !!perfil.whatsapp_verificado_em}
          ehLoja={conta.vitrine?.tipo === "loja"} />
      </div>
    </PaginaConta>
  );
}
