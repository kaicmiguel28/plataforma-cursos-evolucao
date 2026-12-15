import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { formatarCodigo, gerarCodigo, normalizarCodigo } from "../src/lib/codigo";
import { criarCurso, dadosDoCertificado, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";
const FORM = { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM };

function post(path: string, corpo: string | URLSearchParams, admin = false) {
  return app.request(
    path,
    { method: "POST", headers: admin ? { ...FORM, ...ACESSO } : FORM, body: corpo.toString() },
    env,
  );
}

const baixar = (slug: string, cpf: string) => post(`/curso/${slug}/certificado`, new URLSearchParams({ cpf }));
const liberar = (cursoId: number) => post(`/admin/cursos/${cursoId}/certificados/liberar`, "confirmar=sim", true);

async function definirRegra(cursoId: number, regra: string) {
  await env.DB.prepare("UPDATE cursos SET regra_certificado = ? WHERE id = ?").bind(regra, cursoId).run();
}

async function certificadoDe(inscricaoId: number) {
  return env.DB.prepare("SELECT * FROM certificados WHERE inscricao_id = ?")
    .bind(inscricaoId)
    .first<Record<string, any>>();
}

beforeEach(limparBanco);

describe("código de validação", () => {
  it("tem 12 caracteres do alfabeto sem letras ambíguas", () => {
    const codigos = new Set(Array.from({ length: 500 }, gerarCodigo));
    expect(codigos.size).toBe(500);
    for (const c of codigos) expect(c).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
  });

  it("normaliza o que a pessoa digita", () => {
    expect(normalizarCodigo("abcd-1234-wxyz")).toBe("ABCD1234WXYZ");
    expect(normalizarCodigo(" ABCD 1234 WXYZ ")).toBe("ABCD1234WXYZ");
    expect(normalizarCodigo("ABCD-OI23-WXYZ")).toBe("ABCD0123WXYZ"); // O→0, I→1
    expect(normalizarCodigo("ABCD-1234")).toBeNull();
    expect(normalizarCodigo("ABCD-1234-WXYU")).toBeNull(); // U não existe no alfabeto
    expect(formatarCodigo("ABCD1234WXYZ")).toBe("ABCD-1234-WXYZ");
  });
});

describe("download pelo cursista", () => {
  it("não aparece nem funciona antes da liberação", async () => {
    const id = await criarCurso({ slug: "c1" });
    await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });

    expect(await (await app.request("/curso/c1", {}, env)).text()).not.toContain("Baixar certificado");
    const res = await baixar("c1", "529.982.247-25");
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("ainda não foram liberados");
    expect(await certificadoDe(1)).toBeNull();
  });

  it("regra todos_inscritos: baixa o PDF e reutiliza o mesmo código", async () => {
    const id = await criarCurso({ slug: "c2" });
    const insc = await inserirInscricao(id, { nome: "Ana Lúcia Gonçalves", cpf: "52998224725" });
    expect((await liberar(id)).status).toBe(303);

    expect(await (await app.request("/curso/c2", {}, env)).text()).toContain("Baixar certificado");

    // A resposta é a página que gera o PDF no navegador, com os dados congelados.
    const res = await baixar("c2", "529.982.247-25");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/html");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const dados = dadosDoCertificado(await res.text());
    expect(dados.nomeArquivo).toBe("certificado-c2.pdf");
    expect(dados.certificado.nome).toBe("Ana Lúcia Gonçalves");
    expect(dados.urlValidacao).toMatch(new RegExp("^http://localhost/validar/[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$"));

    const cert = await certificadoDe(insc);
    expect(cert!.codigo_validacao).toMatch(/^[0-9A-Z]{12}$/);

    await baixar("c2", "52998224725");
    expect((await certificadoDe(insc))!.codigo_validacao).toBe(cert!.codigo_validacao);
    const total = await env.DB.prepare("SELECT COUNT(*) AS n FROM certificados").first<{ n: number }>();
    expect(total!.n).toBe(1);
  });

  it("mensagens diferentes para CPF não inscrito e para quem não cumpre a regra", async () => {
    const id = await criarCurso({ slug: "c3" });
    await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await definirRegra(id, "concluinte_marcado");
    await liberar(id);

    const naoInscrito = await baixar("c3", "111.444.777-35");
    const naoConcluinte = await baixar("c3", "529.982.247-25");
    expect(naoInscrito.status).toBe(404);
    expect(naoConcluinte.status).toBe(404);
    const htmlNaoInscrito = await naoInscrito.text();
    const htmlNaoConcluinte = await naoConcluinte.text();
    expect(htmlNaoInscrito).toContain("não está presente na lista de inscritos");
    expect(htmlNaoInscrito).not.toContain("requisitos de conclusão");
    expect(htmlNaoConcluinte).toContain("os requisitos de conclusão não foram atingidos");
    expect(htmlNaoConcluinte).not.toContain("lista de inscritos");
  });

  it("CPF inválido é recusado antes de consultar", async () => {
    const id = await criarCurso({ slug: "c4" });
    await liberar(id);
    const res = await baixar("c4", "123.456.789-00");
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("CPF inválido");
  });

  it("regra de aptos: só quem o admin marcar", async () => {
    const id = await criarCurso({ slug: "c5" });
    const ana = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    const bruno = await inserirInscricao(id, { nome: "Bruno Lima", cpf: "11144477735" });
    await definirRegra(id, "concluinte_marcado");

    const corpo = new URLSearchParams();
    corpo.append("ids", String(ana));
    corpo.append("ids", String(bruno));
    corpo.append("apto", String(ana));
    expect((await post(`/admin/cursos/${id}/aptos`, corpo, true)).status).toBe(303);

    await liberar(id);
    // Liberação emite os pendentes de quem cumpre a regra.
    expect(await certificadoDe(ana)).not.toBeNull();
    expect(await certificadoDe(bruno)).toBeNull();
    expect((await baixar("c5", "11144477735")).status).toBe(404);

    // Marcar depois da liberação também emite.
    const corpo2 = new URLSearchParams();
    corpo2.append("ids", String(bruno));
    corpo2.append("apto", String(bruno));
    await post(`/admin/cursos/${id}/aptos`, corpo2, true);
    expect(await certificadoDe(bruno)).not.toBeNull();
    // A Ana não estava no formulário (busca): continua marcada.
    const ana2 = await env.DB.prepare("SELECT concluinte FROM conclusoes WHERE inscricao_id = ?").bind(ana).first();
    expect(ana2).toEqual({ concluinte: 1 });
    expect((await baixar("c5", "11144477735")).status).toBe(200);
  });

  it("regra avaliacao_respondida: só quem tem avaliação respondida", async () => {
    const id = await criarCurso({ slug: "c6" });
    const ana = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await inserirInscricao(id, { nome: "Bruno Lima", cpf: "11144477735" });
    await definirRegra(id, "avaliacao_respondida");
    await env.DB.prepare("INSERT INTO avaliacoes (inscricao_id, nota, respondida_em) VALUES (?, 7.5, ?)")
      .bind(ana, new Date().toISOString())
      .run();
    await liberar(id);

    expect((await baixar("c6", "52998224725")).status).toBe(200);
    expect((await baixar("c6", "11144477735")).status).toBe(404);
  });

  it("suspender esconde o download, mas o código continua válido", async () => {
    const id = await criarCurso({ slug: "c7" });
    const insc = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await liberar(id);
    const codigo = (await certificadoDe(insc))!.codigo_validacao;

    expect((await post(`/admin/cursos/${id}/certificados/suspender`, "confirmar=sim", true)).status).toBe(303);
    expect((await baixar("c7", "52998224725")).status).toBe(409);
    expect((await app.request(`/validar/${codigo}`, {}, env)).status).toBe(200);
  });

  it("liberar e marcar aptos exigem acesso ao painel", async () => {
    const id = await criarCurso({ slug: "c8" });
    expect((await post(`/admin/cursos/${id}/certificados/liberar`, "confirmar=sim")).status).toBe(403);
    expect((await post(`/admin/cursos/${id}/aptos`, "ids=1&apto=1")).status).toBe(403);
  });

  it("liberar exige confirmação", async () => {
    const id = await criarCurso({ slug: "c9" });
    await post(`/admin/cursos/${id}/certificados/liberar`, "", true);
    const curso = await env.DB.prepare("SELECT certificados_liberados_em FROM cursos WHERE id = ?").bind(id).first();
    expect(curso).toEqual({ certificados_liberados_em: null });
  });
});

describe("validação pública", () => {
  async function emitido() {
    const id = await criarCurso({ slug: "v" });
    await env.DB.prepare("UPDATE cursos SET data_inicio_curso = '2027-02-01', data_fim_curso = '2027-03-01' WHERE id = ?")
      .bind(id)
      .run();
    const insc = await inserirInscricao(id, { nome: "Ana Lúcia Gonçalves", cpf: "52998224725" });
    await liberar(id);
    return { id, codigo: (await certificadoDe(insc))!.codigo_validacao as string };
  }

  it("mostra os dados com CPF mascarado", async () => {
    const { codigo } = await emitido();
    const res = await app.request(`/validar/${formatarCodigo(codigo)}`, {}, env);
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await res.text();
    expect(html).toContain("Certificado autêntico");
    expect(html).toContain("Ana Lúcia Gonçalves");
    expect(html).toContain("***.982.247-**");
    expect(html).not.toContain("529.982.247-25");
    expect(html).toContain("01/02/2027 a 01/03/2027");
    expect(html).toContain("40 horas");
  });

  it("aceita o código em minúsculas e sem hífens", async () => {
    const { codigo } = await emitido();
    expect((await app.request(`/validar/${codigo.toLowerCase()}`, {}, env)).status).toBe(200);
  });

  it("o formulário redireciona para a URL do código", async () => {
    const { codigo } = await emitido();
    const res = await app.request(`/validar?codigo=${codigo.toLowerCase()}`, {}, env);
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/validar/${formatarCodigo(codigo)}`);
    expect((await app.request("/validar?codigo=abc", {}, env)).status).toBe(422);
  });

  it("código inexistente: 404", async () => {
    const res = await app.request("/validar/ABCD-1234-WXYZ", {}, env);
    expect(res.status).toBe(404);
    expect(await res.text()).toContain("Certificado não encontrado");
  });

  it("dados ficam congelados na emissão", async () => {
    const { id, codigo } = await emitido();
    await env.DB.prepare("UPDATE cursos SET titulo = 'Outro título', carga_horaria = 99 WHERE id = ?").bind(id).run();
    const html = await (await app.request(`/validar/${codigo}`, {}, env)).text();
    expect(html).toContain("Curso v");
    expect(html).toContain("40 horas");
    expect(html).not.toContain("Outro título");
  });
});

describe("painel", () => {
  it("mostra a situação dos certificados e os códigos emitidos", async () => {
    const id = await criarCurso({ slug: "p" });
    const insc = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await liberar(id);
    const codigo = (await certificadoDe(insc))!.codigo_validacao;
    const html = await (await app.request(`/admin/cursos/${id}/inscritos`, { headers: ACESSO }, env)).text();
    expect(html).toContain("1 certificado emitido");
    expect(html).toContain(formatarCodigo(codigo));
    expect(html).toContain("Suspender downloads");
  });
});
