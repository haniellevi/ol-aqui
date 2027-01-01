import { formatarNome } from "@/lib/formatar-nome";
import { Voltar } from "@/components/ui/voltar";
import { AtalhoLiaMovel } from "@/components/aki/botao-abrir-aki";
import type { Metadata } from "next";
import { SignOutButton } from "@clerk/nextjs";
import {
  Bell,
  ChevronRight,
  CreditCard,
  Headphones,
  Heart,
  LifeBuoy,
  Settings,
  LogOut,
  Megaphone,
  MessagesSquare,
  Pencil,
  Radar,
  ShieldCheck,
  Store,
  Tag,
  Ticket,
} from "lucide-react";
import { LINK_ATENDIMENTO, LINK_CONFIGURACOES, LINK_CONVERSAS, LINK_NUMEROS } from "@/lib/rotas";
import { meuPerfilEVitrine } from "@/lib/dados/conta";
import { conversasLigadas } from "@/lib/dados/conversas";
import { atalhoLoja } from "@/lib/dados/navegacao-lojista";
import { meusNumeros } from "@/lib/dados/premiado";
import { avisosNaoLidos } from "@/lib/dados/radar";
import { quantosNumeros } from "@/lib/premiado/regras";
import { Botao } from "@/components/ui/botao";
import { Vazio } from "@/components/ui/vazio";
import { PaginaConta } from "@/components/conta/topo-conta";
import { diaMesCurto, resumoPlano } from "@/components/conta/resumo-plano";

export const metadata: Metadata = { title: "Minha conta" };

type Item = { href: string; nome: string; icone: React.ReactNode; detalhe?: string };

export default async function PaginaMinhaConta() {
  // A mesma leitura estrita do layout é compartilhada apenas nesta renderização.
  const [conta, naoLidos, loja, comConversas, premiado] = await Promise.all([
    meuPerfilEVitrine(true),
    avisosNaoLidos().catch(() => null),
    atalhoLoja(),
    conversasLigadas().catch(() => false),
    meusNumeros(),
  ]);
  if (!conta) {
    return (
      <PaginaConta>
        <Voltar />
        <Vazio titulo="Algo deu errado" texto="Não conseguimos abrir sua conta agora. Tente de novo.">
          <Botao href="/minha-conta" tamanho="acao" larguraTotal>Tentar de novo</Botao>
        </Vazio>
      </PaginaConta>
    );
  }

  const { perfil, vitrine } = conta;
  const plano = resumoPlano(conta);
  const vende = Boolean(vitrine || loja);
  const ehLoja = vitrine?.tipo === "loja";
  const selo = ehLoja ? vitrine?.selo_loja_verificada : perfil.selo_negociador_certificado;
  const textoSelo = ehLoja ? "Loja verificada" : "Negociador certificado";
  const iniciais = perfil.nome.trim().slice(0, 1).toUpperCase() || "?";

  const deVendedor: Item[] = [
    { href: "/minha-conta/lojas", nome: "Minhas lojas", icone: <Store /> },
    ...(vende ? [
      {
        href: "/minha-conta/anuncios",
        nome: "Meus anúncios",
        icone: <Megaphone />,
        detalhe: conta.rascunhos > 0 ? `${conta.rascunhos} ${conta.rascunhos === 1 ? "rascunho" : "rascunhos"}` : undefined,
      },
    ] : []),
    {
      href: "/minha-conta/plano",
      nome: "Meu plano",
      icone: <CreditCard />,
      detalhe: !vitrine && conta.promocional ? `Cupom ativo até ${diaMesCurto(conta.promocional.vence_em)}` : plano?.linha,
    },
    ...(!vitrine && loja ? [{ href: "/quero-vender", nome: "Vender por conta própria", icone: <Tag /> }] : []),
    ...(vitrine && !ehLoja ? [{ href: "/minha-conta/verificacao", nome: "Verificação de vendedor", icone: <ShieldCheck /> }] : []),
  ];
  const comprasEConversas: Item[] = [
    ...(premiado?.ligado ? [{ href: LINK_NUMEROS, nome: "Meus números", icone: <Ticket />, detalhe: premiado.total > 0 ? quantosNumeros(premiado.total) : undefined }] : []),
    { href: "/minha-conta/favoritos", nome: "Favoritos", icone: <Heart /> },
    { href: "/radar", nome: "Radar", icone: <Radar /> },
    ...(comConversas ? [{ href: LINK_CONVERSAS, nome: "Conversas", icone: <MessagesSquare /> }] : []),
    {
      href: "/minha-conta/notificacoes",
      nome: "Notificações",
      icone: <Bell />,
      detalhe: naoLidos === null ? "Consulte seus avisos" : naoLidos > 0 ? `${naoLidos} ${naoLidos === 1 ? "aviso novo" : "avisos novos"}` : undefined,
    },
  ];
  const perfilESuporte: Item[] = [
    { href: LINK_ATENDIMENTO, nome: "Atendimento", icone: <Headphones /> },
    { href: "/ajuda", nome: "Ajuda", icone: <LifeBuoy /> },
    { href: LINK_CONFIGURACOES, nome: "Configurações e privacidade", icone: <Settings /> },
  ];

  const compras = <Lista titulo={comConversas ? "Compras e conversas" : "Compras e avisos"} itens={comprasEConversas} />;

  return (
    <PaginaConta larga>
      <header className="flex min-w-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Voltar compacto />
          <h1 className="mr-auto text-titulo font-semibold text-beringela">Minha conta</h1>
          <AtalhoLiaMovel />
        </div>
        <a
          href="/minha-conta/dados"
          className="flex min-h-toque items-center gap-2 rounded-card bg-beringela p-2 text-white hover:brightness-110 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-laranja-escuro md:gap-3 md:p-4 @max-2xs/conta:flex-col"
        >
          {perfil.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- foto do Clerk, host externo
            <img src={perfil.avatar_url} alt="" width={40} height={40} className="size-10 shrink-0 rounded-full bg-white/20 object-cover" />
          ) : (
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-laranja text-lg font-semibold text-beringela" aria-hidden>
              {iniciais}
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere] @max-2xs/conta:text-center">
            <span className="text-base font-semibold">{formatarNome(ehLoja && vitrine ? vitrine.nome : perfil.nome)}</span>
            {ehLoja && <span className="text-rotulo text-white/85">{formatarNome(perfil.nome)}</span>}
            {selo && (
              <span className="flex items-center gap-1 text-legenda font-semibold">
                <ShieldCheck className="size-4 shrink-0" aria-hidden />
                {textoSelo}
              </span>
            )}
          </span>
          <span className="flex shrink-0 flex-col items-end gap-1">
            <span className="inline-flex items-center gap-1 text-base font-semibold">
              <Pencil className="size-4" aria-hidden />
              <span className="sr-only">Editar</span> Meus dados
            </span>
            <span className="text-legenda text-white/85">Foto e WhatsApp</span>
          </span>
        </a>
      </header>

      <div className="grid min-w-0 items-start gap-2 md:grid-cols-3 md:gap-4">
        {!vende && compras}
        <Lista titulo="Lojas e vendas" itens={deVendedor}>
          {!vende && (
            <Botao href="/quero-vender" tamanho="acao" larguraTotal icone={<Tag />}>
              {conta.promocional ? "Criar vitrine para anunciar" : "Quero vender"}
            </Botao>
          )}
          {vitrine?.tipo === "pf" && (
            <Botao href="/quero-vender/loja" variante="texto" tamanho="toque" icone={<Store />}>
              Abrir minha loja
            </Botao>
          )}
        </Lista>
        {vende && compras}
        <div className="flex min-w-0 flex-col gap-2">
          <Lista titulo="Perfil e suporte" itens={perfilESuporte} />
          <SignOutButton redirectUrl="/">
            <Botao variante="texto" tamanho="toque" icone={<LogOut />} className="w-fit px-2 text-perigo">
              Sair
            </Botao>
          </SignOutButton>
        </div>
      </div>
    </PaginaConta>
  );
}

function Lista({ titulo, itens, children }: { titulo: string; itens: Item[]; children?: React.ReactNode }) {
  return (
    <nav aria-label={titulo} className="flex min-w-0 flex-col gap-2">
      <h2 className="px-1 text-rotulo font-semibold text-beringela">{titulo}</h2>
      <ul className="grid grid-cols-2 gap-2 overflow-hidden rounded-card bg-cartao px-1 ring-1 ring-borda md:grid-cols-1 @max-2xs/conta:grid-cols-1">
        {itens.map((i) => (
          <li key={i.href} className="min-w-0 last:odd:col-span-full">
            <a
              href={i.href}
              className="flex h-full min-h-toque items-center gap-2 rounded-campo px-2 py-1 text-base font-semibold hover:bg-fundo focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-laranja-escuro md:gap-3"
            >
              <span className="inline-flex shrink-0 text-laranja-escuro @max-2xs/conta:hidden [&>svg]:size-5" aria-hidden>
                {i.icone}
              </span>
              <span className="flex min-w-0 flex-1 flex-col [overflow-wrap:anywhere]">
                <span>{i.nome}</span>
                {i.detalhe && <span className="text-legenda font-normal text-texto-suave">{i.detalhe}</span>}
              </span>
              <ChevronRight className="hidden size-4 shrink-0 text-texto-suave md:block" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
      {children}
    </nav>
  );
}
