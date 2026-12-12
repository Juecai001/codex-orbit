import { paraglideVitePlugin } from "@inlang/paraglide-js";
import { sveltekit } from "@sveltejs/kit/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
  const { ORBIT_DEV_GATEWAY_PORT: port } = loadEnv(mode, process.cwd(), "ORBIT_DEV_");
  if (port && (!/^\d{1,5}$/u.test(port) || Number(port) < 1 || Number(port) > 65535)) {
    throw new Error("ORBIT_DEV_GATEWAY_PORT must be a loopback port (1–65535).");
  }
  const gateway = `http://127.0.0.1:${port}`;
  return {
    plugins: [
      tailwindcss(),
      paraglideVitePlugin({
        project: "./project.inlang",
        outdir: "./src/lib/paraglide",
        strategy: ["cookie", "globalVariable", "preferredLanguage", "baseLocale"],
        isServer: "import.meta.env.SSR",
        emitTsDeclarations: true
      }),
      sveltekit()
    ],
    build: { license: { fileName: "THIRD_PARTY_LICENSES.md" } },
    server: {
      host: "127.0.0.1",
      proxy: port ? {
        "^/api/": { target: gateway },
        "^/ws(?:\\?|$)": { target: gateway, ws: true }
      } : undefined
    }
  };
});
