// Apaga o D1 local, reaplica as migrations e carrega o seed.
// Uso: npm run db:resetar
import { rmSync } from "node:fs";
import { execSync } from "node:child_process";

rmSync(".wrangler/state/v3/d1", { recursive: true, force: true });
execSync("npx wrangler d1 migrations apply DB --local", { stdio: "inherit" });
execSync("npx wrangler d1 execute DB --local --file=seeds/dev.sql", { stdio: "inherit" });
