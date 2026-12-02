// Build para o Cloudflare Pages (trackfii.pages.dev).
//
// O build padrão (`npm run build`) segue o preset `cloudflare-module`, que a
// Lovable usa para publicar em *.lovable.app. O Cloudflare Pages precisa de um
// worker no formato `_worker.js`, gerado pelo preset `cloudflare_pages`.
// Manter os dois separados evita mexer no build da Lovable.
//
// O preset é passado pela variável de ambiente para o processo do Vite, porque
// o Nitro lê NITRO_PRESET antes de carregar a configuração.
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const vitePkg = require.resolve("vite/package.json");
const viteBin = join(dirname(vitePkg), require(vitePkg).bin.vite);

const result = spawnSync(process.execPath, [viteBin, "build"], {
  stdio: "inherit",
  env: { ...process.env, NITRO_PRESET: "cloudflare_pages" },
});

process.exit(result.status ?? 1);
