import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig(async () => {
  const migrations = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          // Testes rodam como produção por padrão (admin fechado sem Access).
          bindings: {
            TEST_MIGRATIONS: migrations,
            AMBIENTE: "producao",
            // Mesmos valores de test/acesso-teste.ts.
            ACCESS_TEAM_DOMAIN: "https://equipe-teste.cloudflareaccess.com",
            ACCESS_AUD: "aud-teste",
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.ts"],
    },
  };
});
