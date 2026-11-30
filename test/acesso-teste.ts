import { sign } from "hono/jwt";
import { vi } from "vitest";

/**
 * Simula o Cloudflare Access nos testes: um par de chaves RSA gerado aqui,
 * o endpoint de chaves públicas (fetch interceptado) e tokens assinados.
 * Os valores batem com os bindings definidos em vitest.config.ts.
 */
export const TEAM_DOMAIN = "https://equipe-teste.cloudflareaccess.com";
export const AUD = "aud-teste";
export const KID = "chave-teste-1";

const par = (await crypto.subtle.generateKey(
  { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
  true,
  ["sign", "verify"],
)) as CryptoKeyPair;

const jwkPrivada = { ...((await crypto.subtle.exportKey("jwk", par.privateKey)) as JsonWebKey), kid: KID, alg: "RS256" };
const jwkPublica = { ...((await crypto.subtle.exportKey("jwk", par.publicKey)) as JsonWebKey), kid: KID, alg: "RS256" };

export const URL_CHAVES = `${TEAM_DOMAIN}/cdn-cgi/access/certs`;

/** Intercepta só o endpoint de chaves do Access. */
export function simularEndpointChaves() {
  const original = globalThis.fetch;
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (entrada, init) => {
    const url = entrada instanceof Request ? entrada.url : String(entrada);
    if (url === URL_CHAVES) return Response.json({ keys: [jwkPublica] });
    return original(entrada, init);
  });
}

export async function tokenAcesso(extra: Record<string, unknown> = {}): Promise<string> {
  const agora = Math.floor(Date.now() / 1000);
  return sign(
    { iss: TEAM_DOMAIN, aud: [AUD], email: "admin@exemplo.com", iat: agora, exp: agora + 3600, ...extra },
    jwkPrivada as never,
    "RS256",
  );
}

/** Cabeçalho pronto para requisições ao /admin nos testes. */
export const ACESSO = { "Cf-Access-Jwt-Assertion": await tokenAcesso() };
