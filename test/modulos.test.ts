import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { EVOLUCAO } from "../src/config";
import { FOTOS_PADRAO, urlCapa } from "../src/db/cursos";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { arquivo, JPEG, PNG } from "./imagens";
import { criarCurso, garantirMunicipio, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";

/** Envia multipart com campos repetidos (ex.: vários modulo_tema). */
function enviar(path: string, campos: [string, string | File][]) {
  const corpo = new FormData();
  for (const [k, v] of campos) corpo.append(k, v);
  return app.request(path, { method: "POST", headers: { ...ACESSO, Origin: ORIGEM }, body: corpo }, env);
}

const get = (path: string, comAcesso = true) => app.request(path, comAcesso ? { headers: ACESSO } : {}, env);

let municipioId = 0;

/** Campos do curso; um campo em `extra` com o mesmo nome substitui o padrão. */
function formCurso(modulos: [string, string][], extra: [string, string | File][] = []): [string, string | File][] {
  const padrao: [string, string][] = [
    ["titulo", "Curso Módulos"],
    ["slug", "curso-modulos"],
    ["carga_horaria", "40"],
    ["municipio_id", String(municipioId)],
    ["inicio_inscricoes", "2027-01-10T08:00"],
    ["fim_inscricoes", "2027-01-31T23:59"],
    ["ativo", "1"],
  ];
  const substituidos = new Set(extra.map(([k]) => k));
  return [
    ...padrao.filter(([k]) => !substituidos.has(k)),
    ...modulos.flatMap(([tema, horas]): [string, string][] => [
      ["modulo_tema", tema],
      ["modulo_horas", horas],
    ]),
    ...extra,
  ];
}

async function modulosDoBanco(slug: string) {
  const r = await env.DB.prepare(
    `SELECT m.ordem, m.tema, m.carga_horaria FROM modulos m JOIN cursos c ON c.id = m.curso_id
     WHERE c.slug = ? ORDER BY m.ordem`,
  )
    .bind(slug)
    .all();
  return r.results;
}

beforeEach(async () => {
  await limparBanco();
  municipioId = await garantirMunicipio("Gurjão", "gurjao");
});

describe("módulos no formulário do curso", () => {
  it("grava na ordem enviada, ignorando linhas vazias", async () => {
    const res = await enviar(
      "/admin/cursos",
      formCurso([
        ["Fundamentos", "10"],
        ["", ""],
        ["Prática em sala", "20"],
        ["Avaliação", "10"],
        ["", ""],
      ]),
    );
    expect(res.status).toBe(303);
    expect(await modulosDoBanco("curso-modulos")).toEqual([
      { ordem: 1, tema: "Fundamentos", carga_horaria: 10 },
      { ordem: 2, tema: "Prática em sala", carga_horaria: 20 },
      { ordem: 3, tema: "Avaliação", carga_horaria: 10 },
    ]);
    // Coluna antiga mantida em dia.
    const c = await env.DB.prepare("SELECT programacao FROM cursos WHERE slug = 'curso-modulos'").first();
    expect(c).toEqual({ programacao: "Fundamentos\nPrática em sala\nAvaliação" });
  });

  it("recusa soma diferente da carga horária e mantém o que foi digitado", async () => {
    const res = await enviar("/admin/cursos", formCurso([["Fundamentos", "10"], ["Prática", "20"]]));
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("A soma das horas dos módulos (30 h) é diferente da carga horária do curso (40 h).");
    expect(html).toContain('value="Prática"');
    expect(html).toContain("Soma dos módulos: 30 h de 40 h");
    expect(await modulosDoBanco("curso-modulos")).toEqual([]);
  });

  it("exige ao menos um módulo, com tema e horas", async () => {
    const vazio = await enviar("/admin/cursos", formCurso([]));
    expect(vazio.status).toBe(422);
    expect(await vazio.text()).toContain("Cadastre ao menos um módulo");

    const incompleto = await enviar("/admin/cursos", formCurso([["", "10"], ["Prática", "0"], ["Avaliação", "abc"]]));
    expect(incompleto.status).toBe(422);
    const html = await incompleto.text();
    expect(html).toContain("módulo 1: informe o tema");
    expect(html).toContain("módulo 2: informe as horas");
    expect(html).toContain("módulo 3: informe as horas");
  });

  it("edição regrava os módulos (reordenar e remover)", async () => {
    await enviar("/admin/cursos", formCurso([["A", "10"], ["B", "10"], ["C", "20"]]));
    const id = (await env.DB.prepare("SELECT id FROM cursos WHERE slug = 'curso-modulos'").first<{ id: number }>())!.id;
    const res = await enviar(`/admin/cursos/${id}`, formCurso([["C", "20"], ["A", "20"]]));
    expect(res.status).toBe(303);
    expect(await modulosDoBanco("curso-modulos")).toEqual([
      { ordem: 1, tema: "C", carga_horaria: 20 },
      { ordem: 2, tema: "A", carga_horaria: 20 },
    ]);
  });

  it("curso migrado (módulos sem horas) só salva depois de preencher as horas", async () => {
    const id = await criarCurso({ slug: "migrado" });
    await env.DB.batch([
      env.DB.prepare("INSERT INTO modulos (curso_id, ordem, tema) VALUES (?, 1, 'Linha antiga 1')").bind(id),
      env.DB.prepare("INSERT INTO modulos (curso_id, ordem, tema) VALUES (?, 2, 'Linha antiga 2')").bind(id),
    ]);
    const edicao = await (await get(`/admin/cursos/${id}/editar`)).text();
    expect(edicao).toContain('value="Linha antiga 1"');

    const semHoras = await enviar(
      `/admin/cursos/${id}`,
      formCurso([["Linha antiga 1", ""], ["Linha antiga 2", ""]], [["slug", "migrado"]]),
    );
    expect(semHoras.status).toBe(422);
    expect(await semHoras.text()).toContain("módulo 1: informe as horas");
  });

  it("formulário tem o script dos módulos e nada inline", async () => {
    const html = await (await get("/admin/cursos/novo")).text();
    expect(html).toContain('src="/js/form-curso.js"');
    expect(html).toContain('enctype="multipart/form-data"');
    expect(html).toContain('<template id="modelo-modulo">');
    expect(html).not.toMatch(/\son[a-z]+=/);
  });
});

describe("texto complementar", () => {
  it("grava até 500 caracteres e recusa acima", async () => {
    const ok = await enviar("/admin/cursos", formCurso([["Único", "40"]], [["texto_certificado", "Modalidade presencial."]]));
    expect(ok.status).toBe(303);
    const c = await env.DB.prepare("SELECT texto_certificado FROM cursos WHERE slug = 'curso-modulos'").first();
    expect(c).toEqual({ texto_certificado: "Modalidade presencial." });

    const longo = await enviar(
      "/admin/cursos",
      formCurso([["Único", "40"]], [["slug", "outro"], ["texto_certificado", "x".repeat(501)]]),
    );
    expect(longo.status).toBe(422);
    expect(await longo.text()).toContain("Máximo de 500 caracteres (hoje: 501).");
  });
});

describe("capa do curso", () => {
  it("sem capa usa uma foto padrão estável por curso", () => {
    expect(urlCapa({ id: 7, capa_chave: null })).toBe(`/img/fotos/${FOTOS_PADRAO[7 % FOTOS_PADRAO.length]}.jpg`);
    expect(urlCapa({ id: 7, capa_chave: null })).toBe(urlCapa({ id: 7, capa_chave: null }));
    expect(urlCapa({ id: 3, capa_chave: "a".repeat(64) + ".png" })).toBe(`/arquivos/${"a".repeat(64)}.png`);
  });

  it("upload: capa vira pública e aparece na página e na home", async () => {
    const res = await enviar("/admin/cursos", formCurso([["Único", "40"]], [["capa", arquivo(JPEG, "capa.jpg", "image/jpeg")]]));
    expect(res.status).toBe(303);
    const c = (await env.DB.prepare("SELECT id, capa_chave FROM cursos WHERE slug = 'curso-modulos'").first<{
      id: number;
      capa_chave: string;
    }>())!;
    expect(c.capa_chave).toMatch(/^[0-9a-f]{64}\.jpg$/);

    const publica = await get(`/arquivos/${c.capa_chave}`, false);
    expect(publica.status).toBe(200);
    expect(publica.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");

    const pagina = await (await app.request("/curso/curso-modulos", {}, env)).text();
    expect(pagina).toContain(`src="/arquivos/${c.capa_chave}"`);
    const home = await (await app.request("/", {}, env)).text();
    expect(home).toContain(`/arquivos/${c.capa_chave}`);
  });

  it("recusa capa inválida e remove a capa voltando à foto padrão", async () => {
    const svg = arquivo("<svg/>", "capa.png");
    const ruim = await enviar("/admin/cursos", formCurso([["Único", "40"]], [["capa", svg]]));
    expect(ruim.status).toBe(422);
    expect(await ruim.text()).toContain("Envie uma imagem PNG ou JPEG");

    await enviar("/admin/cursos", formCurso([["Único", "40"]], [["capa", arquivo(PNG, "capa.png")]]));
    const id = (await env.DB.prepare("SELECT id FROM cursos WHERE slug = 'curso-modulos'").first<{ id: number }>())!.id;
    await enviar(`/admin/cursos/${id}`, formCurso([["Único", "40"]], [["remover_capa", "1"]]));
    const c = await env.DB.prepare("SELECT capa_chave FROM cursos WHERE id = ?").bind(id).first();
    expect(c).toEqual({ capa_chave: null });
  });

  it("assinatura continua sem acesso público mesmo com capas liberadas", async () => {
    await enviar(`/admin/municipios/${municipioId}`, [
      ["nome", "Gurjão"],
      ["slug", "gurjao"],
      ["assinatura", arquivo(JPEG, "assinatura.jpg", "image/jpeg")],
    ]);
    const m = await env.DB.prepare("SELECT assinatura_chave FROM municipios WHERE id = ?")
      .bind(municipioId)
      .first<{ assinatura_chave: string }>();
    expect((await get(`/arquivos/${m!.assinatura_chave}`, false)).status).toBe(404);
  });
});

describe("página pública do curso", () => {
  it("mostra o conteúdo programático numerado com horas", async () => {
    await enviar("/admin/cursos", formCurso([["Fundamentos", "1"], ["Prática", "39"]]));
    const html = await (await app.request("/curso/curso-modulos", {}, env)).text();
    expect(html).toContain("Conteúdo programático");
    expect(html).toContain(
      '<li><span class="modulo-numero" aria-hidden="true">01</span><span class="modulo-tema">Fundamentos</span><span class="modulo-horas">1 hora</span></li>',
    );
    expect(html).toContain('<span class="modulo-numero" aria-hidden="true">02</span>');
    expect(html).toContain('<span class="modulo-horas">39 horas</span>');
  });
});

describe("congelamento na emissão do certificado", () => {
  it("guarda módulos, texto, município, secretário e assinantes do momento", async () => {
    // Município completo.
    await enviar(`/admin/municipios/${municipioId}`, [
      ["nome", "Gurjão"],
      ["slug", "gurjao"],
      ["secretario_nome", "Maria Silva"],
      ["secretario_cargo", "Secretária Municipal de Educação"],
      ["logo", arquivo(PNG, "logo.png")],
      ["assinatura", arquivo(JPEG, "assinatura.jpg", "image/jpeg")],
    ]);
    const m = (await env.DB.prepare("SELECT * FROM municipios WHERE id = ?").bind(municipioId).first<Record<string, any>>())!;

    await enviar("/admin/cursos", formCurso([["Fundamentos", "10"], ["Prática", "30"]], [["texto_certificado", "Texto A."]]));
    const cursoId = (await env.DB.prepare("SELECT id FROM cursos WHERE slug = 'curso-modulos'").first<{ id: number }>())!.id;
    const insc = await inserirInscricao(cursoId, { nome: "Ana Souza", cpf: "52998224725" });
    await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, 'x')").bind(insc).run();
    await enviar(`/admin/cursos/${cursoId}/certificados/liberar`, [["confirmar", "sim"]]);

    const cert = async () =>
      (await env.DB.prepare("SELECT * FROM certificados WHERE inscricao_id = ?").bind(insc).first<Record<string, any>>())!;
    const antes = await cert();
    expect(JSON.parse(antes.modulos)).toEqual([
      { ordem: 1, tema: "Fundamentos", carga_horaria: 10 },
      { ordem: 2, tema: "Prática", carga_horaria: 30 },
    ]);
    expect(antes).toMatchObject({
      texto_complementar: "Texto A.",
      municipio: "Gurjão",
      municipio_uf: "PB",
      secretario_nome: "Maria Silva",
      secretario_cargo: "Secretária Municipal de Educação",
      logo_municipio_chave: m.logo_chave,
      assinatura_secretario_chave: m.assinatura_chave,
      evolucao_assinante_nome: EVOLUCAO.assinatura.nome,
      evolucao_assinante_cargo: EVOLUCAO.assinatura.cargo,
    });

    // Muda tudo depois da emissão.
    await enviar(`/admin/municipios/${municipioId}`, [
      ["nome", "Gurjão Novo"],
      ["slug", "gurjao"],
      ["secretario_nome", "João Souza"],
      ["remover_logo", "1"],
      ["remover_assinatura", "1"],
    ]);
    await enviar(
      `/admin/cursos/${cursoId}`,
      formCurso([["Outro módulo", "40"]], [["texto_certificado", "Texto B."]]),
    );

    expect(await cert()).toEqual(antes);
  });

  it("certificados antigos (sem dados congelados) continuam válidos", async () => {
    const cursoId = await criarCurso({ slug: "antigo" });
    const insc = await inserirInscricao(cursoId, { nome: "Ana Souza", cpf: "52998224725" });
    await env.DB.prepare(
      `INSERT INTO certificados (inscricao_id, codigo_validacao, emitido_em, nome, cpf, curso_titulo, carga_horaria, municipio)
       VALUES (?, 'ABCD1234WXYZ', '2026-11-30T12:00:00.000Z', 'Ana Souza', '52998224725', 'Curso antigo', 40, 'Gurjão')`,
    )
      .bind(insc)
      .run();
    expect((await app.request("/validar/ABCD-1234-WXYZ", {}, env)).status).toBe(200);
  });
});
