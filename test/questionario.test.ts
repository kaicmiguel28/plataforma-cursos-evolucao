import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { lerListaCursistas, nomeProprio } from "../src/lib/importacao";
import { QUESTIONARIOS, validarRespostas } from "../src/questionarios";
import { ACESSO } from "./acesso-teste";
import { criarCurso, dadosDoCertificado, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";
const Q = QUESTIONARIOS["satisfacao-apoio-escolar"]!;

const get = (path: string) => app.request(`${ORIGEM}${path}`, { headers: ACESSO }, env);
const post = (path: string, corpo: Record<string, string>, admin = false) =>
  app.request(
    `${ORIGEM}${path}`,
    {
      method: "POST",
      headers: { ...(admin ? ACESSO : {}), "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM },
      body: new URLSearchParams(corpo).toString(),
    },
    env,
  );

/** Todas as perguntas respondidas com a primeira opção. */
const RESPOSTAS = Object.fromEntries(Q.perguntas.map((p) => [`p_${p.id}`, p.opcoes[0]!.id]));

const CPF_APTO = "11144477735";
const CPF_OUTRO = "86288366757";

async function cursoComQuestionario(): Promise<number> {
  const id = await criarCurso({ slug: "apoio", inicio: -100, fim: -10 });
  await env.DB.prepare(
    "UPDATE cursos SET questionario = ?, regra_certificado = 'concluinte_marcado', certificados_liberados_em = ? WHERE id = ?",
  )
    .bind(Q.id, new Date().toISOString(), id)
    .run();
  return id;
}

async function importar(cursoId: number, lista: string, extra: Record<string, string> = {}) {
  return post(
    `/admin/cursos/${cursoId}/importar`,
    { lista, marcar_aptos: "sim", corrigir_maiusculas: "sim", ...extra },
    true,
  );
}

const contar = async (sql: string, ...binds: unknown[]) =>
  (await env.DB.prepare(sql).bind(...binds).first<{ n: number }>())!.n;

beforeEach(limparBanco);

describe("leitura da lista colada", () => {
  it("acha nome e CPF em colunas do Excel e ignora cabeçalhos", () => {
    const lida = lerListaCursistas(
      [
        "Ord.\tNº Matrícula\tNOME COMPLETO\tCPF\tPresenças\tSituação",
        "1\t1\tCARLA BEATRIZ DE EXEMPLO TESTE\t111.444.777-35\t9\tAPROVADO",
        "2\t3\tANA LIMA\t862.883.667-57\t9\tAPROVADO",
        "",
      ].join("\n"),
      { corrigirMaiusculas: true },
    );
    expect(lida.ignoradas).toBe(1);
    expect(lida.recusadas).toEqual([]);
    expect(lida.validos).toEqual([
      { linha: 2, cpf: "11144477735", nome: "Carla Beatriz de Exemplo Teste" },
      { linha: 3, cpf: "86288366757", nome: "Ana Lima" },
    ]);
  });

  it("recusa CPF inválido e CPF repetido, dizendo a linha", () => {
    const lida = lerListaCursistas("MARIA SOUZA;123.456.789-00\nJOSE SILVA;11144477735\nJOSE S. SILVA;111.444.777-35", {
      corrigirMaiusculas: false,
    });
    expect(lida.validos.map((v) => v.nome)).toEqual(["JOSE SILVA"]);
    expect(lida.recusadas.map((r) => [r.linha, r.motivo])).toEqual([
      [1, "CPF inválido (dígitos verificadores não conferem)."],
      [3, "CPF repetido (já aparece na linha 2)."],
    ]);
  });

  it("nome próprio: partículas em minúsculas, inclusive com acento e hífen", () => {
    expect(nomeProprio("  PESSOA FICTICIA DA SILVA ")).toBe("Pessoa Ficticia da Silva");
    expect(nomeProprio("ANDRÉIA FICTÍCIA DOS SANTOS-TESTE")).toBe("Andréia Fictícia dos Santos-Teste");
    expect(nomeProprio("DA SILVA E SOUZA")).toBe("Da Silva e Souza");
  });
});

describe("importação pelo painel", () => {
  it("por padrão importa a lista de inscritos sem marcar ninguém como apto", async () => {
    const id = await cursoComQuestionario();
    const pagina = await (await get(`/admin/cursos/${id}/importar`)).text();
    expect(pagina).toContain("todos os inscritos");
    expect(pagina).toMatch(/<input type="checkbox" name="marcar_aptos" value="sim"\/>/);
  });

  it("grava só nome e CPF, marca aptos e não altera quem já estava no curso", async () => {
    const id = await cursoComQuestionario();
    await inserirInscricao(id, { nome: "Pelo Site", cpf: CPF_OUTRO });

    const r = await importar(id, `CARLA BEATRIZ DE EXEMPLO\t${CPF_APTO}\nOUTRO NOME\t${CPF_OUTRO}\nERRADO\t12345678900`);
    expect(r.status).toBe(200);
    const html = await r.text();
    expect(html).toContain("1 cursista importado");
    expect(html).toContain("1 já estava");
    expect(html).toContain("2 marcados");
    expect(html).toContain("Linha 3: CPF inválido");

    const importada = await env.DB.prepare("SELECT * FROM inscricoes WHERE cpf = ?").bind(CPF_APTO).first<Record<string, unknown>>();
    expect(importada).toMatchObject({ nome: "Carla Beatriz de Exemplo", origem: "importada", email: null, aceite_lgpd_em: null });
    const doSite = await env.DB.prepare("SELECT nome, origem FROM inscricoes WHERE cpf = ?").bind(CPF_OUTRO).first();
    expect(doSite).toEqual({ nome: "Pelo Site", origem: "site" });
    expect(await contar("SELECT COUNT(*) n FROM conclusoes WHERE concluinte = 1")).toBe(2);
  });

  it("o banco continua exigindo todos os campos nas inscrições feitas pelo site", async () => {
    const id = await criarCurso({ slug: "c1" });
    await expect(
      env.DB.prepare("INSERT INTO inscricoes (curso_id, nome, cpf, criado_em) VALUES (?, 'X', ?, 'agora')").bind(id, CPF_APTO).run(),
    ).rejects.toThrow(/CHECK/);
  });
});

describe("questionário antes do certificado", () => {
  it("quem não está apto não vê o questionário", async () => {
    const id = await cursoComQuestionario();
    await importar(id, `FULANA DE TAL\t${CPF_APTO}`, { marcar_aptos: "" });
    const r = await post("/curso/apoio/certificado", { cpf: CPF_APTO });
    expect(r.status).toBe(404);
    expect(await r.text()).not.toContain("Avaliação do curso");
  });

  it("apto vê o questionário com aceite da política; depois de responder, recebe o certificado", async () => {
    const id = await cursoComQuestionario();
    await importar(id, `FULANA DE TAL\t${CPF_APTO}`);

    const lista = await (await post("/certificados", { cpf: CPF_APTO })).text();
    expect(lista).toContain("Responder avaliação e baixar");

    const pagina = await post("/curso/apoio/certificado", { cpf: CPF_APTO });
    expect(pagina.status).toBe(200);
    const html = await pagina.text();
    expect(html).toContain("Olá, Fulana!");
    expect(html).toContain('name="aceite_lgpd"');
    for (const p of Q.perguntas) expect(html).toContain(`name="p_${p.id}"`);
    expect(await contar("SELECT COUNT(*) n FROM certificados")).toBe(0);

    const r = await post("/curso/apoio/questionario", { cpf: CPF_APTO, aceite_lgpd: "sim", ...RESPOSTAS });
    expect(r.status).toBe(200);
    const dados = dadosDoCertificado(await r.text());
    expect(dados.certificado.nome).toBe("Fulana de Tal");

    const inscricao = await env.DB.prepare("SELECT id, aceite_lgpd_em FROM inscricoes WHERE cpf = ?").bind(CPF_APTO).first<{ id: number; aceite_lgpd_em: string | null }>();
    expect(inscricao!.aceite_lgpd_em).not.toBeNull();
    const salvo = await env.DB.prepare("SELECT respostas FROM avaliacoes WHERE inscricao_id = ?").bind(inscricao!.id).first<{ respostas: string }>();
    expect(JSON.parse(salvo!.respostas)).toEqual({
      questionario: Q.id,
      respostas: Object.fromEntries(Q.perguntas.map((p) => [p.id, p.opcoes[0]!.id])),
    });

    // Na próxima vez, baixa direto.
    const deNovo = await post("/curso/apoio/certificado", { cpf: CPF_APTO });
    expect(dadosDoCertificado(await deNovo.text()).certificado.codigo_validacao).toBe(dados.certificado.codigo_validacao);
  });

  it("todas as perguntas e o aceite são obrigatórios", async () => {
    const id = await cursoComQuestionario();
    await importar(id, `FULANA DE TAL\t${CPF_APTO}`);
    const { p_geral: _, ...semUma } = RESPOSTAS;

    const r = await post("/curso/apoio/questionario", { cpf: CPF_APTO, aceite_lgpd: "sim", ...semUma });
    expect(r.status).toBe(422);
    expect(await r.text()).toContain("Falta responder 1 pergunta");

    const semAceite = await post("/curso/apoio/questionario", { cpf: CPF_APTO, ...RESPOSTAS });
    expect(semAceite.status).toBe(422);

    const opcaoInventada = await post("/curso/apoio/questionario", { cpf: CPF_APTO, aceite_lgpd: "sim", ...RESPOSTAS, p_geral: "x" });
    expect(opcaoInventada.status).toBe(422);
    expect(await contar("SELECT COUNT(*) n FROM avaliacoes")).toBe(0);
    expect(await contar("SELECT COUNT(*) n FROM certificados")).toBe(0);
  });

  it("enviar o questionário com CPF não apto não grava nada", async () => {
    const id = await cursoComQuestionario();
    await importar(id, `FULANA DE TAL\t${CPF_APTO}`, { marcar_aptos: "" });
    const r = await post("/curso/apoio/questionario", { cpf: CPF_APTO, aceite_lgpd: "sim", ...RESPOSTAS });
    expect(r.status).toBe(404);
    expect(await contar("SELECT COUNT(*) n FROM avaliacoes")).toBe(0);
  });

  it("inscrito pelo site (já aceitou a política) não precisa marcar o aceite de novo", async () => {
    const id = await cursoComQuestionario();
    const inscricao = await inserirInscricao(id, { nome: "Pelo Site", cpf: CPF_OUTRO });
    await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, 'x')").bind(inscricao).run();
    expect(await (await post("/curso/apoio/certificado", { cpf: CPF_OUTRO })).text()).not.toContain('name="aceite_lgpd"');
    const r = await post("/curso/apoio/questionario", { cpf: CPF_OUTRO, ...RESPOSTAS });
    expect(r.status).toBe(200);
    expect(dadosDoCertificado(await r.text()).certificado.cpf).toBe(CPF_OUTRO);
  });

  it("liberar certificados não emite para quem ainda não respondeu", async () => {
    const id = await cursoComQuestionario();
    await env.DB.prepare("UPDATE cursos SET certificados_liberados_em = NULL WHERE id = ?").bind(id).run();
    await importar(id, `FULANA DE TAL\t${CPF_APTO}`);
    await post(`/admin/cursos/${id}/certificados/liberar`, { confirmar: "sim" }, true);
    expect(await contar("SELECT COUNT(*) n FROM certificados")).toBe(0);
    const painel = await (await get(`/admin/cursos/${id}/inscritos`)).text();
    expect(painel).toContain("Aguarda questionário");
    expect(painel).toContain("Importado da lista do curso");
  });
});

describe("respostas no painel", () => {
  it("mostra contagem por opção e exporta CSV sem nome nem CPF", async () => {
    const id = await cursoComQuestionario();
    await importar(id, `FULANA DE TAL\t${CPF_APTO}\nBELTRANA SOUSA\t${CPF_OUTRO}`);
    await post("/curso/apoio/questionario", { cpf: CPF_APTO, aceite_lgpd: "sim", ...RESPOSTAS });
    await post("/curso/apoio/questionario", { cpf: CPF_OUTRO, aceite_lgpd: "sim", ...RESPOSTAS, p_geral: "atendeu" });

    const html = await (await get(`/admin/cursos/${id}/questionario`)).text();
    expect(html).toContain("2 respostas de 2 aptos");
    expect(html).toMatch(/Superou minhas expectativas[^<]*<\/td><td class="numero">1<\/td><td class="numero">50%/);

    const csv = await (await get(`/admin/cursos/${id}/questionario/csv`)).text();
    const linhas = csv.trim().split("\r\n");
    expect(linhas).toHaveLength(3);
    expect(linhas[0]).toContain("6. Avaliação geral e recomendação da empresa");
    expect(csv).not.toContain("Fulana");
    expect(csv).not.toContain(CPF_APTO);
    expect(csv).not.toContain("111.444.777-35");
  });

  it("curso sem questionário não tem página de respostas", async () => {
    const id = await criarCurso({ slug: "c1" });
    expect((await get(`/admin/cursos/${id}/questionario`)).status).toBe(404);
  });
});

describe("validarRespostas", () => {
  it("só aceita opções definidas", () => {
    expect(validarRespostas(Q, RESPOSTAS)).toMatchObject({ ok: true });
    expect(validarRespostas(Q, { ...RESPOSTAS, p_espaco: "otimo" })).toEqual({ ok: false, faltando: ["espaco"] });
  });
});
