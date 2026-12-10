import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { diasAteEncerrar, formatarDiaMes, formatarHora, textoPrazo } from "../src/lib/datas";
import { criarCurso, garantirMunicipio, limparBanco } from "./util";

describe("prazo das inscrições (fuso de Fortaleza)", () => {
  const agora = "2026-12-01T15:00:00.000Z"; // 12h em Fortaleza, dia 01/12

  it("conta dias de calendário em Fortaleza", () => {
    expect(diasAteEncerrar("2026-12-01T23:00:00.000Z", agora)).toBe(0); // 20h do mesmo dia
    expect(diasAteEncerrar("2026-12-02T02:59:00.000Z", agora)).toBe(0); // 23h59 do dia 01 em Fortaleza
    expect(diasAteEncerrar("2026-12-02T03:30:00.000Z", agora)).toBe(1); // 00h30 do dia 02
    expect(diasAteEncerrar("2026-12-05T02:59:00.000Z", agora)).toBe(3);
  });

  it("encerramento à meia-noite conta como o fim do dia anterior", () => {
    // 2026-12-03T00:00 em Fortaleza = 03:00 UTC: fecha na virada do dia 02 → 1 dia.
    expect(diasAteEncerrar("2026-12-03T03:00:00.000Z", agora)).toBe(1);
  });

  it("texto do selo só até 5 dias", () => {
    expect(textoPrazo("2026-12-02T02:59:00.000Z", agora)).toBe("Encerra hoje");
    expect(textoPrazo("2026-12-03T02:59:00.000Z", agora)).toBe("Encerra amanhã");
    expect(textoPrazo("2026-12-05T02:59:00.000Z", agora)).toBe("Encerra em 3 dias");
    expect(textoPrazo("2026-12-07T02:59:00.000Z", agora)).toBe("Encerra em 5 dias");
    expect(textoPrazo("2026-12-08T02:59:00.000Z", agora)).toBeNull();
    expect(textoPrazo("2026-11-30T02:59:00.000Z", agora)).toBeNull(); // já encerrou
  });

  it("formata dia/mês e hora locais", () => {
    expect(formatarDiaMes("2027-01-01T02:59:00.000Z")).toBe("31/12");
    expect(formatarHora("2027-01-01T02:59:00.000Z")).toBe("23h59");
  });
});

describe("home", () => {
  let gurjao = 0;
  let mae = 0;

  async function curso(slug: string, municipio: number, opcoes: { inicio?: number; fim?: number; vagas?: number } = {}) {
    const id = await criarCurso({ slug, ...opcoes });
    await env.DB.prepare("UPDATE cursos SET municipio_id = ? WHERE id = ?").bind(municipio, id).run();
    return id;
  }

  beforeEach(async () => {
    await limparBanco();
    gurjao = await garantirMunicipio("Gurjão", "gurjao");
    mae = await garantirMunicipio("Mãe d'Água", "mae-dagua");
  });

  const home = async (q = "") => (await app.request(`/${q}`, {}, env)).text();

  it("mostra abertos, separa os em breve e esconde os encerrados", async () => {
    await curso("aberto", gurjao, { fim: 20 });
    await curso("futuro", gurjao, { inicio: 5, fim: 30 });
    await curso("passado", mae, { inicio: -30, fim: -1 });

    const html = await home();
    expect(html).toContain('href="/curso/aberto"');
    expect(html).toContain("Em breve");
    expect(html).toContain('href="/curso/futuro"');
    expect(html).toContain("Inscrições abrem em");
    expect(html).not.toContain('href="/curso/passado"');
    // Município só com curso encerrado não aparece no filtro.
    expect(html).not.toContain("mae-dagua");
  });

  it("selo de prazo quando faltam poucos dias e selo de esgotado", async () => {
    await curso("quase", gurjao, { fim: 3 });
    await curso("longe", gurjao, { fim: 20 });
    const lotado = await curso("lotado", mae, { fim: 20, vagas: 1 });
    await env.DB.prepare(
      `INSERT INTO inscricoes (curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em)
       VALUES (?, 'A B', '52998224725', 'a@b.com', '85987654321', 'E', 'F', 'x', 'x')`,
    )
      .bind(lotado)
      .run();

    const html = await home();
    expect(html).toContain("Encerra em 3 dias");
    expect(html.match(/etiqueta-prazo/g)).toHaveLength(1);
    expect(html).toContain("Vagas esgotadas");
  });

  it("chips de município com links e o ativo marcado", async () => {
    await curso("a", gurjao);
    await curso("b", mae);
    const html = await home("?municipio=gurjao");
    expect(html).toContain('href="/?municipio=gurjao#cursos" class="chip" aria-current="true"');
    expect(html).toContain('href="/?municipio=mae-dagua#cursos" class="chip"');
    expect(html).toContain('<a href="/#cursos" class="chip">Todos</a>');
    expect(html).toContain("Cursos em Gurjão");
    expect(html).not.toContain('href="/curso/b"');
  });

  it("formulário de município funciona sem JavaScript (GET)", async () => {
    await curso("a", gurjao);
    await curso("b", mae);
    const html = await home();
    expect(html).toMatch(/<form method="get" action="\/#cursos" class="busca-municipio/);
    expect(html).toContain('<select name="municipio">');
  });

  it("formulários de certificado: CPF por POST (fora da URL) e código por GET", async () => {
    const html = await home();
    expect(html).toMatch(/<form method="post" action="\/certificados"/);
    expect(html).toMatch(/<form method="get" action="\/validar"/);
  });

  it("usa fontes e CSS próprios e nada inline (CSP)", async () => {
    await curso("a", gurjao, { fim: 2 });
    const html = await home();
    expect(html).toContain('href="/css/site.css"');
    expect(html).toContain('href="/fonts/sora-latin-800-normal.woff2"');
    expect(html).not.toMatch(/\sstyle=/);
    expect(html).not.toMatch(/\son[a-z]+=/);
    expect(html).not.toContain("fonts.googleapis.com");
  });

  it("fotos com versões responsivas", async () => {
    const html = await home();
    expect(html).toContain('srcset="/img/fotos/turma-800.webp 800w, /img/fotos/turma-1600.webp 1600w"');
  });

  describe("foco no certificado", () => {
    const liberar = (id: number) =>
      env.DB.prepare("UPDATE cursos SET certificados_liberados_em = ? WHERE id = ?").bind(new Date().toISOString(), id).run();

    it("sem curso aberto nem em breve, o topo pede o CPF do curso concluído", async () => {
      await liberar(await curso("concluido", gurjao, { inicio: -30, fim: -1 }));
      const html = await home();
      expect(html).toContain("Baixe aqui o seu <em>certificado</em>");
      expect(html).toMatch(/<form method="post" action="\/curso\/concluido\/certificado" class="busca-municipio busca-cpf/);
      expect(html).toContain('href="/curso/concluido"');
      expect(html).not.toContain("Inscrições abertas");
    });

    it("com mais de um curso concluído, busca em todos", async () => {
      await liberar(await curso("c1", gurjao, { inicio: -30, fim: -1 }));
      await liberar(await curso("c2", mae, { inicio: -30, fim: -1 }));
      expect(await home()).toMatch(/action="\/certificados" class="busca-municipio busca-cpf/);
    });

    it("volta ao topo normal quando há curso aberto ou em breve, e sem certificado liberado", async () => {
      const id = await curso("concluido", gurjao, { inicio: -30, fim: -1 });
      expect(await home()).not.toContain("busca-cpf");
      await liberar(id);
      await curso("futuro", mae, { inicio: 5, fim: 30 });
      const html = await home();
      expect(html).not.toContain("busca-cpf");
      expect(html).toContain("<em>transforma</em>");
    });
  });

  it("sem cursos abertos mostra aviso", async () => {
    await curso("futuro", gurjao, { inicio: 3, fim: 30 });
    const html = await home();
    expect(html).toContain("Nenhum curso com inscrições abertas no momento.");
    expect(html).toContain("Veja abaixo os que abrem em breve.");
  });
});

describe("cabeçalho e rodapé do site", () => {
  it("menu do celular sem JavaScript e links do rodapé", async () => {
    const html = await (await app.request("/", {}, env)).text();
    expect(html).toContain('<details class="nav-movel">');
    expect(html).toContain('href="/privacidade"');
    expect(html).toContain("Desenvolvido por KosMik Sistemas Educacionais");
    expect(html).toContain("evolucao.consultoria.net@gmail.com");
  });
});
