import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig(({ mode }) => {
  const isProduction = mode === "production";

  return {
    worker: defineWorker({
      name: "productivity",
      entrypoint: "vinext/server/fetch-handler",
      compatibilityDate: "2026-12-17",
      domains: isProduction ? ["prod.nandanvarma.com"] : [],
      observability: { enabled: true },
      assets: {
        htmlHandling: "none",
        notFoundHandling: "none",
        runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
      },
      env: {
        ASSETS: bindings.assets(),
        HYPERDRIVE: bindings.hyperdrive({
          id: "438cf151cea04a84b3b5d1e6af04a2fa",
          dev: {
            connectionString:
              process.env.HYPERDRIVE_DEV_CONNECTION_STRING ??
              "postgres://postgres:postgres@localhost:5432/notes",
          },
        }),
        OPENAI_API_KEY: bindings.secret(),
      },
    }),
  };
});
