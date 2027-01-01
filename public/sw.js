// Lembrete do Mercado Premiado no aparelho. Instalado só quando a pessoa toca em "Ligar lembrete" (Meus números).
// Faz duas coisas: mostra a notificação e abre a tela no toque. Não guarda páginas nem entra no meio dos pedidos do site.
const PADRAO = { titulo: "Mercado Premiado", texto: "Hoje é dia de pegar seu número da sorte.", link: "/minha-conta/numeros" };

const textoBom = (t) => typeof t === "string" && t.trim() !== "" && t.length <= 200;

/** Só caminho deste site; qualquer outra coisa leva a Meus números. */
function enderecoInterno(link) {
  if (typeof link === "string") {
    try {
      const url = new URL(link, self.location.origin);
      if (url.origin === self.location.origin) return url;
    } catch { /* usa o padrão */ }
  }
  return new URL(PADRAO.link, self.location.origin);
}

async function buscarAviso() {
  try {
    const resposta = await fetch("/api/premiado/aviso", { cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(3000) });
    const aviso = resposta.ok ? await resposta.json() : null;
    if (aviso && textoBom(aviso.titulo) && textoBom(aviso.texto)) return aviso;
  } catch { /* sem internet ou resposta estranha: usa o padrão */ }
  return PADRAO;
}

// O navegador exige uma notificação para cada mensagem: ela sai sempre. A etiqueta fixa troca a anterior pela nova.
async function mostrar() {
  const { titulo, texto, link } = await buscarAviso();
  await self.registration.showNotification(titulo, {
    body: texto, tag: "premiado-lembrete", icon: "/icone-192.png", data: { link: enderecoInterno(link).pathname },
  });
}

// Só reaproveita uma aba que já está na tela certa, e a recarrega: a de ontem diria que hoje não é dia. As outras ficam
// como estão, porque podem ter um formulário pela metade. Focar gasta a permissão do toque: depois disso não dá para
// abrir outra aba, então a escolha é feita antes.
async function abrir(link) {
  const destino = enderecoInterno(link);
  const abas = await self.clients.matchAll({ type: "window" }); // só as que este arquivo controla: as outras não recarregam
  const aba = abas.find((a) => new URL(a.url).pathname === destino.pathname);
  if (aba && await aba.focus().then(() => true, () => false)) {
    await aba.navigate(destino.href).catch(() => null);
    return;
  }
  await self.clients.openWindow(destino.href);
}

self.addEventListener("push", (evento) => evento.waitUntil(mostrar()));
self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(abrir(evento.notification.data?.link));
});
