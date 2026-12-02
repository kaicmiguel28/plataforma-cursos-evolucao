import { env } from "cloudflare:workers";
import { unzipSync, strFromU8 } from "fflate";
import { PDFDocument } from "pdf-lib";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { filtrarInscricoes, listarInscricoes } from "../src/db/relacoes";
import { gerarPdf } from "../src/lib/exportar/pdf";
import { criarCurso, dadosDaRelacao, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";

function get(path: string) {
  return app.request(path, { headers: ACESSO }, env);
}

function gerar(cursoId: number, confirmar = true) {
  return app.request(
    `/admin/cursos/${cursoId}/relacoes`,
    {
      method: "POST",
      headers: { ...ACESSO, "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM },
      body: confirmar ? "confirmar=sim" : "",
    },
    env,
  );
}

/** O que o navegador faz: abre a página da relação e gera o PDF com os dados dela. */
async function pdfDaRelacao(relId: number) {
  const res = await get(`/admin/relacoes/${relId}/pdf`);
  expect(res.status).toBe(200);
  const dados = dadosDaRelacao(await res.text());
  return { dados, pdf: await PDFDocument.load(await gerarPdf(dados.relacao)) };
}

async function idUltimaRelacao(cursoId: number): Promise<number> {
  const r = await env.DB.prepare("SELECT id FROM relacoes WHERE curso_id = ? ORDER BY numero DESC LIMIT 1")
    .bind(cursoId)
    .first<{ id: number }>();
  return r!.id;
}

async function cursoComInscritos(): Promise<number> {
  const id = await criarCurso({ slug: "rel" });
  // Fora de ordem de inserção, para conferir a ordenação por data.
  await inserirInscricao(id, { nome: "Bruno Souza", cpf: "11144477735", criadoEm: "2027-01-10T12:00:00.000Z" });
  await inserirInscricao(id, { nome: "Ana Lúcia Gonçalves", cpf: "52998224725", criadoEm: "2027-01-10T11:00:00.000Z" });
  await inserirInscricao(id, {
    nome: "Carla <b>&</b> Dias",
    cpf: "01234567890",
    escola: "=SOMA(1;2)",
    criadoEm: "2027-01-10T13:00:00.000Z",
  });
  return id;
}

beforeEach(limparBanco);

describe("relação oficial", () => {
  it("exige confirmação para gerar", async () => {
    const id = await cursoComInscritos();
    const res = await gerar(id, false);
    expect(res.status).toBe(303);
    const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM relacoes").first<{ n: number }>();
    expect(n!.n).toBe(0);
  });

  it("congela total, data/hora e lista na ordem de inscrição", async () => {
    const id = await cursoComInscritos();
    const res = await gerar(id);
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe(`/admin/cursos/${id}/inscritos?ok=relacao#relacoes`);

    const rel = await env.DB.prepare("SELECT * FROM relacoes WHERE curso_id = ?").bind(id).first<Record<string, any>>();
    expect(rel!.numero).toBe(1);
    expect(rel!.total_inscritos).toBe(3);
    expect(rel!.gerada_em).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(rel!.hash_sha256).toMatch(/^[0-9a-f]{64}$/);

    const snap = JSON.parse(rel!.snapshot);
    expect(snap.curso.titulo).toBe("Curso rel");
    expect(snap.inscritos.map((i: any) => [i.ordem, i.nome])).toEqual([
      [1, "Ana Lúcia Gonçalves"],
      [2, "Bruno Souza"],
      [3, "Carla <b>&</b> Dias"],
    ]);
  });

  it("não muda depois de editar o curso ou receber novas inscrições", async () => {
    const id = await cursoComInscritos();
    await gerar(id);
    const relId = await idUltimaRelacao(id);
    const csvAntes = await (await get(`/admin/relacoes/${relId}/csv`)).text();

    await env.DB.prepare("UPDATE cursos SET titulo = 'Título novo', municipio = 'Outro' WHERE id = ?").bind(id).run();
    await env.DB.prepare("UPDATE inscricoes SET nome = 'Nome Alterado' WHERE curso_id = ?").bind(id).run();
    await inserirInscricao(id, { nome: "Daniel Novo", cpf: "12345678909" });

    const csvDepois = await (await get(`/admin/relacoes/${relId}/csv`)).text();
    expect(csvDepois).toBe(csvAntes);
    expect(csvDepois).not.toContain("Daniel Novo");

    const { pdf } = await pdfDaRelacao(relId);
    expect(pdf.getTitle()).toContain("Curso rel");
  });

  it("o banco bloqueia alteração e exclusão de relações", async () => {
    const id = await cursoComInscritos();
    await gerar(id);
    const relId = await idUltimaRelacao(id);
    await expect(
      env.DB.prepare("UPDATE relacoes SET total_inscritos = 99 WHERE id = ?").bind(relId).run(),
    ).rejects.toThrow(/congelada/);
    await expect(env.DB.prepare("DELETE FROM relacoes WHERE id = ?").bind(relId).run()).rejects.toThrow(/congelada/);
  });

  it("numera as relações em sequência por curso", async () => {
    const a = await cursoComInscritos();
    const b = await criarCurso({ slug: "outro" });
    await gerar(a);
    await gerar(a);
    await gerar(b);
    const r = await env.DB.prepare("SELECT curso_id, numero FROM relacoes ORDER BY id").all();
    expect(r.results).toEqual([
      { curso_id: a, numero: 1 },
      { curso_id: a, numero: 2 },
      { curso_id: b, numero: 1 },
    ]);
  });

  it("gera relação vazia sem erro", async () => {
    const id = await criarCurso({ slug: "vazio" });
    await gerar(id);
    const relId = await idUltimaRelacao(id);
    expect((await pdfDaRelacao(relId)).pdf.getPageCount()).toBe(1);
  });
});

describe("exportação", () => {
  it("PDF: arquivo válido, paginado para muitos inscritos", async () => {
    const id = await criarCurso({ slug: "grande" });
    for (let n = 0; n < 120; n++) {
      // CPFs só precisam ser únicos aqui (o banco não valida dígitos).
      await inserirInscricao(id, {
        nome: `Pessoa Número ${n} com um nome bem comprido para testar a quebra de linha na coluna`,
        cpf: String(10000000000 + n),
        criadoEm: new Date(Date.UTC(2027, 0, 10, 12, n)).toISOString(),
      });
    }
    await gerar(id);
    const { dados, pdf } = await pdfDaRelacao(await idUltimaRelacao(id));
    expect(dados.nomeArquivo).toBe("relacao-grande-n1.pdf");
    expect(dados.relacao.snapshot.inscritos).toHaveLength(120);
    expect(pdf.getPageCount()).toBeGreaterThan(3);
  });

  it("PDF: aceita caracteres fora do Latin-1 sem quebrar", async () => {
    const id = await criarCurso({ slug: "unicode" });
    await inserirInscricao(id, { nome: "Łukasz Ñandú Øster 😀 “aspas”", cpf: "52998224725" });
    await gerar(id);
    const { pdf } = await pdfDaRelacao(await idUltimaRelacao(id));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("PDF: página do painel com o script e os dados, sem nada inline (CSP)", async () => {
    const id = await cursoComInscritos();
    await gerar(id);
    const relId = await idUltimaRelacao(id);
    const res = await get(`/admin/relacoes/${relId}/pdf`);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain('<script src="/js/relacao.js" defer=""></script>');
    expect(html).toContain("Gerando o PDF da relação");
    expect(html).not.toMatch(/sstyle=|son[a-z]+=/);
    // O snapshot entregue é o congelado, igual ao do CSV.
    const { dados } = await pdfDaRelacao(relId);
    expect(dados.relacao.id).toBe(relId);
    expect(dados.relacao.snapshot.inscritos.map((i) => i.nome)).toContain("Ana Lúcia Gonçalves");
    // Sem o Access, nada.
    expect((await app.request(`/admin/relacoes/${relId}/pdf`, {}, env)).status).toBe(403);
  });

  it("CSV: BOM, separador ';', CPF formatado e proteção contra fórmulas", async () => {
    const id = await cursoComInscritos();
    await gerar(id);
    const res = await get(`/admin/relacoes/${await idUltimaRelacao(id)}/csv`);
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="relacao-rel-n1.csv"');
    const bytes = new Uint8Array(await res.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const linhas = new TextDecoder().decode(bytes.slice(3)).trimEnd().split("\r\n");
    expect(linhas[0]).toBe("Nº;Nome;CPF;Escola;Função;Inscrição em");
    expect(linhas[1]).toMatch(/^1;Ana Lúcia Gonçalves;529\.982\.247-25;EMEF Exemplo;Professora;10\/01\/2027 às 08:00$/);
    expect(linhas[3]).toContain(`012.345.678-90;"'=SOMA(1;2)"`);
    // Sem contatos na relação entregue ao município.
    expect(linhas.join("\n")).not.toContain("pessoa@exemplo.com");
  });

  it("XLSX: zip válido com os dados como texto e XML escapado", async () => {
    const id = await cursoComInscritos();
    await gerar(id);
    const res = await get(`/admin/relacoes/${await idUltimaRelacao(id)}/xlsx`);
    expect(res.headers.get("Content-Type")).toBe(
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    const arquivos = unzipSync(new Uint8Array(await res.arrayBuffer()));
    expect(Object.keys(arquivos).sort()).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/_rels/workbook.xml.rels",
      "xl/styles.xml",
      "xl/workbook.xml",
      "xl/worksheets/sheet1.xml",
    ]);
    const sheet = strFromU8(arquivos["xl/worksheets/sheet1.xml"]!);
    expect(sheet).toContain("Ana Lúcia Gonçalves");
    expect(sheet).toContain("012.345.678-90"); // zero à esquerda preservado (texto)
    expect(sheet).toContain("Carla &lt;b&gt;&amp;&lt;/b&gt; Dias");
    expect(sheet).toContain("Relação de inscritos nº 1");
  });

  it("downloads exigem acesso ao painel", async () => {
    const id = await cursoComInscritos();
    await gerar(id);
    const res = await app.request(`/admin/relacoes/${await idUltimaRelacao(id)}/csv`, {}, env);
    expect(res.status).toBe(403);
  });

  it("relação inexistente retorna 404", async () => {
    expect((await get("/admin/relacoes/999/pdf")).status).toBe(404);
  });
});

describe("lista de inscritos no painel", () => {
  it("mostra inscritos com CPF completo e contatos", async () => {
    const id = await cursoComInscritos();
    const html = await (await get(`/admin/cursos/${id}/inscritos`)).text();
    expect(html).toContain("529.982.247-25");
    expect(html).toContain("(85) 98765-4321");
    expect(html).toContain("Carla &lt;b&gt;&amp;&lt;/b&gt; Dias");
    expect(html).toContain("Gerar relação oficial");
  });

  it("busca por nome sem acento, por CPF e por escola", async () => {
    const id = await cursoComInscritos();
    const todas = await listarInscricoes(env.DB, id);
    expect(filtrarInscricoes(todas, "ana lucia").map((i) => i.nome)).toEqual(["Ana Lúcia Gonçalves"]);
    expect(filtrarInscricoes(todas, "111.444").map((i) => i.nome)).toEqual(["Bruno Souza"]);
    expect(filtrarInscricoes(todas, "soma").map((i) => i.nome)).toEqual(["Carla <b>&</b> Dias"]);
    expect(filtrarInscricoes(todas, "  ")).toHaveLength(3);

    const html = await (await get(`/admin/cursos/${id}/inscritos?q=gonçalves`)).text();
    expect(html).toContain("1 resultado");
    expect(html).not.toContain("Bruno Souza");
  });
});
