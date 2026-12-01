import { Hono } from "hono";
import { buscarCursoAtivoPorSlug, estadoInscricoes, listarCursosAtivos } from "../db/cursos";
import { buscarCertificadoPorCodigo, certificadoDoCursista } from "../db/certificados";
import { cpfJaInscrito, inscrever } from "../db/inscricoes";
import { buscarMunicipioPorSlug, listarMunicipiosComCursosAtivos, logoEmUso } from "../db/municipios";
import { buscarArquivo, RE_CHAVE } from "../lib/arquivos";
import { gerarCertificadoPdf } from "../lib/certificado-pdf";
import { formatarCodigo, normalizarCodigo } from "../lib/codigo";
import { cpfValido, normalizarCpf } from "../lib/cpf";
import { agoraIso } from "../lib/datas";
import { limitarTentativas } from "../lib/limite";
import { texto, validarInscricao } from "../lib/validacao";
import type { AppEnv } from "../tipos";
import { Confirmacao } from "../views/Confirmacao";
import { PaginaCurso } from "../views/PaginaCurso";
import { PaginaErro, PaginaInicial, PaginaPrivacidade } from "../views/Paginas";
import { PaginaValidar } from "../views/Validar";

export const publico = new Hono<AppEnv>();

const CAMPOS_FORM = ["nome", "cpf", "email", "whatsapp", "escola", "funcao", "aceite_lgpd"] as const;

publico.get("/", async (c) => {
  const db = c.env.DB;
  const slug = (c.req.query("municipio") ?? "").slice(0, 80);
  const municipioAtual = slug ? await buscarMunicipioPorSlug(db, slug) : null;
  // Município inexistente no filtro: mostra todos os cursos.
  const [cursos, municipios] = await Promise.all([
    listarCursosAtivos(db, municipioAtual?.slug),
    listarMunicipiosComCursosAtivos(db),
  ]);
  return c.html(
    <PaginaInicial cursos={cursos} agora={agoraIso()} municipios={municipios} municipioAtual={municipioAtual} />,
  );
});

publico.get("/privacidade", (c) => c.html(<PaginaPrivacidade />));

/**
 * Imagens públicas (hoje: logos de prefeituras). Assinaturas NÃO são
 * servidas aqui: só aparecem no painel e dentro do PDF do certificado.
 * O nome do arquivo é o hash do conteúdo, então o cache pode ser eterno.
 */
publico.get("/arquivos/:chave", async (c) => {
  const chave = c.req.param("chave");
  if (!RE_CHAVE.test(chave) || !(await logoEmUso(c.env.DB, chave))) return c.notFound();
  const arquivo = await buscarArquivo(c.env.DB, chave);
  if (!arquivo) return c.notFound();
  return c.body(arquivo.dados as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": arquivo.tipo,
    "Cache-Control": "public, max-age=31536000, immutable",
  });
});

publico.get("/curso/:slug", async (c) => {
  const curso = await buscarCursoAtivoPorSlug(c.env.DB, c.req.param("slug"));
  if (!curso) return c.notFound();
  return c.html(<PaginaCurso curso={curso} estado={estadoInscricoes(curso, agoraIso())} />);
});

publico.post("/curso/:slug/inscricao", limitarTentativas("inscricao"), async (c) => {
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

// ---------------------------------------------------------------------------
// Certificado: download pelo cursista e validação pública
// ---------------------------------------------------------------------------

publico.post("/curso/:slug/certificado", limitarTentativas("certificado"), async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoAtivoPorSlug(db, c.req.param("slug"));
  if (!curso) return c.notFound();
  const estado = estadoInscricoes(curso, agoraIso());

  const form = await c.req.parseBody();
  const cpfDigitado = texto(form, "cpf");
  const cpf = normalizarCpf(cpfDigitado);
  const erro = (mensagem: string, status: 404 | 409 | 422) =>
    c.html(<PaginaCurso curso={curso} estado={estado} certificado={{ cpf: cpfDigitado, erro: mensagem }} />, status);

  if (!cpfValido(cpf)) return erro("CPF inválido. Confira os números digitados.", 422);

  const r = await certificadoDoCursista(db, curso, cpf, agoraIso());
  if (!r.ok) {
    if (r.motivo === "nao_liberado") return erro("Os certificados deste curso ainda não foram liberados.", 409);
    // Mesma mensagem para "não inscrito" e "não cumpre a regra": não revela
    // se o CPF está inscrito no curso.
    return erro(
      "Não há certificado disponível para este CPF neste curso. Se você concluiu o curso com aproveitamento e acredita que é um erro, entre em contato com a Evolução.",
      404,
    );
  }

  const url = `${new URL(c.req.url).origin}/validar/${formatarCodigo(r.certificado.codigo_validacao)}`;
  const pdf = await gerarCertificadoPdf(r.certificado, url);
  return c.body(pdf as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="certificado-${curso.slug}.pdf"`,
    "Cache-Control": "no-store",
  });
});

publico.get("/validar", (c) => {
  const digitado = c.req.query("codigo");
  if (digitado === undefined) return c.html(<PaginaValidar />);
  const codigo = normalizarCodigo(digitado);
  if (!codigo) {
    return c.html(<PaginaValidar digitado={digitado} erro="Código inválido. Ele tem 12 caracteres, no formato XXXX-XXXX-XXXX." />, 422);
  }
  return c.redirect(`/validar/${formatarCodigo(codigo)}`, 303);
});

publico.get("/validar/:codigo", limitarTentativas("validar"), async (c) => {
  c.header("X-Robots-Tag", "noindex, nofollow");
  const digitado = c.req.param("codigo");
  const codigo = normalizarCodigo(digitado);
  const certificado = codigo ? await buscarCertificadoPorCodigo(c.env.DB, codigo) : null;
  if (!certificado) {
    return c.html(
      <PaginaValidar
        digitado={digitado}
        erro="Certificado não encontrado. Confira o código digitado; se estiver correto, este certificado não foi emitido por esta plataforma."
      />,
      404,
    );
  }
  return c.html(<PaginaValidar certificado={certificado} />);
});
