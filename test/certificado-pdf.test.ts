import { env } from "cloudflare:workers";
import { PDFDict, PDFDocument, PDFName, PDFRawStream } from "pdf-lib";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import atkinsonBold from "../public/certificado/AtkinsonHyperlegible-Bold.ttf";
import atkinson from "../public/certificado/AtkinsonHyperlegible-Regular.ttf";
import soraBold from "../public/certificado/Sora-Bold.ttf";
import soraExtraBold from "../public/certificado/Sora-ExtraBold.ttf";
import logoEvolucao from "../public/certificado/logo-evolucao.png";
import { encaixarNome, gerarCertificadoPdf as gerarComRecursos, tamanhoDoNome } from "../src/lib/certificado-pdf";
import { assinaturaSecretario, localEData, trechosCertificado } from "../src/lib/texto-certificado";
import type { Certificado } from "../src/tipos";
import { ACESSO } from "./acesso-teste";
import { arquivo, JPEG, PNG } from "./imagens";
import { salvarImagem, validarImagem } from "../src/lib/arquivos";
import { criarCurso, dadosDoCertificado, garantirMunicipio, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";
/** No site, o navegador baixa esses arquivos de /certificado/; aqui vêm importados. */
const RECURSOS = { soraBold, soraExtraBold, atkinson, atkinsonBold, logoEvolucao };
const gerarCertificadoPdf = (c: Certificado, url: string, carregar?: Parameters<typeof gerarComRecursos>[3]) =>
  gerarComRecursos(c, url, RECURSOS, carregar);

const URL_VALIDACAO = "https://exemplo.com.br/validar/ABCD-1234-WXYZ";

function modulos(n: number) {
  return JSON.stringify(
    Array.from({ length: n }, (_, i) => ({
      ordem: i + 1,
      tema: `Tema do módulo ${i + 1}: práticas de apoio, comunicação e inclusão no cotidiano escolar`,
      carga_horaria: 8,
    })),
  );
}

function certificado(extra: Partial<Certificado> = {}): Certificado {
  return {
    id: 1,
    inscricao_id: 1,
    codigo_validacao: "ABCD1234WXYZ",
    emitido_em: "2026-11-10T15:00:00.000Z",
    nome: "Fabiano da Silva",
    cpf: "11144477735",
    curso_titulo: "Curso de Capacitação para Cuidador / Profissional de Apoio Escolar",
    carga_horaria: 180,
    municipio: "Gurjão",
    data_inicio_curso: "2026-07-01",
    data_fim_curso: "2026-09-30",
    modulos: modulos(5),
    texto_complementar: "O referido curso foi ofertado na modalidade híbrida.",
    municipio_uf: "PB",
    secretario_nome: "Maria José de Araújo",
    secretario_cargo: "Secretária de Educação",
    logo_municipio_chave: "logo.png",
    assinatura_secretario_chave: "assinatura.jpg",
    evolucao_assinante_nome: null,
    evolucao_assinante_cargo: null,
    evolucao_assinatura_chave: "evolucao.png",
    ...extra,
  };
}

/** Todas as imagens estão disponíveis (PNG/JPEG de 1×1). */
const carregarTudo = async (chave: string) =>
  chave.endsWith(".jpg") ? { tipo: "image/jpeg", dados: JPEG } : { tipo: "image/png", dados: PNG };

const textoDe = (trechos: { texto: string }[]) => trechos.map((t) => t.texto).join("");

async function abrir(bytes: Uint8Array) {
  return PDFDocument.load(bytes, { updateMetadata: false });
}

/** Nomes das fontes e quantidade de imagens embutidas no PDF. */
function inventario(pdf: PDFDocument) {
  const fontes = new Set<string>();
  const imagens = new Set<unknown>();
  const mascaras = new Set<unknown>();
  for (const [ref, obj] of pdf.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFRawStream ? obj.dict : obj instanceof PDFDict ? obj : null;
    if (!dict) continue;
    const tipo = dict.get(PDFName.of("Type"));
    const subtipo = dict.get(PDFName.of("Subtype"));
    if (tipo === PDFName.of("Font")) {
      const base = dict.get(PDFName.of("BaseFont"));
      if (base instanceof PDFName) fontes.add(base.decodeText().replace(/^[A-Z]{6}\+/, ""));
    }
    if (subtipo === PDFName.of("Image")) {
      imagens.add(ref);
      // PNG com transparência vira imagem + máscara (SMask): conta uma só.
      const mascara = dict.get(PDFName.of("SMask"));
      if (mascara) mascaras.add(mascara);
    }
  }
  return { fontes, imagens: [...imagens].filter((r) => !mascaras.has(r)).length };
}

beforeEach(limparBanco);

describe("texto do certificado", () => {
  it("título começando com “Curso” não repete a palavra", () => {
    const t = textoDe(trechosCertificado(certificado()));
    expect(t).toBe(
      "portador(a) do CPF nº 111.444.777-35, concluiu com aproveitamento o Curso de Capacitação para Cuidador / " +
        "Profissional de Apoio Escolar, realizado no período de julho a setembro de 2026, com carga horária total " +
        "de 180 (cento e oitenta) horas.",
    );
  });

  it("outros títulos ganham “o curso”, e o negrito fica no lugar certo", () => {
    const trechos = trechosCertificado(certificado({ curso_titulo: "Formação em Educação Inclusiva" }));
    expect(textoDe(trechos)).toContain("concluiu com aproveitamento o curso Formação em Educação Inclusiva,");
    expect(trechos.filter((t) => t.negrito).map((t) => t.texto)).toEqual([
      "concluiu com aproveitamento",
      "Formação em Educação Inclusiva",
      "180 (cento e oitenta) horas",
    ]);
  });

  it("sem período, vai direto para a carga horária; acima de 999 h só o número", () => {
    const t = textoDe(
      trechosCertificado(certificado({ data_inicio_curso: null, data_fim_curso: null, carga_horaria: 1200 })),
    );
    expect(t).toContain("Escolar, com carga horária total de 1200 horas.");
    expect(t).not.toContain("realizado");
  });

  it("local e data da emissão no fuso de Fortaleza", () => {
    expect(localEData(certificado())).toBe("Gurjão-PB, 10 de novembro de 2026.");
    // 01h UTC do dia 1º ainda é dia 31 em Fortaleza; sem UF (certificado antigo).
    expect(localEData(certificado({ emitido_em: "2026-11-01T01:00:00.000Z", municipio_uf: null }))).toBe(
      "Gurjão, 31 de outubro de 2026.",
    );
  });

  it("assinatura do(a) secretário(a), com e sem nome cadastrado", () => {
    expect(assinaturaSecretario(certificado())).toEqual({
      nome: "Maria José de Araújo",
      cargo: "Secretária de Educação de Gurjão-PB",
    });
    expect(assinaturaSecretario(certificado({ secretario_nome: "  ", secretario_cargo: null }))).toEqual({
      nome: "Secretário(a) Municipal de Educação",
      cargo: "Gurjão-PB",
    });
  });

  it("tamanho do nome diminui até caber, com piso", () => {
    expect(tamanhoDoNome((t) => t * 10)).toBe(40); // 400 px cabe em 920
    expect(tamanhoDoNome((t) => t * 30)).toBe(30); // 900 px
    expect(tamanhoDoNome((t) => t * 100)).toBe(22); // nunca cabe: piso
  });

  it("nome no rodapé do verso: diminui a letra e, se preciso, abrevia", () => {
    // "Cabe" se nome.length × tamanho ≤ limite.
    const ate = (limite: number) => (n: string, t: number) => n.length * t <= limite;
    expect(encaixarNome("ANA SOUZA", ate(1000))).toEqual({ nome: "ANA SOUZA", tamanho: 12.5 });
    expect(encaixarNome("ANA SOUZA", ate(9 * 11))).toEqual({ nome: "ANA SOUZA", tamanho: 11 });
    expect(encaixarNome("MARIA DAS GRAÇAS CONCEIÇÃO", ate(17 * 10.5))).toEqual({
      nome: "MARIA DAS GRAÇAS…",
      tamanho: 10.5,
    });
    // Uma palavra só nunca some.
    expect(encaixarNome("MARIA", ate(1)).nome).toBe("MARIA");
  });
});

describe("PDF do certificado", () => {
  it("frente e verso com as fontes do layout, imagens e metadados", async () => {
    const bytes = await gerarCertificadoPdf(certificado(), URL_VALIDACAO, carregarTudo);
    expect(bytes.length).toBeLessThan(500 * 1024);
    const pdf = await abrir(bytes);
    expect(pdf.getPageCount()).toBe(2);
    expect(pdf.getTitle()).toBe(
      "Certificado — Fabiano da Silva — Curso de Capacitação para Cuidador / Profissional de Apoio Escolar",
    );
    const { width, height } = pdf.getPage(0).getSize();
    expect(Math.round(width)).toBe(842); // A4 paisagem
    expect(Math.round(height)).toBe(595);

    const { fontes, imagens } = inventario(pdf);
    for (const f of ["Sora-Bold", "Sora-ExtraBold", "AtkinsonHyperlegible-Regular", "AtkinsonHyperlegible-Bold"]) {
      expect([...fontes].some((n) => n.startsWith(f))).toBe(true);
    }
    // Logo da Evolução + logo da prefeitura + 2 assinaturas.
    expect(imagens).toBe(4);
  });

  it("sem logo e assinaturas, sai só com a logo da Evolução", async () => {
    const pdf = await abrir(
      await gerarCertificadoPdf(
        certificado({ logo_municipio_chave: null, assinatura_secretario_chave: null, evolucao_assinatura_chave: null }),
        URL_VALIDACAO,
        carregarTudo,
      ),
    );
    expect(inventario(pdf).imagens).toBe(1);
  });

  it("imagem que sumiu do banco não impede a geração", async () => {
    const pdf = await abrir(await gerarCertificadoPdf(certificado(), URL_VALIDACAO, async () => null));
    expect(pdf.getPageCount()).toBe(2);
    expect(inventario(pdf).imagens).toBe(1);
  });

  it("certificado antigo (sem módulos nem dados novos) sai só com a frente", async () => {
    const antigo = certificado({
      modulos: null,
      texto_complementar: null,
      municipio_uf: null,
      secretario_nome: null,
      secretario_cargo: null,
      logo_municipio_chave: null,
      assinatura_secretario_chave: null,
      evolucao_assinatura_chave: null,
    });
    const pdf = await abrir(await gerarCertificadoPdf(antigo, URL_VALIDACAO));
    expect(pdf.getPageCount()).toBe(1);
  });

  it("muitos módulos: o verso continua em outras páginas", async () => {
    const bytes = await gerarCertificadoPdf(certificado({ modulos: modulos(25) }), URL_VALIDACAO, carregarTudo);
    expect(bytes.length).toBeLessThan(500 * 1024);
    expect((await abrir(bytes)).getPageCount()).toBeGreaterThanOrEqual(3);
  });

  it("nome e título muito longos não quebram a geração", async () => {
    const pdf = await abrir(
      await gerarCertificadoPdf(
        certificado({
          nome: "Maria das Graças Conceição de Albuquerque Cavalcanti Wanderley de Vasconcelos Bezerra",
          curso_titulo: `Curso de ${"Formação Continuada em Educação Especial na Perspectiva Inclusiva ".repeat(3)}`,
          texto_complementar: "Texto complementar longo. ".repeat(20),
        }),
        URL_VALIDACAO,
        carregarTudo,
      ),
    );
    expect(pdf.getPageCount()).toBe(2);
  });
});

// ---------------------------------------------------------------------------
// Assinatura da Evolução no painel
// ---------------------------------------------------------------------------

function enviar(path: string, campos: Record<string, string | File>, comAcesso = true) {
  const corpo = new FormData();
  for (const [k, v] of Object.entries(campos)) corpo.append(k, v);
  return app.request(
    path,
    { method: "POST", headers: comAcesso ? { ...ACESSO, Origin: ORIGEM } : { Origin: ORIGEM }, body: corpo },
    env,
  );
}

const get = (path: string) => app.request(path, { headers: ACESSO }, env);

async function assinaturaEvolucao() {
  const r = await env.DB.prepare("SELECT valor FROM configuracoes WHERE chave = 'evolucao_assinatura_chave'").first<{
    valor: string | null;
  }>();
  return r?.valor ?? null;
}

describe("tela da Evolução", () => {
  it("mostra os dados fixos, sem nada inline (CSP)", async () => {
    const res = await get("/admin/evolucao");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain("47.918.549/0001-23");
    expect(html).toContain('name="assinatura"');
    expect(html).not.toMatch(/\sstyle=|\son[a-z]+=/);
  });

  it("envia, troca e remove a assinatura", async () => {
    const res = await enviar("/admin/evolucao", { assinatura: arquivo(PNG, "assinatura.png") });
    expect(res.status).toBe(303);
    expect(res.headers.get("Location")).toBe("/admin/evolucao?ok=salvo");
    const chave = await assinaturaEvolucao();
    expect(chave).toMatch(/^[0-9a-f]{64}\.png$/);
    expect(await (await get("/admin/evolucao?ok=salvo")).text()).toContain("Alterações salvas.");

    // Enviar o formulário sem arquivo e sem marcar "remover" não apaga.
    await enviar("/admin/evolucao", {});
    expect(await assinaturaEvolucao()).toBe(chave);

    await enviar("/admin/evolucao", { assinatura: arquivo(JPEG, "assinatura.jpg", "image/jpeg") });
    expect(await assinaturaEvolucao()).toMatch(/\.jpg$/);

    await enviar("/admin/evolucao", { remover_assinatura: "1" });
    expect(await assinaturaEvolucao()).toBeNull();
  });

  it("recusa arquivo que não é imagem", async () => {
    const res = await enviar("/admin/evolucao", { assinatura: arquivo("não sou imagem", "x.png") });
    expect(res.status).toBe(422);
    expect(await assinaturaEvolucao()).toBeNull();
  });

  it("exige acesso ao painel", async () => {
    expect((await app.request("/admin/evolucao", {}, env)).status).toBe(403);
    expect((await enviar("/admin/evolucao", { remover_assinatura: "1" }, false)).status).toBe(403);
  });
});

describe("liberação dos certificados", () => {
  async function cursoComApto() {
    const id = await criarCurso({ slug: "c1" });
    const insc = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, ?)")
      .bind(insc, new Date().toISOString())
      .run();
    return { id, insc };
  }

  it("avisa o que falta antes de liberar, sem bloquear", async () => {
    const { id } = await cursoComApto();
    const html = await (await get(`/admin/cursos/${id}/inscritos`)).text();
    expect(html).toContain("Antes de liberar, confira:");
    expect(html).toContain("logo da prefeitura de Município Teste");
    expect(html).toContain("nome do(a) secretário(a) de Município Teste");
    expect(html).toContain("assinatura do(a) secretário(a) de Município Teste");
    expect(html).toContain("assinatura do responsável pela Evolução");

    // Com tudo cadastrado, o aviso some.
    const v = await validarImagem(arquivo(PNG, "imagem.png"));
    if (!v.ok) throw new Error(v.erro);
    const chave = await salvarImagem(env.DB, v.imagem, new Date().toISOString());
    await env.DB.prepare("UPDATE municipios SET secretario_nome = 'Maria', logo_chave = ?, assinatura_chave = ? WHERE id = ?")
      .bind(chave, chave, await garantirMunicipio())
      .run();
    await enviar("/admin/evolucao", { assinatura: arquivo(PNG, "assinatura.png") });
    expect(await (await get(`/admin/cursos/${id}/inscritos`)).text()).not.toContain("Antes de liberar");
  });

  it("congela a assinatura da Evolução na emissão", async () => {
    const { id, insc } = await cursoComApto();
    await enviar("/admin/evolucao", { assinatura: arquivo(PNG, "assinatura.png") });
    const chave = await assinaturaEvolucao();

    const liberar = await app.request(
      `/admin/cursos/${id}/certificados/liberar`,
      {
        method: "POST",
        headers: { ...ACESSO, Origin: ORIGEM, "Content-Type": "application/x-www-form-urlencoded" },
        body: "confirmar=sim",
      },
      env,
    );
    expect(liberar.status).toBe(303);

    // Trocar a assinatura depois não muda o certificado já emitido.
    await enviar("/admin/evolucao", { remover_assinatura: "1" });
    const cert = await env.DB.prepare("SELECT evolucao_assinatura_chave FROM certificados WHERE inscricao_id = ?")
      .bind(insc)
      .first<{ evolucao_assinatura_chave: string | null }>();
    expect(cert!.evolucao_assinatura_chave).toBe(chave);
  });
});

describe("página “Seu certificado” (PDF gerado no navegador)", () => {
  const baixar = (slug: string, cpf: string) =>
    app.request(
      `/curso/${slug}/certificado`,
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM },
        body: new URLSearchParams({ cpf }).toString(),
      },
      env,
    );

  async function cursoLiberado(nome = "Ana Souza") {
    const id = await criarCurso({ slug: "c1" });
    const insc = await inserirInscricao(id, { nome, cpf: "52998224725" });
    await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, ?)")
      .bind(insc, new Date().toISOString())
      .run();
    await env.DB.prepare("UPDATE cursos SET certificados_liberados_em = ? WHERE id = ?")
      .bind(new Date().toISOString(), id)
      .run();
    return id;
  }

  it("entrega os dados e o script, sem nada inline (CSP)", async () => {
    await cursoLiberado();
    const res = await baixar("c1", "529.982.247-25");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const html = await res.text();
    expect(html).toContain('<script src="/js/certificado.js" defer=""></script>');
    expect(html).toContain("Gerando o PDF do certificado");
    expect(html).not.toMatch(/\sstyle=|\son[a-z]+=/);
    // Único <script> sem src é o bloco de dados (não executa).
    const semSrc = [...html.matchAll(/<script(?![^>]*\ssrc=)([^>]*)>/g)].map((m) => m[1]);
    expect(semSrc).toEqual([' type="application/json" id="dados-certificado"']);
  });

  it("nome com </script> não fecha o bloco de dados", async () => {
    await cursoLiberado("Ana </script><script>alert(1)</script> & Cia");
    const html = await (await baixar("c1", "52998224725")).text();
    expect(html).not.toContain("<script>alert(1)");
    expect(dadosDoCertificado(html).certificado.nome).toBe("Ana </script><script>alert(1)</script> & Cia");
  });

  it("leva logo e assinaturas do certificado, e o PDF sai igual ao do servidor", async () => {
    const id = await cursoLiberado();
    const v = await validarImagem(arquivo(PNG, "logo.png"));
    if (!v.ok) throw new Error(v.erro);
    const chave = await salvarImagem(env.DB, v.imagem, new Date().toISOString());
    await env.DB.prepare("UPDATE municipios SET logo_chave = ?, assinatura_chave = ?, secretario_nome = 'Maria' WHERE id = ?")
      .bind(chave, chave, await garantirMunicipio())
      .run();

    const dados = dadosDoCertificado(await (await baixar("c1", "52998224725")).text());
    expect(Object.keys(dados.imagens)).toEqual([chave]);
    expect(dados.imagens[chave]!.tipo).toBe("image/png");
    expect(dados.certificado.curso_titulo).toBe("Curso c1");

    // O navegador faz exatamente isto (src/cliente/certificado.ts).
    const bytes = Uint8Array.from(atob(dados.imagens[chave]!.base64), (ch) => ch.charCodeAt(0));
    expect(bytes).toEqual(PNG);
    const pdf = await abrir(
      await gerarCertificadoPdf(dados.certificado, dados.urlValidacao, async (k) =>
        dados.imagens[k] ? { tipo: dados.imagens[k]!.tipo, dados: bytes } : null,
      ),
    );
    expect(pdf.getTitle()).toBe("Certificado — Ana Souza — Curso c1");
    // Evolução + prefeitura + assinatura do secretário.
    expect(inventario(pdf).imagens).toBe(3);
    expect(id).toBeGreaterThan(0);
  });
});
