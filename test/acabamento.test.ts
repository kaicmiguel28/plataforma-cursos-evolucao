import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { criarCurso, limparBanco } from "./util";

const get = (path: string, headers: Record<string, string> = {}) => app.request(`http://localhost${path}`, { headers }, env);

beforeEach(limparBanco);

describe("ícone do site", () => {
  it("aparece no site público e no painel", async () => {
    await criarCurso({ slug: "c1" });
    for (const html of [
      await (await get("/")).text(),
      await (await get("/curso/c1")).text(),
      await (await get("/privacidade")).text(),
      await (await get("/admin", ACESSO)).text(),
    ]) {
      expect(html).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml"/>');
      expect(html).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png"/>');
    }
  });
});

describe("prévia ao compartilhar o link", () => {
  it("home: título, descrição, endereço e imagem padrão absolutos", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain('<meta property="og:title" content="Cursos de formação"/>');
    expect(html).toContain('<meta property="og:url" content="http://localhost/"/>');
    expect(html).toContain('<meta property="og:image" content="http://localhost/img/compartilhar.jpg"/>');
    expect(html).toContain('<meta property="og:locale" content="pt_BR"/>');
  });

  it("curso: título do curso e capa própria quando houver", async () => {
    const id = await criarCurso({ slug: "c1" });
    let html = await (await get("/curso/c1")).text();
    expect(html).toContain('<meta property="og:title" content="Curso c1"/>');
    expect(html).toContain('<meta property="og:url" content="http://localhost/curso/c1"/>');
    expect(html).toContain('<meta property="og:image" content="http://localhost/img/compartilhar.jpg"/>');
    // Sem descrição cadastrada: resumo com município e carga horária.
    expect(html).toContain('<meta property="og:description" content="Curso de formação para Município Teste-PB, com 40 horas."/>');

    const chave = "a".repeat(64) + ".png";
    await env.DB.prepare("INSERT INTO arquivos (chave, tipo, tamanho, dados, criado_em) VALUES (?, 'image/png', 1, x'00', ?)")
      .bind(chave, new Date().toISOString())
      .run();
    await env.DB.prepare("UPDATE cursos SET capa_chave = ? WHERE id = ?").bind(chave, id).run();
    html = await (await get("/curso/c1")).text();
    expect(html).toContain(`<meta property="og:image" content="http://localhost/arquivos/${chave}"/>`);
  });

  it("páginas com dados pessoais não ganham prévia", async () => {
    expect(await (await get("/validar")).text()).not.toContain("og:title");
  });
});

describe("política de privacidade", () => {
  it("explica o certificado gerado no navegador e não cita serviço de e-mail", async () => {
    const html = await (await get("/privacidade")).text();
    expect(html).toContain("Certificados e validação");
    expect(html).toContain("O arquivo PDF é montado no seu próprio navegador");
    expect(html).not.toContain("Resend");
  });
});
