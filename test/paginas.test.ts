import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/index";
import { ACESSO } from "./acesso-teste";
import { ateBloquear, criarCurso, inserirInscricao, limparBanco } from "./util";

const ORIGEM = "http://localhost";
const FORM = { "Content-Type": "application/x-www-form-urlencoded", Origin: ORIGEM };

const pagina = async (path: string) => (await app.request(path, {}, env)).text();

function post(path: string, campos: Record<string, string>, headers: Record<string, string> = {}) {
  return app.request(path, { method: "POST", headers: { ...FORM, ...headers }, body: new URLSearchParams(campos).toString() }, env);
}

async function marcarApto(inscricaoId: number) {
  await env.DB.prepare("INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em) VALUES (?, 1, 'x')").bind(inscricaoId).run();
}

async function liberar(cursoId: number) {
  await app.request(
    `/admin/cursos/${cursoId}/certificados/liberar`,
    { method: "POST", headers: { ...FORM, ...ACESSO }, body: "confirmar=sim" },
    env,
  );
}

beforeEach(limparBanco);

describe("página do curso: cartão do prazo", () => {
  it("abertas: data, hora, vagas e botão de inscrição", async () => {
    await criarCurso({ slug: "aberto", vagas: 10 });
    const html = await pagina("/curso/aberto");
    expect(html).toContain("Inscrições abertas até");
    expect(html).toMatch(/class="prazo-hora">às \d{2}h\d{2}</);
    expect(html).toContain("<strong>10 de 10</strong>");
    expect(html).toMatch(/<meter min="0" max="10" value="0"/);
    expect(html).toContain('href="#inscricao" class="btn btn-claro btn-grande">Fazer minha inscrição');
    expect(html).toContain("Garanta sua vaga");
  });

  it("sem limite de vagas não mostra a barra", async () => {
    await criarCurso({ slug: "livre" });
    expect(await pagina("/curso/livre")).not.toContain("<meter");
  });

  it("em breve: data de abertura e sem formulário", async () => {
    await criarCurso({ slug: "futuro", inicio: 5, fim: 30 });
    const html = await pagina("/curso/futuro");
    expect(html).toContain("Inscrições abrem em");
    expect(html).toContain("Ficam abertas até");
    expect(html).not.toContain("<form");
  });

  it("encerradas: com certificado liberado, o download ocupa o topo", async () => {
    const id = await criarCurso({ slug: "passado", inicio: -30, fim: -1 });
    expect(await pagina("/curso/passado")).toContain("Inscrições encerradas em");
    expect(await pagina("/curso/passado")).not.toContain("Baixe seu certificado");
    await liberar(id);
    const html = await pagina("/curso/passado");
    expect(html).toContain("Baixe seu certificado</h2>");
    expect(html).toContain("Certificados disponíveis");
    expect(html.match(/action="\/curso\/passado\/certificado"/g)).toHaveLength(1);
    expect(html.match(/id="certificado"/g)).toHaveLength(1);
    expect(html).not.toContain("Inscrições encerradas");
    expect(html).not.toContain("Inscrições abertas");
  });

  it("esgotadas: aviso no cartão", async () => {
    const id = await criarCurso({ slug: "lotado", vagas: 1 });
    await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    const html = await pagina("/curso/lotado");
    expect(html).toContain("Todas as vagas foram preenchidas.");
    expect(html).toContain("<strong>0 de 1</strong>");
  });

  it("formulário com campos pareados e município com UF", async () => {
    await criarCurso({ slug: "aberto" });
    const html = await pagina("/curso/aberto");
    expect(html.match(/class="par"/g)).toHaveLength(2);
    expect(html).toContain("Cada CPF pode se inscrever uma única vez neste curso.");
    expect(html).toContain("Município Teste-PB");
  });
});

describe("certificados por CPF (POST /certificados)", () => {
  /** Curso encerrado com a regra de aptos (a usada em cursos reais). */
  async function cursoEncerrado(slug: string) {
    const id = await criarCurso({ slug, inicio: -30, fim: -1 });
    await env.DB.prepare("UPDATE cursos SET regra_certificado = 'concluinte_marcado' WHERE id = ?").bind(id).run();
    return id;
  }

  async function cenario() {
    // Liberado e apta → aparece.
    const a = await cursoEncerrado("apto");
    await marcarApto(await inserirInscricao(a, { nome: "Ana Souza", cpf: "52998224725" }));
    await liberar(a);
    // Liberado, mas a Ana não está apta → não aparece.
    const b = await cursoEncerrado("nao-apto");
    await inserirInscricao(b, { nome: "Ana Souza", cpf: "52998224725" });
    await liberar(b);
    // Apta, mas ainda não liberado → não aparece.
    const c = await cursoEncerrado("nao-liberado");
    await marcarApto(await inserirInscricao(c, { nome: "Ana Souza", cpf: "52998224725" }));
    // Carla: inscrita só em curso liberado onde não está apta.
    await inserirInscricao(b, { nome: "Carla Dias", cpf: "86288366757" });
  }

  it("lista só os cursos com certificado disponível, com download por POST", async () => {
    await cenario();
    const res = await post("/certificados", { cpf: "529.982.247-25" });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    const html = await res.text();
    expect(html).toContain("Encontramos 1 certificado disponível.");
    expect(html).toContain('<form method="post" action="/curso/apto/certificado">');
    expect(html).not.toContain("nao-apto");
    expect(html).not.toContain("nao-liberado");
    // CPF nunca vai para URL (só em campo oculto do formulário POST).
    expect(html).not.toMatch(/href="[^"]*cpf=/);
    expect(html).toContain('<input type="hidden" name="cpf" value="529.982.247-25"/>');
  });

  it("o download a partir da lista funciona", async () => {
    await cenario();
    const res = await post("/curso/apto/certificado", { cpf: "529.982.247-25" });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('id="dados-certificado"');
  });

  it("mesma resposta para CPF não inscrito e inscrito sem certificado", async () => {
    await cenario();
    const naoInscrito = await (await post("/certificados", { cpf: "123.456.789-09" })).text();
    const inscritoSemCert = await (await post("/certificados", { cpf: "862.883.667-57" })).text();
    expect(naoInscrito).toContain("Não há certificado disponível para este CPF.");
    // Ignorando o CPF repetido no campo de nova busca, as páginas são iguais.
    const corpo = (h: string) => h.slice(h.indexOf("<main"), h.indexOf("</main>")).replace(/value="[^"]*"/g, "");
    expect(corpo(inscritoSemCert)).toBe(corpo(naoInscrito));
  });

  it("CPF inválido: 422 sem consultar", async () => {
    const res = await post("/certificados", { cpf: "123.456.789-00" });
    expect(res.status).toBe(422);
    expect(await res.text()).toContain("CPF inválido");
  });

  it("aplica o limite de tentativas", async () => {
    const ip = { "CF-Connecting-IP": "198.51.100.7" };
    const { tentativas, resposta } = await ateBloquear(() => post("/certificados", { cpf: "123.456.789-09" }, ip));
    expect(resposta.status).toBe(429);
    expect(tentativas).toBeGreaterThan(30);
  });
});

describe("páginas públicas no visual novo, sem nada inline (CSP)", () => {
  it("nenhuma página pública usa style= ou on...= inline", async () => {
    await criarCurso({ slug: "aberto", vagas: 5 });
    const id = await criarCurso({ slug: "fim", inicio: -30, fim: -1 });
    const ia = await inserirInscricao(id, { nome: "Ana Souza", cpf: "52998224725" });
    await marcarApto(ia);
    await liberar(id);
    const codigo = (await env.DB.prepare("SELECT codigo_validacao FROM certificados").first<{ codigo_validacao: string }>())!
      .codigo_validacao;

    const respostas = [
      await app.request("/", {}, env),
      await app.request("/curso/aberto", {}, env),
      await app.request("/curso/fim", {}, env),
      await app.request("/privacidade", {}, env),
      await app.request("/validar", {}, env),
      await app.request(`/validar/${codigo}`, {}, env),
      await app.request("/validar/ABCD-1234-WXYZ", {}, env),
      await app.request("/nao-existe", {}, env),
      await post("/certificados", { cpf: "529.982.247-25" }),
      await post("/curso/aberto/inscricao", {
        nome: "Maria da Silva",
        cpf: "111.444.777-35",
        email: "maria@exemplo.com",
        whatsapp: "(83) 98765-4321",
        escola: "EMEF",
        funcao: "Professora",
        aceite_lgpd: "sim",
      }),
    ];
    for (const r of respostas) {
      const html = await r.text();
      expect(html, r.url).toContain('href="/css/site.css"');
      expect(html, r.url).not.toMatch(/\sstyle=/);
      expect(html, r.url).not.toMatch(/\son[a-z]+=/);
    }
  });

  it("confirmação de inscrição destaca o protocolo", async () => {
    await criarCurso({ slug: "aberto" });
    const html = await (
      await post("/curso/aberto/inscricao", {
        nome: "Maria da Silva",
        cpf: "111.444.777-35",
        email: "maria@exemplo.com",
        whatsapp: "(83) 98765-4321",
        escola: "EMEF",
        funcao: "Professora",
        aceite_lgpd: "sim",
      })
    ).text();
    expect(html).toContain('<div class="protocolo-grande"><small>Protocolo</small><strong>');
    expect(html).toContain("Tudo certo, Maria!");
    expect(html).toContain("***.444.777-**");
  });

  it("página de muitas tentativas usa o CSS do site", async () => {
    const { resposta } = await ateBloquear(() =>
      app.request("/validar/ABCD-1234-WXYZ", { headers: { "CF-Connecting-IP": "198.51.100.99" } }, env),
    );
    expect(resposta.status).toBe(429);
    expect(await resposta.text()).toContain('href="/css/site.css"');
  });
});
