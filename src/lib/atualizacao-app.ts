// Executado antes dos pacotes do Next, inclusive quando um deles não chega a carregar.
export function atualizacaoApp(versao: string | undefined) {
  if (!versao || !/^[a-f0-9-]{36}$/.test(versao)) return "";
  return `(function () {
    const atual = "${versao}";
    let alterado = false, consultando = false, falha = false, recarregando = false;
    const marcar = () => { alterado = true; };
    document.addEventListener("click", () => { if (location.pathname.startsWith("/anunciar")) marcar(); }, true);
    for (const evento of ["input", "change", "submit", "drop"]) document.addEventListener(evento, marcar, true);
    function seguro() {
      return !alterado && !recarregando && navigator.onLine !== false &&
        document.visibilityState === "visible" &&
        (falha || !/^\\/(anunciar|admin|minha-conta|entrar)(\\/|$)/.test(location.pathname)) &&
        !document.querySelector('form[aria-busy="true"], [contenteditable="true"]:focus, input:focus, textarea:focus');
    }
    async function conferir() {
      if (consultando || !seguro()) return;
      consultando = true;
      try {
        const chave = "mdr:ultima-atualizacao";
        if (Date.now() - Number(sessionStorage.getItem(chave)) < 60000) return;
        const resposta = await fetch("/versao-app.json?t=" + Date.now(), {
          cache: "no-store", signal: AbortSignal.timeout(10000)
        });
        if (!resposta.ok) return;
        const { versao } = await resposta.json();
        if (typeof versao !== "string" || !/^[a-f0-9-]{36}$/.test(versao) || !seguro()) return;
        if (falha || versao !== atual) {
          sessionStorage.setItem(chave, String(Date.now()));
          recarregando = true;
          location.reload();
        }
      } catch { /* Sem rede ou armazenamento: preservar a tela e tentar na próxima retomada. */ }
      finally { consultando = false; }
    }
    function detectar(e) {
      const url = e.target?.src || e.target?.href;
      if ((typeof url === "string" && url.startsWith(location.origin + "/_next/static/") &&
          (e.target.tagName === "SCRIPT" || e.target.rel === "stylesheet")) ||
          /ChunkLoadError|Loading (CSS )?chunk [^ ]+ failed|Failed to fetch dynamically imported module/i.test(
            String(e.reason || e.error || e.message || "")
          )) {
        falha = true;
        conferir();
      }
    }
    window.addEventListener("error", detectar, true);
    window.addEventListener("unhandledrejection", detectar);
    document.addEventListener("visibilitychange", conferir);
    window.addEventListener("pageshow", e => { if (e.persisted) conferir(); });
    window.addEventListener("online", conferir);
  })();`;
}
