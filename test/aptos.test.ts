import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { criarCurso, garantirMunicipio, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";

function get(path: string) {
  return app.request(path, { headers: ACESSO }, env);
}

function post(path: string, corpo: URLSearchParams) {
  return app.request(
    path,
    {
      method: "POST",
      headers: { ...ACESSO, "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM },
      body: corpo.toString(),
    },
    env,
  );
}

function formCurso(extra: Record<string, string> = {}) {
  return new URLSearchParams({
    titulo: "Curso Aptos",
    slug: "curso-aptos",
    descricao: "",
    modulo_tema: "Módulo único",
    modulo_horas: "40",
    carga_horaria: "40",
    municipio_id: String(municipioId),
    inicio_inscricoes: "2027-01-10T08:00",
    fim_inscricoes: "2027-01-31T23:59",
    data_inicio_curso: "",
    data_fim_curso: "",
    vagas: "",
    ativo: "1",
    ...extra,
  });
}

async function cursoNoBanco(slug: string) {
  return env.DB.prepare("SELECT * FROM cursos WHERE slug = ?").bind(slug).first<Record<string, unknown>>();
}

async function definirRegra(id: number, regra: string, tipo: string | null = null) {
  await env.DB.prepare("UPDATE cursos SET regra_certificado = ?, tipo_avaliacao = ? WHERE id = ?")
    .bind(regra, tipo, id)
    .run();
}

async function aptos(cursoId: number): Promise<number[]> {
  const r = await env.DB.prepare(
    `SELECT c.inscricao_id FROM conclusoes c JOIN inscricoes i ON i.id = c.inscricao_id
     WHERE i.curso_id = ? AND c.concluinte = 1 ORDER BY c.inscricao_id`,
  )
    .bind(cursoId)
    .all<{ inscricao_id: number }>();
  return r.results.map((x) => x.inscricao_id);
}

let municipioId = 0;

beforeEach(async () => {
  await limparBanco();
  municipioId = await garantirMunicipio("Gurjão", "gurjao");
});

describe("formulário do curso", () => {
  it("não oferece mais regra nem tipo de avaliação", async () => {
    const html = await (await get("/admin/cursos/novo")).text();
    expect(html).not.toContain('name="regra_certificado"');
    expect(html).not.toContain('name="tipo_avaliacao"');
    expect(html).toContain("marcado como <strong>apto</strong>");
  });

  it("curso novo nasce com a regra de aptos, mesmo se outra regra for enviada", async () => {
    const res = await post(
      "/admin/cursos",
      formCurso({ regra_certificado: "todos_inscritos", tipo_avaliacao: "online" }),
    );
    expect(res.status).toBe(303);
    expect(await cursoNoBanco("curso-aptos")).toMatchObject({
      regra_certificado: "concluinte_marcado",
      tipo_avaliacao: null,
    });
  });

  it("curso antigo: avisa na edição e converte ao salvar, preservando tipo_avaliacao", async () => {
    const id = await criarCurso({ slug: "antigo" });
    await definirRegra(id, "todos_inscritos", "papel");

    const html = await (await get(`/admin/cursos/${id}/editar`)).text();
    expect(html).toContain("regra antiga “Todos os inscritos”");

    const res = await post(`/admin/cursos/${id}`, formCurso({ slug: "antigo" }));
    expect(res.status).toBe(303);
    expect(await cursoNoBanco("antigo")).toMatchObject({
      regra_certificado: "concluinte_marcado",
      tipo_avaliacao: "papel",
    });

    const depois = await (await get(`/admin/cursos/${id}/editar`)).text();
    expect(depois).not.toContain("regra antiga");
  });

  it("curso antigo continua funcionando até ser editado", async () => {
    const id = await criarCurso({ slug: "legado" });
    await definirRegra(id, "todos_inscritos");
    await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await post(`/admin/cursos/${id}/certificados/liberar`, new URLSearchParams({ confirmar: "sim" }));
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM certificados").first<{ n: number }>();
    expect(n!.n).toBe(1);
  });
});

describe("lista de inscritos", () => {
  async function cursoComTres() {
    const id = await criarCurso({ slug: "lista" });
    const ana = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    const bruno = await inserirInscricao(id, { nome: "Bruno Lima", cpf: "11144477735" });
    const carla = await inserirInscricao(id, { nome: "Carla Dias", cpf: "12345678909" });
    await definirRegra(id, "concluinte_marcado");
    return { id, ana, bruno, carla };
  }

  it("mostra coluna, botões, contador e o script dos aptos", async () => {
    const { id, ana } = await cursoComTres();
    await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, 'x')")
      .bind(ana)
      .run();

    const html = await (await get(`/admin/cursos/${id}/inscritos`)).text();
    expect(html).toContain("Apto ao certificado");
    expect(html).toContain("Salvar aptos");
    expect(html).toContain('data-aptos="marcar"');
    expect(html).toContain('data-aptos="desmarcar"');
    expect(html).toContain('src="/js/aptos.js"');
    expect(html).toContain("3 inscritos · 1 apto · 0 certificados emitidos");
    expect(html).toContain("Ana Souza está apto ao certificado");
    expect(html).not.toContain("Concluinte");
    // Sem nada inline (CSP): nenhum onclick.
    expect(html).not.toMatch(/\son[a-z]+=/);
  });

  it("o contador é do curso inteiro, mesmo com busca", async () => {
    const { id } = await cursoComTres();
    const html = await (await get(`/admin/cursos/${id}/inscritos?q=ana`)).text();
    expect(html).toContain("3 inscritos · 0 aptos · 0 certificados emitidos");
    expect(html).toContain("Afeta só o inscrito da busca.");
  });

  it("salvar aptos com busca só altera quem estava visível", async () => {
    const { id, ana, bruno, carla } = await cursoComTres();

    const tudo = new URLSearchParams();
    for (const i of [ana, bruno, carla]) tudo.append("ids", String(i));
    tudo.append("apto", String(ana));
    tudo.append("apto", String(carla));
    const res = await post(`/admin/cursos/${id}/aptos`, tudo);
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/admin/cursos/${id}/inscritos?ok=aptos#inscritos`);
    expect(await aptos(id)).toEqual([ana, carla]);

    // Busca mostrou só o Bruno: marca ele, sem desmarcar Ana e Carla.
    const busca = new URLSearchParams({ busca: "bruno" });
    busca.append("ids", String(bruno));
    busca.append("apto", String(bruno));
    const res2 = await post(`/admin/cursos/${id}/aptos`, busca);
    expect(res2.headers.get("Location")).toBe(`/admin/cursos/${id}/inscritos?ok=aptos&q=bruno#inscritos`);
    expect(await aptos(id)).toEqual([ana, bruno, carla]);

    const html = await (await get(`/admin/cursos/${id}/inscritos?ok=aptos`)).text();
    expect(html).toContain("Aptos salvos.");
    expect(html).toContain("3 inscritos · 3 aptos");
  });

  it("não marca inscrição de outro curso", async () => {
    const { id } = await cursoComTres();
    const outro = await criarCurso({ slug: "outro" });
    const intruso = await inserirInscricao(outro, { nome: "Intruso", cpf: "52998224725" });
    const corpo = new URLSearchParams({ ids: String(intruso), apto: String(intruso) });
    await post(`/admin/cursos/${id}/aptos`, corpo);
    expect(await aptos(outro)).toEqual([]);
  });

  it("curso com regra antiga mostra o aviso em vez da coluna", async () => {
    const id = await criarCurso({ slug: "antigo" });
    await definirRegra(id, "todos_inscritos");
    await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    const html = await (await get(`/admin/cursos/${id}/inscritos`)).text();
    expect(html).toContain("regra antiga “Todos os inscritos”");
    expect(html).toContain(`href="/admin/cursos/${id}/editar"`);
    expect(html).not.toContain("Apto ao certificado");
    expect(html).not.toContain("aptos.js");
    expect(html).toContain("1 inscrito · 0 certificados emitidos");
  });
});
