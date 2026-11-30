import { Hono } from "hono";
import { buscarCursoAtivoPorSlug, estadoInscricoes, listarCursosAtivos } from "../db/cursos";
import { cpfJaInscrito, inscrever } from "../db/inscricoes";
import { agoraIso } from "../lib/datas";
import { texto, validarInscricao } from "../lib/validacao";
import type { AppEnv } from "../tipos";
import { Confirmacao } from "../views/Confirmacao";
import { PaginaCurso } from "../views/PaginaCurso";
import { PaginaErro, PaginaInicial, PaginaPrivacidade } from "../views/Paginas";

export const publico = new Hono<AppEnv>();

const CAMPOS_FORM = ["nome", "cpf", "email", "whatsapp", "escola", "funcao", "aceite_lgpd"] as const;

publico.get("/", async (c) => {
  const cursos = await listarCursosAtivos(c.env.DB);
  return c.html(<PaginaInicial cursos={cursos} agora={agoraIso()} />);
});

publico.get("/privacidade", (c) => c.html(<PaginaPrivacidade />));

publico.get("/curso/:slug", async (c) => {
  const curso = await buscarCursoAtivoPorSlug(c.env.DB, c.req.param("slug"));
  if (!curso) return c.notFound();
  return c.html(<PaginaCurso curso={curso} estado={estadoInscricoes(curso, agoraIso())} />);
});

publico.post("/curso/:slug/inscricao", async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoAtivoPorSlug(db, c.req.param("slug"));
  if (!curso) return c.notFound();

  const agora = agoraIso();
  const estado = estadoInscricoes(curso, agora);
  if (estado !== "abertas") {
    return c.html(<PaginaCurso curso={curso} estado={estado} />, 409);
  }

  const form = await c.req.parseBody();
  const valores = Object.fromEntries(CAMPOS_FORM.map((campo) => [campo, texto(form, campo)]));

  // Honeypot preenchido: provavelmente um robô. Responde como se nada
  // tivesse acontecido, sem gravar.
  if (texto(form, "site")) {
    return c.html(<PaginaErro titulo="Inscrição recebida" mensagem="Obrigado." />);
  }

  const validacao = validarInscricao(form);
  if (!validacao.ok) {
    return c.html(<PaginaCurso curso={curso} estado={estado} valores={valores} erros={validacao.erros} />, 422);
  }
  const dados = validacao.dados;

  const avisoDuplicada = "Este CPF já está inscrito neste curso. Não é preciso se inscrever novamente.";

  // Checagem prévia só para dar a mensagem certa quando o curso também está
  // lotado; a garantia real é a constraint UNIQUE no banco.
  if (await cpfJaInscrito(db, curso.id, dados.cpf)) {
    return c.html(<PaginaCurso curso={curso} estado={estado} valores={valores} aviso={avisoDuplicada} />, 409);
  }

  const resultado = await inscrever(db, curso.id, dados, agora);
  if (!resultado.ok) {
    if (resultado.motivo === "duplicada") {
      return c.html(<PaginaCurso curso={curso} estado={estado} valores={valores} aviso={avisoDuplicada} />, 409);
    }
    // Esgotou ou fechou entre a abertura da página e o envio.
    const atualizado = (await buscarCursoAtivoPorSlug(db, curso.slug)) ?? curso;
    return c.html(<PaginaCurso curso={atualizado} estado={estadoInscricoes(atualizado, agoraIso())} />, 409);
  }

  return c.html(
    <Confirmacao curso={curso} nome={dados.nome} cpf={dados.cpf} criadoEm={resultado.criadoEm} numero={resultado.id} />,
    201,
  );
});
