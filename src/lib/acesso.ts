import { verifyWithJwks } from "hono/jwt";

/**
 * Validação do token do Cloudflare Access (cabeçalho Cf-Access-Jwt-Assertion).
 *
 * O Access fica na frente de /admin e só deixa passar quem fez login. Mesmo
 * assim, o Worker confere a ASSINATURA do token com as chaves públicas da
 * equipe, o emissor (iss) e a aplicação (aud). Assim, uma requisição que
 * chegue ao Worker sem passar pelo Access (ou com cabeçalho forjado) é
 * recusada.
 *
 * Configuração (wrangler.jsonc → vars):
 *   ACCESS_TEAM_DOMAIN = https://<equipe>.cloudflareaccess.com
 *   ACCESS_AUD         = "Application Audience (AUD) Tag" da aplicação no Access
 * Sem essas variáveis, o painel fica fechado (falha segura).
 */

type Jwk = Record<string, unknown> & { kid?: string };

const CACHE_MS = 60 * 60 * 1000;
let cache: { url: string; chaves: Jwk[]; expira: number } | null = null;

async function chavesPublicas(url: string, forcar = false): Promise<Jwk[]> {
  if (!forcar && cache && cache.url === url && cache.expira > Date.now()) return cache.chaves;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao buscar chaves do Access: HTTP ${res.status}`);
  const { keys } = (await res.json()) as { keys: Jwk[] };
  cache = { url, chaves: keys, expira: Date.now() + CACHE_MS };
  return keys;
}

/** Para testes. */
export function limparCacheChaves(): void {
  cache = null;
}

export type ConfigAcesso = { teamDomain?: string; aud?: string };

export type ResultadoAcesso = { ok: true; email?: string } | { ok: false; motivo: string };

/**
 * Senha provisória do painel (HTTP Basic, usuário "admin"), usada só enquanto
 * o Cloudflare Access não estiver configurado. A senha fica no segredo
 * ADMIN_SENHA (wrangler secret put ADMIN_SENHA); com menos de 20 caracteres é
 * ignorada e o painel continua fechado.
 */
export const USUARIO_ADMIN = "admin";
export const TAMANHO_MINIMO_SENHA = 20;

export function senhaProvisoriaAtiva(senha: string | undefined): senha is string {
  return typeof senha === "string" && senha.length >= TAMANHO_MINIMO_SENHA;
}

/** "sem" = não mandou credenciais; "errada" = mandou e não confere. */
export async function conferirSenhaBasica(
  cabecalho: string | undefined,
  senha: string,
): Promise<"ok" | "sem" | "errada"> {
  const m = cabecalho?.match(/^Basic\s+([A-Za-z0-9+/=]+)\s*$/i);
  if (!m) return "sem";
  let decodificado: string;
  try {
    decodificado = new TextDecoder().decode(Uint8Array.from(atob(m[1]!), (ch) => ch.charCodeAt(0)));
  } catch {
    return "errada";
  }
  const esperado = `${USUARIO_ADMIN}:${senha}`;
  // Compara os hashes em tempo constante (não revela quantos caracteres batem).
  const hash = async (t: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  const [a, b] = await Promise.all([hash(decodificado), hash(esperado)]);
  return crypto.subtle.timingSafeEqual(a, b) ? "ok" : "errada";
}

export async function validarTokenAcesso(token: string | undefined, config: ConfigAcesso): Promise<ResultadoAcesso> {
  const teamDomain = config.teamDomain?.replace(/\/+$/, "");
  if (!teamDomain || !config.aud) return { ok: false, motivo: "Access não configurado (ACCESS_TEAM_DOMAIN/ACCESS_AUD)" };
  if (!token) return { ok: false, motivo: "sem token" };

  const url = `${teamDomain}/cdn-cgi/access/certs`;
  const verificar = (keys: Jwk[]) =>
    verifyWithJwks(token, {
      keys: keys as never,
      allowedAlgorithms: ["RS256"],
      verification: { iss: teamDomain, aud: config.aud },
    });

  try {
    let payload;
    try {
      payload = await verificar(await chavesPublicas(url));
    } catch (e) {
      // As chaves do Access são rotacionadas: se o "kid" não estiver no
      // cache, busca de novo uma vez antes de recusar.
      if (!(e instanceof Error && /kid|key/i.test(e.message))) throw e;
      payload = await verificar(await chavesPublicas(url, true));
    }
    return { ok: true, email: typeof payload.email === "string" ? payload.email : undefined };
  } catch (e) {
    return { ok: false, motivo: e instanceof Error ? e.message : String(e) };
  }
}
