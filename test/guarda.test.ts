import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { importarCursistas } from "../src/db/inscricoes";
import { apagarContatosVencidos } from "../src/db/guarda";
import { buscarRelacao } from "../src/db/relacoes";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { criarCurso, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";
const CPF = "11144477735";
const CPF_IMPORTADO = "86288366757";

// Curso encerrado em 27/11/2026: 27/12 é o último dia do prazo.
const ULTIMO_DIA = "2026-12-28T02:59:00.000Z"; // 27/12 às 23h59 em Fortaleza
const DIA_SEGUINTE = "2026-12-28T06:00:00.000Z"; // 28/12 às 3h

const get = (path: string) => app.request(`${ORIGEM}${path}`, { headers: ACESSO }, env);
const post = (path: string, corpo: Record<string, string>) =>
  app.request(
    `${ORIGEM}${path}`,
    {
      method: "POST",
      headers: { ...ACESSO, "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM },
      body: new URLSearchParams(corpo).toString(),
    },
    env,
  );

async function cursoEncerrado(fim: string | null = "2026-11-27", guardaDesde: string | null = null) {
  const id = await criarCurso({ slug: "guarda" });
  await env.DB.prepare(
    `UPDATE cursos SET inicio_inscricoes = '2026-08-01T11:00:00.000Z', fim_inscricoes = '2026-08-28T02:59:00.000Z',
       data_fim_curso = ?, guarda_desde = ?, certificados_liberados_em = '2026-11-28T12:00:00.000Z',
       regra_certificado = 'concluinte_marcado' WHERE id = ?`,
  )
    .bind(fim, guardaDesde, id)
    .run();
  const inscricao = await inserirInscricao(id, { nome: "Ana Teste", cpf: CPF, criadoEm: "2026-08-10T12:00:00.000Z" });
  return { id, inscricao };
}

const ler = (id: number) =>
  env.DB.prepare("SELECT * FROM inscricoes WHERE id = ?").bind(id).first<Record<string, unknown>>();
const relacoes = async (cursoId: number) =>
  (await env.DB.prepare("SELECT id FROM relacoes WHERE curso_id = ? ORDER BY numero").bind(cursoId).all<{ id: number }>())
    .results;

beforeEach(limparBanco);

describe("prazo de guarda dos dados de contato", () => {
  it("apaga só depois do último dia do prazo, uma única vez", async () => {
    const { inscricao } = await cursoEncerrado();
    expect(await apagarContatosVencidos(env.DB, ULTIMO_DIA)).toBe(0);
    expect((await ler(inscricao))!.email).toBe("pessoa@exemplo.com");

    expect(await apagarContatosVencidos(env.DB, DIA_SEGUINTE)).toBe(1);
    expect(await ler(inscricao)).toMatchObject({
      nome: "Ana Teste",
      cpf: CPF,
      email: "",
      whatsapp: "00000000000",
      escola: "",
      funcao: "",
    });
    expect(await apagarContatosVencidos(env.DB, DIA_SEGUINTE)).toBe(0);
  });

  it("exceção: conta a partir de guarda_desde (Sumé, 10/12/2026 → até 09/01/2027)", async () => {
    await cursoEncerrado("2026-11-27", "2026-12-10");
    expect(await apagarContatosVencidos(env.DB, DIA_SEGUINTE)).toBe(0);
    expect(await apagarContatosVencidos(env.DB, "2027-01-09T15:00:00.000Z")).toBe(0);
    expect(await apagarContatosVencidos(env.DB, "2027-01-10T06:00:00.000Z")).toBe(1);
  });

  it("não mexe em curso sem data de fim nem em importados", async () => {
    const { id } = await cursoEncerrado(null);
    expect(await apagarContatosVencidos(env.DB, "2030-01-01T06:00:00.000Z")).toBe(0);
    await env.DB.prepare("DELETE FROM inscricoes").run();
    await env.DB.prepare("UPDATE cursos SET data_fim_curso = '2026-11-27' WHERE id = ?").bind(id).run();
    await importarCursistas(env.DB, id, [{ nome: "Bia Teste", cpf: CPF_IMPORTADO }], true, "2026-12-01T12:00:00.000Z");
    expect(await apagarContatosVencidos(env.DB, DIA_SEGUINTE)).toBe(0);
    expect(await relacoes(id)).toHaveLength(0);
  });

  it("congela a relação antes de apagar, com escola e função e sem contato", async () => {
    const { id } = await cursoEncerrado();
    await apagarContatosVencidos(env.DB, DIA_SEGUINTE);
    const lista = await relacoes(id);
    expect(lista).toHaveLength(1);
    const r = (await buscarRelacao(env.DB, lista[0]!.id))!;
    expect(r.snapshot.inscritos[0]).toMatchObject({ nome: "Ana Teste", escola: "EMEF Exemplo", funcao: "Professora" });
    expect(JSON.stringify(r.snapshot)).not.toMatch(/pessoa@exemplo\.com|85987654321/);
  });

  it("não gera outra relação quando a existente já tem todos, nem pelo painel depois de apagar", async () => {
    const { id } = await cursoEncerrado();
    await post(`/admin/cursos/${id}/relacoes`, { confirmar: "sim" });
    expect(await relacoes(id)).toHaveLength(1);
    await apagarContatosVencidos(env.DB, DIA_SEGUINTE);
    const r = await post(`/admin/cursos/${id}/relacoes`, { confirmar: "sim" });
    expect(r.headers.get("location")).toContain("ok=guarda");
    expect(await relacoes(id)).toHaveLength(1);
    expect(await (await get(`/admin/cursos/${id}/inscritos`)).text()).toContain("Dados de contato apagados");
  });

  it("certificado continua disponível e validando depois do prazo", async () => {
    const { inscricao } = await cursoEncerrado();
    await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, ?)")
      .bind(inscricao, "2026-11-28T12:00:00.000Z")
      .run();
    await app.scheduled({} as ScheduledController, env);
    await apagarContatosVencidos(env.DB, DIA_SEGUINTE);
    const baixar = await post("/curso/guarda/certificado", { cpf: CPF });
    expect(await baixar.text()).toContain("dados-certificado");
    const { codigo_validacao } = (await env.DB.prepare("SELECT codigo_validacao FROM certificados").first<{
      codigo_validacao: string;
    }>())!;
    expect(await (await get(`/validar/${codigo_validacao}`)).text()).toContain("Certificado autêntico");
  });
});
