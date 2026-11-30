import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import { atualizarCurso, buscarCursoPorId, criarCurso, listarTodosCursos, slugEmUso } from "../db/cursos";
import { agoraIso } from "../lib/datas";
import { textoLongo, texto, validarCurso } from "../lib/validacao";
import type { AppEnv } from "../tipos";
import { FormCurso, ListaCursos, VALORES_CURSO_NOVO, valoresDoCurso } from "../views/admin/Admin";
import { PaginaErro } from "../views/Paginas";

/**
 * Proteção do painel.
 *
 * Em produção o Cloudflare Access fica na frente de /admin e só deixa passar
 * quem fez login; ele adiciona o cabeçalho Cf-Access-Jwt-Assertion. Este
 * middleware é uma segunda barreira: sem esse cabeçalho, recusa. Assim, se o
 * Access for removido ou mal configurado, o painel fica fechado, não aberto.
 *
 * TODO (Fase 5, antes de publicar): validar a assinatura do JWT do Access
 * (JWKS do time + AUD da aplicação) em vez de só checar a presença.
 */
const exigirAcesso = createMiddleware<AppEnv>(async (c, next) => {
  const dev = c.env.AMBIENTE === "desenvolvimento";
  if (!dev && !c.req.header("Cf-Access-Jwt-Assertion")) {
    return c.html(<PaginaErro titulo="Acesso negado" mensagem="Você não tem permissão para acessar esta página." />, 403);
  }
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
});

export const admin = new Hono<AppEnv>();
admin.use("*", exigirAcesso);

const CAMPOS = [
  "slug",
  "titulo",
  "carga_horaria",
  "municipio",
  "inicio_inscricoes",
  "fim_inscricoes",
  "data_inicio_curso",
  "data_fim_curso",
  "vagas",
  "regra_certificado",
  "tipo_avaliacao",
  "ativo",
];

function valoresDoForm(form: Record<string, string | File | (string | File)[]>): Record<string, string> {
  const valores: Record<string, string> = Object.fromEntries(CAMPOS.map((campo) => [campo, texto(form, campo)]));
  valores.descricao = textoLongo(form, "descricao");
  valores.programacao = textoLongo(form, "programacao");
  return valores;
}

const AVISOS: Record<string, string> = {
  criado: "Curso criado.",
  salvo: "Alterações salvas.",
};

admin.get("/", async (c) => {
  const cursos = await listarTodosCursos(c.env.DB);
  const aviso = AVISOS[c.req.query("ok") ?? ""];
  return c.html(<ListaCursos cursos={cursos} agora={agoraIso()} aviso={aviso} />);
});

admin.get("/cursos/novo", (c) =>
  c.html(<FormCurso titulo="Novo curso" acao="/admin/cursos" valores={VALORES_CURSO_NOVO} />),
);

admin.post("/cursos", async (c) => {
  const form = await c.req.parseBody();
  const valores = valoresDoForm(form);
  const r = validarCurso(form);
  if (r.ok && (await slugEmUso(c.env.DB, r.dados.slug))) {
    return c.html(
      <FormCurso titulo="Novo curso" acao="/admin/cursos" valores={valores} erros={{ slug: "Já existe um curso com este endereço." }} />,
      422,
    );
  }
  if (!r.ok) {
    return c.html(<FormCurso titulo="Novo curso" acao="/admin/cursos" valores={valores} erros={r.erros} />, 422);
  }
  await criarCurso(c.env.DB, r.dados);
  return c.redirect("/admin?ok=criado", 303);
});

admin.get("/cursos/:id{[0-9]+}/editar", async (c) => {
  const id = Number(c.req.param("id"));
  const curso = await buscarCursoPorId(c.env.DB, id);
  if (!curso) return c.notFound();
  return c.html(<FormCurso titulo="Editar curso" acao={`/admin/cursos/${id}`} valores={valoresDoCurso(curso)} />);
});

admin.post("/cursos/:id{[0-9]+}", async (c) => {
  const id = Number(c.req.param("id"));
  const curso = await buscarCursoPorId(c.env.DB, id);
  if (!curso) return c.notFound();

  const form = await c.req.parseBody();
  const valores = valoresDoForm(form);
  const acao = `/admin/cursos/${id}`;
  const r = validarCurso(form);
  if (r.ok && (await slugEmUso(c.env.DB, r.dados.slug, id))) {
    return c.html(
      <FormCurso titulo="Editar curso" acao={acao} valores={valores} erros={{ slug: "Já existe um curso com este endereço." }} />,
      422,
    );
  }
  if (!r.ok) {
    return c.html(<FormCurso titulo="Editar curso" acao={acao} valores={valores} erros={r.erros} />, 422);
  }
  await atualizarCurso(c.env.DB, id, r.dados);
  return c.redirect("/admin?ok=salvo", 303);
});
