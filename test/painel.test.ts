import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { criarCurso, garantirMunicipio, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";
const get = async (path: string) => (await app.request(path, { headers: ACESSO }, env)).text();

async function gerarRelacao(cursoId: number) {
  await app.request(
    `/admin/cursos/${cursoId}/relacoes`,
    {
      method: "POST",
      headers: { ...ACESSO, Origin: ORIGEM, "Content-Type": "application/x-www-form-urlencoded" },
      body: "confirmar=sim",
    },
    env,
  );
}

/** Um curso de cada situação; retorna os ids. */
async function cenario() {
  const gurjao = await garantirMunicipio("Gurjão", "gurjao");
  const mae = await garantirMunicipio("Mãe d'Água", "mae-dagua");
  const ids = {
    aberto: await criarCurso({ slug: "alfabetizacao-aberta", fim: 20 }),
    esgotado: await criarCurso({ slug: "lotado", fim: 20, vagas: 1 }),
    futuro: await criarCurso({ slug: "gestao-futura", inicio: 5, fim: 30 }),
    pendente: await criarCurso({ slug: "encerrado-sem-relacao", inicio: -30, fim: -1 }),
    comRelacao: await criarCurso({ slug: "encerrado-com-relacao", inicio: -30, fim: -1 }),
    inativo: await criarCurso({ slug: "inativo", ativo: 0 }),
  };
  await env.DB.batch([
    env.DB.prepare("UPDATE cursos SET municipio_id = ? WHERE id IN (?, ?, ?)").bind(gurjao, ids.aberto, ids.esgotado, ids.pendente),
    env.DB.prepare("UPDATE cursos SET municipio_id = ? WHERE id IN (?, ?, ?)").bind(mae, ids.futuro, ids.comRelacao, ids.inativo),
    env.DB.prepare("UPDATE cursos SET titulo = 'Formação em Alfabetização' WHERE id = ?").bind(ids.aberto),
  ]);
  await inserirInscricao(ids.aberto, { nome: "Ana Souza", cpf: "52998224725" });
  await inserirInscricao(ids.aberto, { nome: "Bruno Lima", cpf: "11144477735" });
  await inserirInscricao(ids.esgotado, { nome: "Carla Dias", cpf: "12345678909" });
  await gerarRelacao(ids.comRelacao);
  return ids;
}

/** Slugs de curso listados na tabela, na ordem. */
const slugsListados = (html: string) => [...html.matchAll(/<small>\/curso\/([a-z0-9-]+)<\/small>/g)].map((m) => m[1]);

beforeEach(limparBanco);

describe("lista de cursos do painel", () => {
  it("resumo: cursos abertos, inscritos neles e relação pendente", async () => {
    await cenario();
    const html = await get("/admin");
    expect(html).toContain('<dt>Inscrições abertas</dt><dd class="verde">2 cursos</dd>');
    expect(html).toContain("<dt>Inscritos nos cursos abertos</dt><dd>3</dd>");
    expect(html).toContain('<dt>Relação pendente</dt><dd class="laranja">1 curso</dd>');
  });

  it("situação: 'gerar relação' só para encerrado sem relação", async () => {
    await cenario();
    const html = await get("/admin");
    expect(html.match(/Encerradas · gerar relação/g)).toHaveLength(1);
    expect(html).toContain('<span class="pilula situacao-encerradas">Encerradas</span>');
    expect(html).toContain('<span class="pilula situacao-esgotadas">Esgotadas</span>');
    expect(html).toContain('<span class="pilula situacao-inativo">Inativo</span>');
    expect(html).toContain("abre em <strong>");
    expect(html).toContain("encerrou em <strong>");
  });

  it("barra de vagas e aviso de lotado", async () => {
    await cenario();
    const html = await get("/admin");
    expect(html).toMatch(/\/ 1 · lotado<\/span><meter min="0" max="1" value="1"/);
  });

  it("filtra por situação", async () => {
    await cenario();
    expect(slugsListados(await get("/admin?situacao=abertas")).sort()).toEqual(["alfabetizacao-aberta", "lotado"]);
    expect(slugsListados(await get("/admin?situacao=em_breve"))).toEqual(["gestao-futura"]);
    expect(slugsListados(await get("/admin?situacao=encerradas")).sort()).toEqual([
      "encerrado-com-relacao",
      "encerrado-sem-relacao",
    ]);
    expect(slugsListados(await get("/admin?situacao=inativos"))).toEqual(["inativo"]);
    // Valor desconhecido é ignorado.
    expect(slugsListados(await get("/admin?situacao=xyz"))).toHaveLength(6);
  });

  it("filtra por busca (sem acento) e por município, combinados", async () => {
    await cenario();
    expect(slugsListados(await get("/admin?q=formacao%20alfab"))).toEqual(["alfabetizacao-aberta"]);
    expect(slugsListados(await get("/admin?q=encerrado"))).toHaveLength(2);
    expect(slugsListados(await get("/admin?municipio=mae-dagua")).sort()).toEqual([
      "encerrado-com-relacao",
      "gestao-futura",
      "inativo",
    ]);
    const combinado = await get("/admin?municipio=gurjao&situacao=encerradas");
    expect(slugsListados(combinado)).toEqual(["encerrado-sem-relacao"]);
    expect(combinado).toContain("Mostrando 1 de 6 cursos");
  });

  it("chips de situação preservam busca e município", async () => {
    await cenario();
    const html = await get("/admin?q=curso&municipio=gurjao");
    expect(html).toContain('href="/admin?q=curso&amp;municipio=gurjao&amp;situacao=abertas"');
    expect(html).toContain('href="/admin?q=curso&amp;municipio=gurjao" class="chip" aria-current="true"');
  });

  it("sem resultado: mensagem e link para limpar", async () => {
    await cenario();
    const html = await get("/admin?q=nada-assim");
    expect(html).toContain("Nenhum curso com esses filtros.");
    expect(html).toContain('<a href="/admin">Limpar filtros</a>');
  });
});

describe("página do curso no painel", () => {
  it("resumo, chip de situação e atalhos", async () => {
    const ids = await cenario();
    const aberto = await get(`/admin/cursos/${ids.aberto}/inscritos`);
    expect(aberto).toMatch(/<span class="pilula situacao-abertas">Inscrições abertas até \d{2}\/\d{2} às \d{2}h\d{2}<\/span>/);
    expect(aberto).toContain("<dt>Relações geradas</dt><dd>Nenhuma</dd>");
    expect(aberto).toContain("<dt>Certificados</dt><dd>Não liberados</dd>");
    expect(aberto).toContain('<a href="#inscritos">Inscritos (2)</a>');
    expect(aberto).toContain("Mostrando 2 de 2 inscritos");
    expect(aberto).toContain('<td class="numero">001</td>');

    const comRelacao = await get(`/admin/cursos/${ids.comRelacao}/inscritos`);
    expect(comRelacao).toMatch(/<dt>Relações geradas<\/dt><dd>1<small> · última em \d{2}\/\d{2}<\/small><\/dd>/);
    expect(comRelacao).toContain("Nº 1</strong> · 0 inscritos");
  });
});

describe("visual do painel", () => {
  it("menu marca a página atual", async () => {
    await cenario();
    expect(await get("/admin")).toContain('<a href="/admin" aria-current="page">Cursos</a>');
    expect(await get("/admin/municipios")).toContain('<a href="/admin/municipios" aria-current="page">Municípios</a>');
  });

  it("todas as telas usam painel.css e nada inline (CSP)", async () => {
    const ids = await cenario();
    const m = (await env.DB.prepare("SELECT id FROM municipios LIMIT 1").first<{ id: number }>())!.id;
    const paginas = [
      "/admin",
      "/admin?situacao=encerradas",
      "/admin/cursos/novo",
      `/admin/cursos/${ids.aberto}/editar`,
      `/admin/cursos/${ids.aberto}/inscritos`,
      `/admin/cursos/${ids.comRelacao}/inscritos`,
      "/admin/municipios",
      "/admin/municipios/novo",
      `/admin/municipios/${m}/editar`,
    ];
    for (const p of paginas) {
      const html = await get(p);
      expect(html, p).toContain('href="/css/painel.css"');
      expect(html, p).not.toContain("estilo.css");
      expect(html, p).not.toMatch(/\sstyle=/);
      expect(html, p).not.toMatch(/\son[a-z]+=/);
      expect(html, p).toContain('<meta name="robots" content="noindex, nofollow"/>');
    }
  });
});
