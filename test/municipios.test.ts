import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { gerarSlug } from "../src/lib/texto";
import { ACESSO } from "./acesso-teste";
import { criarCurso, garantirMunicipio, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";

// Imagens mínimas válidas (1×1 pixel).
const PNG = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="),
  (c) => c.charCodeAt(0),
);
const JPEG = Uint8Array.from(
  atob(
    "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=",
  ),
  (c) => c.charCodeAt(0),
);

function arquivo(bytes: Uint8Array | string, nome: string, tipo = "image/png") {
  return new File([bytes], nome, { type: tipo });
}

function enviar(path: string, campos: Record<string, string | File>, comAcesso = true) {
  const corpo = new FormData();
  for (const [k, v] of Object.entries(campos)) corpo.append(k, v);
  return app.request(
    path,
    { method: "POST", headers: comAcesso ? { ...ACESSO, Origin: ORIGEM } : { Origin: ORIGEM }, body: corpo },
    env,
  );
}

const get = (path: string, comAcesso = true) => app.request(path, comAcesso ? { headers: ACESSO } : {}, env);

async function municipio(slug: string) {
  return env.DB.prepare("SELECT * FROM municipios WHERE slug = ?").bind(slug).first<Record<string, any>>();
}

beforeEach(limparBanco);

describe("slug a partir do nome", () => {
  it("tira acentos, apóstrofos e pontuação", () => {
    expect(gerarSlug("Mãe d'Água")).toBe("mae-dagua");
    expect(gerarSlug("  São José do Brejo do Cruz ")).toBe("sao-jose-do-brejo-do-cruz");
    expect(gerarSlug("Olho d’Água (PB)")).toBe("olho-dagua-pb");
  });
});

describe("cadastro de município", () => {
  it("cria com slug gerado, UF e cargo padrão", async () => {
    const res = await enviar("/admin/municipios", { nome: "Mãe d'Água", uf: "", slug: "", secretario_nome: "" });
    expect(res.status).toBe(303);
    expect(await municipio("mae-dagua")).toMatchObject({
      nome: "Mãe d'Água",
      uf: "PB",
      secretario_nome: null,
      secretario_cargo: "Secretário(a) Municipal de Educação",
      logo_chave: null,
    });
    const lista = await (await get("/admin/municipios?ok=criado")).text();
    expect(lista).toContain("Município cadastrado.");
    expect(lista).toContain("falta logo · falta secretário(a) · falta assinatura");
  });

  it("recusa slug ou nome+UF repetidos", async () => {
    await enviar("/admin/municipios", { nome: "Gurjão", slug: "gurjao" });
    const slugRepetido = await enviar("/admin/municipios", { nome: "Outro", slug: "gurjao" });
    expect(slugRepetido.status).toBe(422);
    expect(await slugRepetido.text()).toContain("Já existe um município com este endereço.");
    const nomeRepetido = await enviar("/admin/municipios", { nome: "Gurjão", slug: "gurjao-2" });
    expect(nomeRepetido.status).toBe(422);
    expect(await nomeRepetido.text()).toContain("Já existe “Gurjão – PB”.");
  });

  it("exige nome e UF válida", async () => {
    const res = await enviar("/admin/municipios", { nome: "", uf: "Paraíba" });
    expect(res.status).toBe(422);
    const html = await res.text();
    expect(html).toContain("Informe o nome do município.");
    expect(html).toContain("Use a sigla do estado com 2 letras");
  });

  it("painel de municípios exige acesso", async () => {
    expect((await get("/admin/municipios", false)).status).toBe(403);
    expect((await enviar("/admin/municipios", { nome: "X" }, false)).status).toBe(403);
  });

  it("menu do painel tem Cursos e Municípios", async () => {
    const html = await (await get("/admin")).text();
    expect(html).toContain('href="/admin/municipios"');
  });
});

describe("logo e assinatura", () => {
  async function comArquivos() {
    await enviar("/admin/municipios", {
      nome: "Gurjão",
      slug: "gurjao",
      secretario_nome: "Maria Silva",
      logo: arquivo(PNG, "logo.png"),
      assinatura: arquivo(JPEG, "assinatura.jpg", "image/jpeg"),
    });
    return (await municipio("gurjao"))!;
  }

  it("grava os arquivos com chave pelo conteúdo", async () => {
    const m = await comArquivos();
    expect(m.logo_chave).toMatch(/^[0-9a-f]{64}\.png$/);
    expect(m.assinatura_chave).toMatch(/^[0-9a-f]{64}\.jpg$/);
  });

  it("logo é pública com cache longo; assinatura só no painel", async () => {
    const m = await comArquivos();

    const logo = await get(`/arquivos/${m.logo_chave}`, false);
    expect(logo.status).toBe(200);
    expect(logo.headers.get("Content-Type")).toBe("image/png");
    expect(logo.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(new Uint8Array(await logo.arrayBuffer())).toEqual(PNG);

    expect((await get(`/arquivos/${m.assinatura_chave}`, false)).status).toBe(404);
    expect((await get(`/admin/arquivos/${m.assinatura_chave}`, false)).status).toBe(403);
    const noPainel = await get(`/admin/arquivos/${m.assinatura_chave}`);
    expect(noPainel.status).toBe(200);
    expect(noPainel.headers.get("Content-Type")).toBe("image/jpeg");
  });

  it("recusa SVG, arquivo renomeado, imagem corrompida e acima de 1 MB", async () => {
    const svg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>';
    const casos: [File, string][] = [
      [arquivo(svg, "logo.svg", "image/svg+xml"), "Envie uma imagem PNG ou JPEG"],
      [arquivo(svg, "logo.png", "image/png"), "Envie uma imagem PNG ou JPEG"],
      [arquivo(Uint8Array.from([...PNG.slice(0, 8), 1, 2, 3]), "quebrada.png"), "Não foi possível ler a imagem"],
      [arquivo(new Uint8Array(1024 * 1024 + 1), "grande.png"), "passa de 1 MB"],
    ];
    const contar = async () =>
      (await env.DB.prepare("SELECT COUNT(*) AS n FROM arquivos").first<{ n: number }>())!.n;
    const antes = await contar(); // arquivos de outros testes não são apagados
    for (const [logo, mensagem] of casos) {
      const res = await enviar("/admin/municipios", { nome: "Gurjão", logo });
      expect(res.status).toBe(422);
      const html = await res.text();
      expect(html).toContain(mensagem);
      expect(html).toContain('value="Gurjão"'); // texto digitado é mantido
    }
    expect(await municipio("gurjao")).toBeNull();
    expect(await contar()).toBe(antes);
  });

  it("remover a logo tira a referência, mas o arquivo continua guardado", async () => {
    const m = await comArquivos();
    const res = await enviar(`/admin/municipios/${m.id}`, { nome: "Gurjão", slug: "gurjao", remover_logo: "1" });
    expect(res.status).toBe(303);
    const depois = (await municipio("gurjao"))!;
    expect(depois.logo_chave).toBeNull();
    expect(depois.assinatura_chave).toBe(m.assinatura_chave); // sem arquivo novo: mantém
    expect((await get(`/arquivos/${m.logo_chave}`, false)).status).toBe(404);
    const guardado = await env.DB.prepare("SELECT 1 AS ok FROM arquivos WHERE chave = ?").bind(m.logo_chave).first();
    expect(guardado).toEqual({ ok: 1 });
  });

  it("arquivos não podem ser alterados nem apagados no banco", async () => {
    const m = await comArquivos();
    await expect(env.DB.prepare("DELETE FROM arquivos WHERE chave = ?").bind(m.logo_chave).run()).rejects.toThrow(
      /não pode ser excluído/,
    );
    await expect(
      env.DB.prepare("UPDATE arquivos SET tamanho = 1 WHERE chave = ?").bind(m.logo_chave).run(),
    ).rejects.toThrow(/não pode ser alterado/);
  });

  it("rotas de arquivo recusam chaves fora do formato", async () => {
    expect((await get("/arquivos/../../etc", false)).status).toBe(404);
    expect((await get("/arquivos/abc.png", false)).status).toBe(404);
  });
});

describe("curso ligado ao município", () => {
  const formCurso = (municipioId: string) => ({
    titulo: "Curso X",
    slug: "curso-x",
    carga_horaria: "40",
    municipio_id: municipioId,
    inicio_inscricoes: "2027-01-10T08:00",
    fim_inscricoes: "2027-01-31T23:59",
    ativo: "1",
  });

  it("exige escolher um município existente", async () => {
    const vazio = await enviar("/admin/cursos", formCurso(""));
    expect(vazio.status).toBe(422);
    expect(await vazio.text()).toContain("Escolha o município.");
    const inexistente = await enviar("/admin/cursos", formCurso("999"));
    expect(inexistente.status).toBe(422);
    expect(await inexistente.text()).toContain("Município não encontrado.");
  });

  it("formulário do curso lista os municípios", async () => {
    await garantirMunicipio("Gurjão", "gurjao");
    const html = await (await get("/admin/cursos/novo")).text();
    expect(html).toContain('name="municipio_id"');
    expect(html).toContain("Gurjão – PB");
  });

  it("renomear o município aparece no curso, mas não na relação já gerada", async () => {
    const id = await criarCurso({ slug: "c1" });
    await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await app.request(
      `/admin/cursos/${id}/relacoes`,
      {
        method: "POST",
        headers: { ...ACESSO, Origin: ORIGEM, "Content-Type": "application/x-www-form-urlencoded" },
        body: "confirmar=sim",
      },
      env,
    );

    const m = (await municipio("municipio-teste"))!;
    expect((await enviar(`/admin/municipios/${m.id}`, { nome: "Nome Novo", slug: "municipio-teste" })).status).toBe(303);

    expect(await (await app.request("/curso/c1", {}, env)).text()).toContain("Nome Novo");
    const curso = await env.DB.prepare("SELECT municipio FROM cursos WHERE id = ?").bind(id).first();
    expect(curso).toEqual({ municipio: "Nome Novo" }); // coluna antiga em dia

    const rel = await env.DB.prepare("SELECT snapshot FROM relacoes WHERE curso_id = ?").bind(id).first<{ snapshot: string }>();
    expect(JSON.parse(rel!.snapshot).curso.municipio).toBe("Município Teste");
  });
});

describe("filtro de município na home", () => {
  async function doisMunicipios() {
    const a = await garantirMunicipio("Gurjão", "gurjao");
    const b = await garantirMunicipio("Mãe d'Água", "mae-dagua");
    await garantirMunicipio("Sem Cursos", "sem-cursos");
    const c1 = await criarCurso({ slug: "curso-a" });
    const c2 = await criarCurso({ slug: "curso-b" });
    await env.DB.batch([
      env.DB.prepare("UPDATE cursos SET municipio_id = ? WHERE id = ?").bind(a, c1),
      env.DB.prepare("UPDATE cursos SET municipio_id = ? WHERE id = ?").bind(b, c2),
    ]);
  }

  it("lista só municípios com cursos ativos", async () => {
    await doisMunicipios();
    const html = await (await app.request("/", {}, env)).text();
    expect(html).toContain('<option value="gurjao"');
    expect(html).toContain('<option value="mae-dagua"');
    expect(html).not.toContain("sem-cursos");
  });

  it("filtra pelos cursos do município escolhido", async () => {
    await doisMunicipios();
    const html = await (await app.request("/?municipio=gurjao", {}, env)).text();
    expect(html).toContain("Cursos em Gurjão");
    expect(html).toContain("/curso/curso-a");
    expect(html).not.toContain("/curso/curso-b");
  });

  it("município desconhecido mostra todos", async () => {
    await doisMunicipios();
    const html = await (await app.request("/?municipio=nao-existe", {}, env)).text();
    expect(html).toContain("/curso/curso-a");
    expect(html).toContain("/curso/curso-b");
  });
});
