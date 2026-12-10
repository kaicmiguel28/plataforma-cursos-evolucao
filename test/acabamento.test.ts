import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { PRIVACIDADE } from "../src/config";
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

describe("material do cliente (dez/2026)", () => {
  it("home: seção A Evolução com o texto e as quatro áreas de atuação", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain("Estratégia e inovação para a educação municipal");
    expect(html).toContain("gestão pública educacional, planejamento estratégico e suporte técnico contínuo");
    expect(html).not.toContain("[Texto curto");
    const areas = html.match(/<ul class="sobre-areas"[^>]*>([\s\S]*?)<\/ul>/);
    expect(areas).not.toBeNull();
    const lista = areas?.[1] ?? "";
    expect(lista.match(/<li>/g)).toHaveLength(4);
    expect(lista).toContain("Gestão completa dos programas federais");
  });

  it("rodapé: e-mail e WhatsApp com link wa.me", async () => {
    await criarCurso({ slug: "c1" });
    for (const caminho of ["/", "/curso/c1", "/privacidade"]) {
      const html = await (await get(caminho)).text();
      expect(html).toContain('href="mailto:evolucao.consultoria.net@gmail.com"');
      expect(html).toContain('href="https://wa.me/5583987391777"');
      expect(html).toContain("(83) 98739-1777");
    }
  });

  it("logo do topo aponta para a versão de 160 px com as proporções novas", async () => {
    const html = await (await get("/")).text();
    expect(html).toContain('src="/img/marca/logo-evolucao-160.png"');
    expect(html).toMatch(/logo-evolucao-160\.png" alt="[^"]+" width="75" height="56"/);
    expect(html).toMatch(/logo-evolucao-160\.png" alt="Evolução" width="59" height="44"/);
  });
});

describe("dados da versão de lançamento", () => {
  it("política: canal de atendimento, contato e data da versão", async () => {
    const html = await (await get("/privacidade")).text();
    expect(html).toContain("feito pela KosMik Sistemas Educacionais, pelo e-mail contato@kosmikedu.com.br");
    expect(html).not.toMatch(/encarregado|Kaic/i);
    expect(html).toContain("contato@kosmikedu.com.br");
    expect(html).toContain("10 de dezembro de 2026");
    expect(html).toContain("30 dias após o fim do curso");
    expect(html).not.toContain("Texto provisório");
  });

  it("não publica a política como definitiva com campo em aberto", () => {
    const emAberto = Object.values(PRIVACIDADE).some((v) => typeof v === "string" && v.includes("["));
    expect(emAberto && !PRIVACIDADE.provisoria).toBe(false);
  });
});
