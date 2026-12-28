import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { chavesDaInstancia, chavesConfiguradas } from "@/lib/chaves-clerk";
import { COOKIE_MANUTENCAO, PAGINA_MANUTENCAO, decidirManutencao, liberacaoValida, manutencaoLigada } from "@/lib/manutencao";
import { permitePrevia } from "@/lib/supabase/leitura";
import { caminhoInterno } from "@/lib/caminho-seguro";

// Login pelo Clerk. Áreas que exigem conta: painel, Radar (menos a página que explica e o
// "Estou procurando…", que se escreve antes de entrar; publicar continua exigindo conta)
// e a área da conta (anunciar, quero vender, minha conta, destacar). O resto do site é público.
const exigeLogin = createRouteMatcher([
  "/admin(.*)",
  "/confirmar-celular(.*)",
  "/radar/(.*)",
  "/anunciar(.*)",
  "/quero-vender(.*)",
  "/minha-conta(.*)",
  "/destacar(.*)",
  "/conversas(.*)",
]);
const pedidoAberto = createRouteMatcher(["/radar/pedir"]);

// O caminho pedido vai como cabeçalho da requisição (x-caminho-pedido): o login e a confirmação do
// celular levam a pessoa de volta ao mesmo endereço. Quem lê passa por caminhoInterno.
function cabecalhosComCaminho(req: NextRequest): Headers {
  const cabecalhos = new Headers(req.headers);
  const caminho = caminhoInterno(req.nextUrl.pathname + req.nextUrl.search);
  if (caminho) cabecalhos.set("x-caminho-pedido", caminho);
  else cabecalhos.delete("x-caminho-pedido");
  return cabecalhos;
}

const verificarComClerk = (jwtKey?: string[]) => clerkMiddleware(
  async (auth, req) => {
    if (exigeLogin(req) && !pedidoAberto(req)) await auth.protect();
    // Só em abertura de página: API e envio de formulário seguem como o Clerk os entrega.
    if (req.method === "GET" && !req.nextUrl.pathname.startsWith("/api/")) {
      return NextResponse.next({ request: { headers: cabecalhosComCaminho(req) } });
    }
  },
  // padrão no código: a integração do Clerk não cria NEXT_PUBLIC_CLERK_SIGN_IN_URL
  { signInUrl: "/entrar", signUpUrl: "/entrar", ...(jwtKey && { jwtKey }) },
);
const comClerk = verificarComClerk();

// Em manutenção (MANUTENCAO=1) ninguém entra nem cria perfil: a checagem vem antes do Clerk
// (nem o "handshake" do Clerk acontece). Só quem tem o cookie da equipe segue para o site.
const VOLTA_EM_S = "600";

export default async function middleware(req: NextRequest, evento: NextFetchEvent) {
  if (process.env.CLOUDFLARE_SOMENTE_LEITURA === "1" && !permitePrevia(req.method, req.nextUrl.pathname)) {
    return new NextResponse("Prévia somente para leitura.", { status: 403, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
  }
  if (process.env.CLOUDFLARE_SOMENTE_LEITURA === "1" && !(Date.now() < Date.parse(process.env.CLOUDFLARE_LEITURA_EXPIRA ?? ""))) {
    return new NextResponse("Prévia de leitura expirada.", { status: 503, headers: { "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });
  }
  if (manutencaoLigada()) {
    const equipe = await liberacaoValida(req.cookies.get(COOKIE_MANUTENCAO)?.value, Date.now());
    const decisao = decidirManutencao(req.nextUrl.pathname, true, equipe);
    if (decisao === "livre") return NextResponse.next();
    // 503 de propósito também nos webhooks e nas rotas do pg_cron: eles tentam de novo depois.
    if (decisao === "api") {
      return NextResponse.json({ ok: false, manutencao: true }, { status: 503, headers: { "Retry-After": VOLTA_EM_S } });
    }
    if (decisao === "pagina") {
      return NextResponse.rewrite(new URL(PAGINA_MANUTENCAO, req.url), {
        status: 503,
        headers: { "Retry-After": VOLTA_EM_S, "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
      });
    }
  }
  const rota = req.nextUrl.pathname;
  const leituraConta = req.method === "GET" &&
    (rota === "/minha-conta" || rota.startsWith("/minha-conta/") || rota === "/api/notificacoes/resumo" || rota === "/api/conversas/resumo");
  const locais = leituraConta ? chavesConfiguradas() : undefined;
  const validar = locais ? verificarComClerk(locais) : comClerk;
  let resposta = await validar(req, evento);
  if (leituraConta && resposta instanceof Response) {
    const motivo = resposta.headers.get("x-clerk-auth-reason");
    // Uma falha transitória na verificação não deve encerrar uma sessão válida.
    // O próprio Clerk refaz todas as verificações. Nunca repetir uma ação de escrita.
    if (locais && (motivo === "token-invalid-signature" || motivo === "session-token-kid-mismatch" || motivo === "unexpected-error")) {
      // Durante uma rotação, o Clerk pode já conhecer uma chave mais recente.
      resposta = await comClerk(req, evento);
    } else if (!locais && (motivo === "jwk-remote-failed-to-load" || motivo === "unexpected-error")) {
      const chaves = await chavesDaInstancia();
      if (chaves) resposta = await verificarComClerk(chaves)(req, evento);
    }
    if (motivo && motivo !== "session-token-and-uat-missing") {
      const causas = ["jwk-remote-failed-to-load", "unexpected-error", "session-token-missing",
        "session-token-iat-in-the-future", "session-token-nbf", "session-token-kid-mismatch",
        "session-token-iat-before-client-uat", "client-uat-but-no-session-token", "session-token-but-no-client-uat"];
      const causa = motivo.startsWith("session-token-expired") ? "expirada" : causas.includes(motivo) ? motivo : "outra";
      console.info("sessao-conta", rota.startsWith("/api/") ? "contador" : "pagina", causa,
        resposta instanceof Response && resposta.headers.get("x-clerk-auth-status") === "signed-in" ? "recuperada" : "pendente");
    }
  }
  if (process.env.CLOUDFLARE_SOMENTE_LEITURA === "1" && resposta instanceof Response) {
    resposta.headers.set("X-Robots-Tag", "noindex, nofollow");
    resposta.headers.set("Cache-Control", "no-store");
  }
  return resposta;
}

export const config = {
  matcher: [
    // tudo, menos arquivos estáticos e internos do Next. A extensão precisa estar no FIM do caminho:
    // senão /loja/x.png/... pularia o middleware (e a manutenção).
    "/((?!_next/|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)$).*)",
    "/(api|trpc)(.*)",
  ],
};
