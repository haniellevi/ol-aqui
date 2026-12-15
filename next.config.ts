import type { NextConfig } from "next";
import type { webpack } from "next/dist/compiled/webpack/webpack";

// Fotos dos anúncios ficam no Storage do Supabase. Libera esse endereço para o next/image
// (lido na hora do build; sem a variável, nenhum host extra é liberado).
function hostDoSupabase(): string | null {
  try {
    return process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null;
  } catch {
    return null;
  }
}
const host = hostDoSupabase();

const nextConfig: NextConfig = {
  webpack(config, { dev, nextRuntime }) {
    // No Next 15 só o depurador de desenvolvimento lê importLocByPath. O mapa
    // repete o código-fonte do middleware no cache em disco, inclusive o do Clerk.
    if (!dev && nextRuntime === "edge") {
      const nome = "CacheMiddlewareProducao";
      config.plugins.push({
        apply(compiler: webpack.Compiler) {
          compiler.hooks.compilation.tap(nome, (compilation: webpack.Compilation) => {
            compilation.hooks.succeedModule.tap(nome, (modulo: webpack.Module) => {
              if (modulo.buildInfo?.importLocByPath instanceof Map) delete modulo.buildInfo.importLocByPath;
            });
          });
        },
      });
    }
    return config;
  },
  images: {
    // AVIF/WebP no tamanho de cada tela: fotos e logos ficam bem mais leves no celular.
    formats: ["image/avif", "image/webp"],
    // Guarda a foto otimizada por 31 dias (as fotos do Storage não mudam no mesmo endereço).
    minimumCacheTTL: 2678400,
    remotePatterns: host
      ? [{ protocol: "https", hostname: host, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
};

export default nextConfig;
