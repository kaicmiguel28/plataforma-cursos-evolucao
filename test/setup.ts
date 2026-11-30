import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { simularEndpointChaves } from "./acesso-teste";

await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
simularEndpointChaves();
