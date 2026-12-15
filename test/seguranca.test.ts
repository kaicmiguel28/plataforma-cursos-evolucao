import { env } from "cloudflare:workers";
import { sign } from "hono/jwt";
import { describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO, AUD, KID, TEAM_DOMAIN, tokenAcesso } from "./acesso-teste";
import { ateBloquear } from "./util";

const painel = (headers: Record<string, string> = {}, ambiente: Partial<typeof env> = {}) =>
  app.request("/admin", { headers }, { ...env, ...ambiente });

const comToken = (token: string) => ({ "Cf-Access-Jwt-Assertion": token });

describe("painel protegido pelo Cloudflare Access", () => {
  it("aceita token válido assinado pela equipe", async () => {
    expect((await painel(ACESSO)).status).toBe(200);
  });

  it("recusa sem token ou com token forjado", async () => {
    expect((await painel()).status).toBe(403);
    expect((await painel(comToken("x"))).status).toBe(403);
    expect((await painel(comToken("a.b.c"))).status).toBe(403);
  });

  it("recusa token de outra aplicação (aud) ou outra equipe (iss)", async () => {
    expect((await painel(comToken(await tokenAcesso({ aud: ["outra-aplicacao"] })))).status).toBe(403);
    expect((await painel(comToken(await tokenAcesso({ iss: "https://outra.cloudflareaccess.com" })))).status).toBe(403);
  });

  it("recusa token expirado", async () => {
    const passado = Math.floor(Date.now() / 1000) - 7200;
    expect((await painel(comToken(await tokenAcesso({ iat: passado, exp: passado + 60 })))).status).toBe(403);
  });

  it("recusa token assinado por outra chave com o mesmo kid", async () => {
    const outra = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const jwk = { ...((await crypto.subtle.exportKey("jwk", outra.privateKey)) as JsonWebKey), kid: KID, alg: "RS256" };
    const agora = Math.floor(Date.now() / 1000);
    const token = await sign({ iss: TEAM_DOMAIN, aud: [AUD], iat: agora, exp: agora + 3600 }, jwk as never, "RS256");
    expect((await painel(comToken(token))).status).toBe(403);
  });

  it("falha fechado se o Access não estiver configurado", async () => {
    expect((await painel(ACESSO, { ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "" })).status).toBe(403);
  });

  it("em desenvolvimento local dispensa o token", async () => {
    expect((await painel({}, { AMBIENTE: "desenvolvimento" })).status).toBe(200);
  });
});

describe("senha provisória do painel (sem Access)", () => {
  const SENHA = "uma-senha-provisoria-bem-longa-123";
  const SEM_ACCESS = { ACCESS_TEAM_DOMAIN: "", ACCESS_AUD: "", ADMIN_SENHA: SENHA };
  const basico = (usuario: string, senha: string) => ({ Authorization: `Basic ${btoa(`${usuario}:${senha}`)}` });
  const pedir = (url: string, headers: Record<string, string> = {}, ambiente: Record<string, unknown> = SEM_ACCESS) =>
    app.request(url, { headers }, { ...env, ...ambiente });
  const HTTPS = "https://evolucaoconsultoria.abc.br/admin";

  it("aceita usuário e senha certos", async () => {
    expect((await pedir(HTTPS, basico("admin", SENHA))).status).toBe(200);
  });

  it("pede a senha (401 com WWW-Authenticate) e recusa senha ou usuário errados", async () => {
    const sem = await pedir(HTTPS);
    expect(sem.status).toBe(401);
    expect(sem.headers.get("WWW-Authenticate")).toContain("Basic");
    expect((await pedir(HTTPS, basico("admin", "errada"))).status).toBe(401);
    expect((await pedir(HTTPS, basico("outro", SENHA))).status).toBe(401);
    expect((await pedir(HTTPS, { Authorization: "Basic !!!" })).status).toBe(401);
  });

  it("manda http para https antes de pedir a senha", async () => {
    const r = await pedir("http://evolucaoconsultoria.abc.br/admin?x=1", basico("admin", SENHA));
    expect(r.status).toBe(301);
    expect(r.headers.get("Location")).toBe("https://evolucaoconsultoria.abc.br/admin?x=1");
  });

  it("ignora senha curta demais (painel continua fechado)", async () => {
    const r = await pedir(HTTPS, basico("admin", "curta"), { ...SEM_ACCESS, ADMIN_SENHA: "curta" });
    expect(r.status).toBe(403);
  });

  it("com o Access configurado a senha deixa de valer", async () => {
    expect((await pedir(HTTPS, basico("admin", SENHA), { ADMIN_SENHA: SENHA })).status).toBe(403);
    expect((await pedir(HTTPS, ACESSO, { ADMIN_SENHA: SENHA })).status).toBe(200);
  });

  it("bloqueia excesso de senhas erradas do mesmo IP", async () => {
    const tentar = () => pedir(HTTPS, { ...basico("admin", "errada"), "CF-Connecting-IP": "203.0.113.77" });
    const { resposta } = await ateBloquear(tentar);
    expect(resposta.status).toBe(429);
  });
});

describe("limite de tentativas", () => {
  it("bloqueia excesso de consultas do mesmo IP com 429", async () => {
    const consultar = (ip: string) =>
      app.request("/validar/ABCD-1234-WXYZ", { headers: { "CF-Connecting-IP": ip } }, env);

    const { tentativas, resposta } = await ateBloquear(() => consultar("203.0.113.10"));
    expect(resposta.status).toBe(429);
    expect(tentativas).toBeGreaterThan(30); // as 30 primeiras passam

    const bloqueado = await consultar("203.0.113.10");
    expect(bloqueado.headers.get("Retry-After")).toBe("60");
    expect(await bloqueado.text()).toContain("Muitas tentativas");

    // Outro IP não é afetado.
    expect((await consultar("203.0.113.20")).status).toBe(404);
  });

  it("conta separadamente cada tipo de ação", async () => {
    const ip = "203.0.113.30";
    for (let i = 0; i < 31; i++) {
      await app.request("/validar/ABCD-1234-WXYZ", { headers: { "CF-Connecting-IP": ip } }, env);
    }
    const inscricao = await app.request(
      "/curso/nao-existe/inscricao",
      {
        method: "POST",
        headers: { "CF-Connecting-IP": ip, Origin: "http://localhost", "Content-Type": "application/x-www-form-urlencoded" },
        body: "",
      },
      env,
    );
    expect(inscricao.status).toBe(404); // passou do limitador (curso não existe)
  });
});
