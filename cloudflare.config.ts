import { bindings, defineConfig, defineWorker } from "cf/config";
import { createWorkersCacheConfig } from "@vinext/cloudflare/cache/config";

const workersCache = await createWorkersCacheConfig();

export default defineConfig({
  worker: defineWorker({
    ...workersCache,
    name: "hassy-pickleball",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-06",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ...workersCache.env,
      ASSETS: bindings.assets(),
    },
    exports: workersCache.exports,
  }),
});
