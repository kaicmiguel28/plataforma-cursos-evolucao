import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";

const ORIGEM = "http://localhost";
const DIA = 24 * 60 * 60 * 1000;

function isoEmDias(dias: number): string {
  return new Date(Date.now() + dias * DIA).toISOString();
}

async function criarCurso(opcoes: { slug: string; inicio?: number; fim?: number; vagas?: number | null; ativo?: number }) {
  const r = await env.DB.prepare(
    `INSERT INTO cursos (slug, titulo, carga_horaria, municipio, inicio_inscricoes, fim_inscricoes, vagas, ativo)
     VALUES (?, ?, 40, 'Município Teste', ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      opcoes.slug,
      `Curso ${opcoes.slug}`,
      isoEmDias(opcoes.inicio ?? -1),
      isoEmDias(opcoes.fim ?? 10),
      opcoes.vagas ?? null,
      opcoes.ativo ?? 1,
    )
    .first<{ id: number }>();
  return r!.id;
}

function dadosValidos(extra: Record<string, string> = {}): Record<string, string> {
  return {
    nome: "Maria da Silva",
    cpf: "529.982.247-25",
    email: "Maria@Exemplo.com",
    whatsapp: "(85) 98765-4321",
    escola: "EMEF Exemplo",
    funcao: "Professora",
    aceite_lgpd: "sim",
    ...extra,
  };
}

function enviar(slug: string, campos: Record<string, string>, origem = ORIGEM) {
  return app.request(
    `/curso/${slug}/inscricao`,
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: origem },
      body: new URLSearchParams(campos).toString(),
    },
    env,
  );
}

async function contarInscricoes(cursoId: number): Promise<number> {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM inscricoes WHERE curso_id = ?").bind(cursoId).first<{ n: number }>();
  return r!.n;
}

beforeEach(async () => {
  await env.DB.batch([env.DB.prepare("DELETE FROM inscricoes"), env.DB.prepare("DELETE FROM cursos")]);
});

describe("página do curso", () => {
  it("mostra o formulário quando as inscrições estão abertas", async () => {
    await criarCurso({ slug: "aberto" });
    const res = await app.request("/curso/aberto", {}, env);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("Curso aberto");
    expect(html).toContain('action="/curso/aberto/inscricao#inscricao"');
  });

  it("esconde o formulário antes da abertura e depois do encerramento", async () => {
    await criarCurso({ slug: "futuro", inicio: 5, fim: 10 });
    await criarCurso({ slug: "passado", inicio: -10, fim: -1 });

    const futuro = await (await app.request("/curso/futuro", {}, env)).text();
    expect(futuro).toContain("As inscrições abrem em");
    expect(futuro).not.toContain("<form");

    const passado = await (await app.request("/curso/passado", {}, env)).text();
    expect(passado).toContain("As inscrições foram encerradas");
    expect(passado).not.toContain("<form");
  });

  it("retorna 404 para curso inexistente ou inativo", async () => {
    await criarCurso({ slug: "inativo", ativo: 0 });
    expect((await app.request("/curso/nao-existe", {}, env)).status).toBe(404);
    expect((await app.request("/curso/inativo", {}, env)).status).toBe(404);
  });
});

describe("inscrição", () => {
  it("grava com CPF e WhatsApp só com números e e-mail minúsculo", async () => {
    const id = await criarCurso({ slug: "c1" });
    const res = await enviar("c1", dadosValidos());
    expect(res.status).toBe(201);
    const html = await res.text();
    expect(html).toContain("Inscrição confirmada");
    expect(html).toContain("***.982.247-**");

    const linha = await env.DB.prepare("SELECT * FROM inscricoes WHERE curso_id = ?").bind(id).first<Record<string, string>>();
    expect(linha).toMatchObject({
      cpf: "52998224725",
      whatsapp: "85987654321",
      email: "maria@exemplo.com",
      nome: "Maria da Silva",
    });
    expect(linha!.aceite_lgpd_em).toBeTruthy();
  });

  it("recusa CPF inválido e mantém os valores digitados", async () => {
    const id = await criarCurso({ slug: "c2" });
    const res = await enviar("c2", dadosValidos({ cpf: "529.982.247-24" }));
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("CPF inválido");
    expect(html).toContain('value="Maria da Silva"');
    expect(await contarInscricoes(id)).toBe(0);
  });

  it("exige o aceite da política de privacidade", async () => {
    const id = await criarCurso({ slug: "c3" });
    const campos = dadosValidos();
    delete campos.aceite_lgpd;
    const res = await enviar("c3", campos);
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("aceitar a política de privacidade");
    expect(await contarInscricoes(id)).toBe(0);
  });

  it("não permite o mesmo CPF duas vezes no mesmo curso", async () => {
    const id = await criarCurso({ slug: "c4" });
    expect((await enviar("c4", dadosValidos())).status).toBe(201);
    const res = await enviar("c4", dadosValidos({ cpf: "52998224725", nome: "Outra Pessoa" }));
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("já está inscrito neste curso");
    expect(await contarInscricoes(id)).toBe(1);
  });

  it("permite o mesmo CPF em cursos diferentes", async () => {
    await criarCurso({ slug: "c5a" });
    await criarCurso({ slug: "c5b" });
    expect((await enviar("c5a", dadosValidos())).status).toBe(201);
    expect((await enviar("c5b", dadosValidos())).status).toBe(201);
  });

  it("banco também barra duplicidade (constraint UNIQUE)", async () => {
    const id = await criarCurso({ slug: "c6" });
    const inserir = () =>
      env.DB.prepare(
        `INSERT INTO inscricoes (curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em)
         VALUES (?, 'A B', '52998224725', 'a@b.com', '85987654321', 'E', 'F', 'x', 'x')`,
      )
        .bind(id)
        .run();
    await inserir();
    await expect(inserir()).rejects.toThrow(/UNIQUE/);
  });

  it("recusa inscrição fora do prazo mesmo enviando o POST direto", async () => {
    const id = await criarCurso({ slug: "c7", inicio: -10, fim: -1 });
    const res = await enviar("c7", dadosValidos());
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("encerradas");
    expect(await contarInscricoes(id)).toBe(0);
  });

  it("respeita o limite de vagas, inclusive com envios simultâneos", async () => {
    const id = await criarCurso({ slug: "c8", vagas: 2 });
    const cpfs = ["529.982.247-25", "111.444.777-35", "123.456.789-09", "935.411.347-80"];
    const respostas = await Promise.all(cpfs.map((cpf) => enviar("c8", dadosValidos({ cpf }))));
    const status = respostas.map((r) => r.status).sort();
    expect(status).toEqual([201, 201, 409, 409]);
    expect(await contarInscricoes(id)).toBe(2);

    const pagina = await (await app.request("/curso/c8", {}, env)).text();
    expect(pagina).toContain("vagas deste curso estão esgotadas");
  });

  it("ignora envios com o campo honeypot preenchido", async () => {
    const id = await criarCurso({ slug: "c9" });
    const res = await enviar("c9", dadosValidos({ site: "http://spam" }));
    expect(res.status).toBe(200);
    expect(await contarInscricoes(id)).toBe(0);
  });

  it("recusa POST vindo de outro site (CSRF)", async () => {
    const id = await criarCurso({ slug: "c10" });
    const res = await enviar("c10", dadosValidos(), "https://site-malicioso.example");
    expect(res.status).toBe(403);
    expect(await contarInscricoes(id)).toBe(0);
  });

  it("escapa HTML digitado pelo usuário", async () => {
    await criarCurso({ slug: "c11" });
    const res = await enviar("c11", dadosValidos({ nome: "<script>alert(1)</script> Silva" }));
    const html = await res.text();
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("painel /admin", () => {
  it("fica fechado em produção sem o cabeçalho do Cloudflare Access", async () => {
    const res = await app.request("/admin", {}, env);
    expect(res.status).toBe(403);
  });

  it("abre com o cabeçalho do Access e não expõe na rota pública", async () => {
    const res = await app.request("/admin", { headers: { "Cf-Access-Jwt-Assertion": "x" } }, env);
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("cria e edita curso, convertendo o horário de Fortaleza para UTC", async () => {
    const envDev = { ...env, AMBIENTE: "desenvolvimento" };
    const form = {
      titulo: "Curso Novo",
      slug: "curso-novo",
      descricao: "Linha 1\nLinha 2",
      programacao: "Módulo 1\nMódulo 2",
      carga_horaria: "40",
      municipio: "Município X",
      inicio_inscricoes: "2027-01-10T08:00",
      fim_inscricoes: "2027-01-31T23:59",
      data_inicio_curso: "2027-02-05",
      data_fim_curso: "2027-03-05",
      vagas: "",
      regra_certificado: "concluinte_marcado",
      tipo_avaliacao: "papel",
      ativo: "1",
    };
    const post = (path: string, campos: Record<string, string>) =>
      app.request(
        path,
        {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM },
          body: new URLSearchParams(campos).toString(),
        },
        envDev,
      );

    const criado = await post("/admin/cursos", form);
    expect(criado.status).toBe(303);

    const curso = await env.DB.prepare("SELECT * FROM cursos WHERE slug = 'curso-novo'").first<Record<string, unknown>>();
    expect(curso).toMatchObject({
      inicio_inscricoes: "2027-01-10T11:00:00.000Z",
      fim_inscricoes: "2027-02-01T02:59:00.000Z",
      vagas: null,
      regra_certificado: "concluinte_marcado",
      tipo_avaliacao: "papel",
      ativo: 1,
    });

    // slug duplicado
    const dup = await post("/admin/cursos", form);
    expect(dup.status).toBe(422);
    expect(await dup.text()).toContain("Já existe um curso com este endereço");

    // edição com fim antes do início
    const invalido = await post(`/admin/cursos/${curso!.id}`, { ...form, fim_inscricoes: "2027-01-01T00:00" });
    expect(invalido.status).toBe(422);
    expect(await invalido.text()).toContain("O encerramento deve ser depois da abertura");

    const editado = await post(`/admin/cursos/${curso!.id}`, { ...form, vagas: "30", ativo: "" });
    expect(editado.status).toBe(303);
    const depois = await env.DB.prepare("SELECT vagas, ativo FROM cursos WHERE id = ?").bind(curso!.id).first();
    expect(depois).toEqual({ vagas: 30, ativo: 0 });
  });
});
