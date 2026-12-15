import { Hono, type Context } from "hono";
import { buscarCursoPublico, estadoInscricoes, listarCursosAtivos, type CursoPublico } from "../db/cursos";
import { salvarRespostas } from "../db/avaliacoes";
import { buscarCertificadoPorCodigo, certificadoDoCursista, listarCertificadosDisponiveis } from "../db/certificados";
import { cpfJaInscrito, inscrever } from "../db/inscricoes";
import { arquivoPublico, buscarMunicipioPorSlug, listarMunicipiosComCursosAbertos } from "../db/municipios";
import { buscarArquivo, RE_CHAVE } from "../lib/arquivos";
import type { DadosCertificadoNavegador } from "../lib/certificado-pdf";
import { formatarCodigo, normalizarCodigo } from "../lib/codigo";
import { cpfValido, formatarCpf, normalizarCpf } from "../lib/cpf";
import { agoraIso } from "../lib/datas";
import { limitarTentativas } from "../lib/limite";
import { texto, validarInscricao } from "../lib/validacao";
import { buscarQuestionario, validarRespostas } from "../questionarios";
import type { AppEnv, Certificado, Inscricao } from "../tipos";
import { Confirmacao } from "../views/Confirmacao";
import { PaginaCurso } from "../views/PaginaCurso";
import { PaginaErro, PaginaPrivacidade } from "../views/Paginas";
import { PaginaCertificados } from "../views/site/Certificados";
import { PaginaGerarCertificado } from "../views/site/GerarCertificado";
import { PaginaInicial } from "../views/site/Home";
import { PaginaQuestionario } from "../views/site/Questionario";
import { PaginaValidar } from "../views/Validar";

export const publico = new Hono<AppEnv>();

function paraBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const CAMPOS_FORM = ["nome", "cpf", "email", "whatsapp", "escola", "funcao", "aceite_lgpd"] as const;

publico.get("/", async (c) => {
  const db = c.env.DB;
  const agora = agoraIso();
  const slug = (c.req.query("municipio") ?? "").slice(0, 80);
  const municipioAtual = slug ? await buscarMunicipioPorSlug(db, slug) : null;
  // Município inexistente no filtro: mostra todos os cursos.
  const [cursos, municipios] = await Promise.all([
    listarCursosAtivos(db, municipioAtual?.slug),
    listarMunicipiosComCursosAbertos(db, agora),
  ]);
  return c.html(
    <PaginaInicial
      cursos={cursos}
      agora={agora}
      municipios={municipios}
      municipioAtual={municipioAtual}
      origem={new URL(c.req.url).origin}
    />,
  );
});

publico.get("/privacidade", (c) => c.html(<PaginaPrivacidade />));

/**
 * Imagens públicas (logos de prefeituras e capas de cursos). Assinaturas NÃO são
 * servidas aqui: só aparecem no painel e dentro do PDF do certificado.
 * O nome do arquivo é o hash do conteúdo, então o cache pode ser eterno.
 */
publico.get("/arquivos/:chave", async (c) => {
  const chave = c.req.param("chave");
  if (!RE_CHAVE.test(chave) || !(await arquivoPublico(c.env.DB, chave))) return c.notFound();
  const arquivo = await buscarArquivo(c.env.DB, chave);
  if (!arquivo) return c.notFound();
  return c.body(arquivo.dados as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": arquivo.tipo,
    "Cache-Control": "public, max-age=31536000, immutable",
  });
});

publico.get("/curso/:slug", async (c) => {
  const curso = await buscarCursoPublico(c.env.DB, c.req.param("slug"));
  if (!curso) return c.notFound();
  return c.html(
    <PaginaCurso curso={curso} estado={estadoInscricoes(curso, agoraIso())} origem={new URL(c.req.url).origin} />,
  );
});

publico.post("/curso/:slug/inscricao", limitarTentativas("inscricao"), async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPublico(db, c.req.param("slug"));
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
    const atualizado = (await buscarCursoPublico(db, curso.slug)) ?? curso;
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

/** Página que gera o PDF no navegador com os dados congelados do certificado. */
async function paginaDoCertificado(c: Context<AppEnv>, curso: CursoPublico, cert: Certificado) {
  // O PDF é gerado no navegador (limite de CPU do Worker): aqui só vão os
  // dados congelados e as imagens (logo/assinaturas) deste certificado.
  const db = c.env.DB;
  const chaves = [cert.logo_municipio_chave, cert.assinatura_secretario_chave, cert.evolucao_assinatura_chave];
  const imagens: DadosCertificadoNavegador["imagens"] = {};
  for (const chave of new Set(chaves.filter((k): k is string => !!k))) {
    const arquivo = await buscarArquivo(db, chave);
    if (arquivo) imagens[chave] = { tipo: arquivo.tipo, base64: paraBase64(arquivo.dados) };
  }
  const dados: DadosCertificadoNavegador = {
    certificado: cert,
    urlValidacao: `${new URL(c.req.url).origin}/validar/${formatarCodigo(cert.codigo_validacao)}`,
    nomeArquivo: `certificado-${curso.slug}.pdf`,
    imagens,
  };
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  return c.html(<PaginaGerarCertificado dados={dados} cursoSlug={curso.slug} cursoTitulo={cert.curso_titulo} />);
}

const MSG_NAO_INSCRITO =
  "Certificado indisponível para este CPF neste curso: o CPF em questão não está presente na lista de inscritos.";
const MSG_NAO_APTO =
  "Certificado indisponível para este CPF neste curso: os requisitos de conclusão não foram atingidos.";
const mensagemIndisponivel = (motivo: "nao_inscrito" | "nao_apto") =>
  motivo === "nao_inscrito" ? MSG_NAO_INSCRITO : MSG_NAO_APTO;

/** Questionário obrigatório (só para quem está apto e ainda não respondeu). */
function paginaDoQuestionario(
  c: Context<AppEnv>,
  curso: CursoPublico,
  inscricao: Inscricao,
  extra: { valores?: Record<string, string>; faltando?: string[]; erroAceite?: boolean } = {},
) {
  const questionario = buscarQuestionario(curso.questionario)!;
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
  return c.html(
    <PaginaQuestionario
      questionario={questionario}
      cursoSlug={curso.slug}
      cursoTitulo={curso.titulo}
      primeiroNome={inscricao.nome.split(" ")[0] ?? ""}
      cpf={formatarCpf(inscricao.cpf)}
      pedirAceite={inscricao.aceite_lgpd_em === null}
      {...extra}
    />,
    extra.faltando?.length || extra.erroAceite ? 422 : 200,
  );
}

publico.post("/curso/:slug/certificado", limitarTentativas("certificado"), async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPublico(db, c.req.param("slug"));
  if (!curso) return c.notFound();
  const estado = estadoInscricoes(curso, agoraIso());

  const form = await c.req.parseBody();
  const cpfDigitado = texto(form, "cpf");
  const cpf = normalizarCpf(cpfDigitado);
  const erro = (mensagem: string, status: 404 | 409 | 422) =>
    c.html(<PaginaCurso curso={curso} estado={estado} certificado={{ cpf: cpfDigitado, erro: mensagem }} />, status);

  if (!cpfValido(cpf)) return erro("CPF inválido. Confira os números digitados.", 422);

  const r = await certificadoDoCursista(db, curso, cpf, agoraIso());
  if (r.ok) return paginaDoCertificado(c, curso, r.certificado);
  if (r.motivo === "questionario_pendente") return paginaDoQuestionario(c, curso, r.inscricao);
  if (r.motivo === "nao_liberado") return erro("Os certificados deste curso ainda não foram liberados.", 409);
  return erro(mensagemIndisponivel(r.motivo), 404);
});

/**
 * Envio do questionário. Confere de novo se o CPF está apto (o formulário
 * pode ter sido montado à mão); grava as respostas e já entrega o certificado.
 */
publico.post("/curso/:slug/questionario", limitarTentativas("certificado"), async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPublico(db, c.req.param("slug"));
  if (!curso) return c.notFound();
  const estado = estadoInscricoes(curso, agoraIso());

  const form = await c.req.parseBody();
  const cpfDigitado = texto(form, "cpf");
  const cpf = normalizarCpf(cpfDigitado);
  const erro = (mensagem: string, status: 404 | 409 | 422) =>
    c.html(<PaginaCurso curso={curso} estado={estado} certificado={{ cpf: cpfDigitado, erro: mensagem }} />, status);
  if (!cpfValido(cpf)) return erro("CPF inválido. Confira os números digitados.", 422);

  const agora = agoraIso();
  const r = await certificadoDoCursista(db, curso, cpf, agora);
  if (r.ok) return paginaDoCertificado(c, curso, r.certificado); // já respondeu antes
  if (r.motivo === "nao_liberado") return erro("Os certificados deste curso ainda não foram liberados.", 409);
  if (r.motivo !== "questionario_pendente") return erro(mensagemIndisponivel(r.motivo), 404);

  const questionario = buscarQuestionario(curso.questionario)!;
  const valores: Record<string, string> = {};
  for (const [k, v] of Object.entries(form)) if (typeof v === "string" && k.length <= 40) valores[k] = v.slice(0, 40);
  const validacao = validarRespostas(questionario, form);
  const erroAceite = r.inscricao.aceite_lgpd_em === null && texto(form, "aceite_lgpd") !== "sim";
  if (!validacao.ok || erroAceite) {
    return paginaDoQuestionario(c, curso, r.inscricao, {
      valores,
      faltando: validacao.ok ? [] : validacao.faltando,
      erroAceite,
    });
  }

  await salvarRespostas(db, r.inscricao.id, { questionario: questionario.id, respostas: validacao.respostas }, agora);
  const depois = await certificadoDoCursista(db, curso, cpf, agora);
  if (!depois.ok) return erro(MSG_NAO_APTO, 404);
  return paginaDoCertificado(c, curso, depois.certificado);
});

/**
 * Busca de certificados pelo CPF (formulário da home). POST para o CPF não
 * ir para a URL/histórico. Mostra só cursos com certificado disponível;
 * a resposta é a mesma para CPF não inscrito e inscrito sem certificado.
 */
publico.post("/certificados", limitarTentativas("certificado"), async (c) => {
  c.header("Cache-Control", "no-store");
  const form = await c.req.parseBody();
  const cpfDigitado = texto(form, "cpf");
  const cpf = normalizarCpf(cpfDigitado);
  if (!cpfValido(cpf)) {
    return c.html(
      <PaginaCertificados cpf={cpfDigitado} certificados={[]} erro="CPF inválido. Confira os números digitados." />,
      422,
    );
  }
  const certificados = await listarCertificadosDisponiveis(c.env.DB, cpf);
  return c.html(<PaginaCertificados cpf={formatarCpf(cpf)} certificados={certificados} />);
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
