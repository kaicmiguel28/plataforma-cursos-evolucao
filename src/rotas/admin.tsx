import { Hono, type Context } from "hono";
import { createMiddleware } from "hono/factory";
import { bodyLimit } from "hono/body-limit";
import {
  atualizarCurso,
  buscarCursoPorId,
  criarCurso,
  listarModulos,
  listarTodosCursos,
  slugEmUso,
  type CursoComTotal,
} from "../db/cursos";
import { buscarMunicipio, listarMunicipios } from "../db/municipios";
import { definirLiberacao, emitirPendentes, salvarConclusoes, situacaoCertificados } from "../db/certificados";
import { cursoComContatoApagado } from "../db/guarda";
import { buscarRelacao, filtrarInscricoes, gerarRelacao, listarInscricoes, listarRelacoes } from "../db/relacoes";
import { conferirSenhaBasica, senhaProvisoriaAtiva, validarTokenAcesso } from "../lib/acesso";
import { buscarArquivo, RE_CHAVE, salvarImagem, validarImagem, type ImagemValida } from "../lib/arquivos";
import { municipiosAdmin } from "./municipios";
import { definirConfig, lerConfig } from "../db/configuracoes";
import { PaginaEvolucao } from "../views/admin/Evolucao";
import { agoraIso, formatarDataHora } from "../lib/datas";
import { nomeArquivo } from "../lib/exportar/colunas";
import { gerarCsv, linhasParaCsv } from "../lib/exportar/csv";
import { LIMITE_LINHAS_IMPORTACAO, lerListaCursistas } from "../lib/importacao";
import { buscarQuestionario, resumirRespostas } from "../questionarios";
import { listarRespostas } from "../db/avaliacoes";
import { importarCursistas } from "../db/inscricoes";
import { PaginaImportar, PaginaRespostas } from "../views/admin/Questionario";
import { gerarXlsx } from "../lib/exportar/xlsx";
import {
  filtrarCursos,
  ListaCursos,
  resumoCursos,
  SITUACOES_FILTRO,
  type CursoPainel,
  type Filtros,
} from "../views/admin/Cursos";
import { PaginaGerarRelacao } from "../views/admin/GerarRelacao";
import { PaginaInscritos, pendenciasCertificado } from "../views/admin/Inscritos";
import {
  linhasModulos,
  textoLongo,
  texto,
  validarCurso,
  validarModulos,
  type CampoCurso,
  type Erros,
} from "../lib/validacao";
import type { AppEnv, Municipio } from "../tipos";
import {
  FormCurso,
  VALORES_CURSO_NOVO,
  linhasDoBanco,
  regraAntigaDo,
  valoresDoCurso,
} from "../views/admin/Admin";
import { PaginaErro } from "../views/Paginas";

/**
 * Proteção do painel.
 *
 * Em produção o Cloudflare Access fica na frente de /admin e só deixa passar
 * quem fez login. Este middleware é uma segunda barreira: valida a
 * assinatura do token do Access (ver lib/acesso.ts). Sem token válido, ou com
 * o Access não configurado, o painel fica fechado — nunca aberto.
 * Enquanto o Access não estiver configurado, vale a senha provisória
 * (segredo ADMIN_SENHA, HTTP Basic), só por HTTPS e com limite de tentativas
 * erradas por IP. Com o Access configurado, a senha deixa de valer.
 * Em desenvolvimento local (AMBIENTE=desenvolvimento) a checagem é pulada.
 */
const exigirAcesso = createMiddleware<AppEnv>(async (c, next) => {
  const accessConfigurado = Boolean(c.env.ACCESS_TEAM_DOMAIN && c.env.ACCESS_AUD);
  if (c.env.AMBIENTE !== "desenvolvimento" && !accessConfigurado && senhaProvisoriaAtiva(c.env.ADMIN_SENHA)) {
    const url = new URL(c.req.url);
    if (url.protocol !== "https:") {
      url.protocol = "https:";
      return c.redirect(url.toString(), 301);
    }
    const r = await conferirSenhaBasica(c.req.header("Authorization"), c.env.ADMIN_SENHA);
    if (r !== "ok") {
      const ip = c.req.header("CF-Connecting-IP");
      if (r === "errada" && c.env.LIMITE_PUBLICO && ip) {
        const { success } = await c.env.LIMITE_PUBLICO.limit({ key: `admin:${ip}` });
        if (!success) {
          c.header("Retry-After", "60");
          return c.text("Muitas tentativas. Aguarde um minuto.", 429);
        }
      }
      if (r === "errada") console.warn("Senha do painel incorreta");
      c.header("WWW-Authenticate", 'Basic realm="Painel Evolucao", charset="UTF-8"');
      c.header("Cache-Control", "no-store");
      return c.html(<PaginaErro titulo="Acesso negado" mensagem="Informe o usuário e a senha do painel." />, 401);
    }
  } else if (c.env.AMBIENTE !== "desenvolvimento") {
    const r = await validarTokenAcesso(c.req.header("Cf-Access-Jwt-Assertion"), {
      teamDomain: c.env.ACCESS_TEAM_DOMAIN,
      aud: c.env.ACCESS_AUD,
    });
    if (!r.ok) {
      console.warn(`Acesso ao painel recusado: ${r.motivo}`);
      return c.html(<PaginaErro titulo="Acesso negado" mensagem="Você não tem permissão para acessar esta página." />, 403);
    }
  }
  await next();
  c.header("Cache-Control", "no-store");
  c.header("X-Robots-Tag", "noindex, nofollow");
});

export const admin = new Hono<AppEnv>();
admin.use("*", exigirAcesso);
admin.route("/municipios", municipiosAdmin);

// Dados da Evolução no certificado (hoje: a assinatura digitalizada).
admin.get("/evolucao", async (c) =>
  c.html(
    <PaginaEvolucao
      assinaturaChave={await lerConfig(c.env.DB, "evolucao_assinatura_chave")}
      aviso={c.req.query("ok") === "salvo" ? "Alterações salvas." : undefined}
    />,
  ),
);

admin.post(
  "/evolucao",
  bodyLimit({
    maxSize: 2 * 1024 * 1024,
    onError: (c) =>
      c.html(<PaginaErro titulo="Arquivo grande demais" mensagem="A assinatura pode ter no máximo 1 MB." />, 413),
  }),
  async (c) => {
    const db = c.env.DB;
    const form = await c.req.parseBody();
    const atual = await lerConfig(db, "evolucao_assinatura_chave");
    const arquivo = form.assinatura;
    if (arquivo instanceof File && arquivo.size > 0) {
      const v = await validarImagem(arquivo);
      if (!v.ok) return c.html(<PaginaEvolucao assinaturaChave={atual} erro={v.erro} />, 422);
      await definirConfig(db, "evolucao_assinatura_chave", await salvarImagem(db, v.imagem, agoraIso()));
    } else if (texto(form, "remover_assinatura") === "1") {
      await definirConfig(db, "evolucao_assinatura_chave", null);
    }
    return c.redirect("/admin/evolucao?ok=salvo", 303);
  },
);

// Imagens guardadas (logos e assinaturas), só para o painel.
admin.get("/arquivos/:chave", async (c) => {
  const chave = c.req.param("chave");
  const arquivo = RE_CHAVE.test(chave) ? await buscarArquivo(c.env.DB, chave) : null;
  if (!arquivo) return c.notFound();
  return c.body(arquivo.dados as Uint8Array<ArrayBuffer>, 200, {
    "Content-Type": arquivo.tipo,
    "Cache-Control": "private, max-age=3600",
  });
});

const CAMPOS = [
  "slug",
  "titulo",
  "carga_horaria",
  "municipio_id",
  "inicio_inscricoes",
  "fim_inscricoes",
  "data_inicio_curso",
  "data_fim_curso",
  "guarda_desde",
  "vagas",
  "texto_certificado",
  "ativo",
];

type Form = Record<string, string | File | (string | File)[]>;

function valoresDoForm(form: Form): Record<string, string> {
  const valores: Record<string, string> = Object.fromEntries(CAMPOS.map((campo) => [campo, texto(form, campo)]));
  valores.descricao = textoLongo(form, "descricao");
  return valores;
}

const AVISOS: Record<string, string> = {
  criado: "Curso criado.",
  salvo: "Alterações salvas.",
};

// Capa de até 1 MB + campos de texto.
const limiteEnvioCurso = bodyLimit({
  maxSize: 2 * 1024 * 1024,
  onError: (c) =>
    c.html(
      <PaginaErro titulo="Arquivo grande demais" mensagem="A imagem de capa pode ter no máximo 1 MB. Reduza e envie de novo." />,
      413,
    ),
});

admin.get("/", async (c) => {
  const db = c.env.DB;
  const agora = agoraIso();
  const filtros: Filtros = {
    q: (c.req.query("q") ?? "").slice(0, 100),
    municipio: (c.req.query("municipio") ?? "").slice(0, 80),
    situacao: SITUACOES_FILTRO.some((s) => s.valor === c.req.query("situacao")) ? c.req.query("situacao")! : "",
  };
  const [cursos, relacoes, municipios] = await Promise.all([
    listarTodosCursos(db),
    db.prepare("SELECT curso_id, COUNT(*) AS n FROM relacoes GROUP BY curso_id").all<{ curso_id: number; n: number }>(),
    listarMunicipios(db),
  ]);
  const porCurso = new Map(relacoes.results.map((r) => [r.curso_id, r.n]));
  const todos: CursoPainel[] = cursos.map((curso) => ({ ...curso, total_relacoes: porCurso.get(curso.id) ?? 0 }));
  return c.html(
    <ListaCursos
      cursos={filtrarCursos(todos, filtros, agora)}
      resumo={resumoCursos(todos, agora)}
      municipios={municipios}
      filtros={filtros}
      total={todos.length}
      agora={agora}
      aviso={AVISOS[c.req.query("ok") ?? ""]}
    />,
  );
});

admin.get("/cursos/novo", async (c) =>
  c.html(
    <FormCurso
      titulo="Novo curso"
      acao="/admin/cursos"
      valores={VALORES_CURSO_NOVO}
      municipios={await listarMunicipios(c.env.DB)}
      modulos={[]}
    />,
  ),
);

/** Valida e grava o formulário de curso (novo ou edição). */
async function salvarCursoDoForm(c: Context<AppEnv>, curso?: CursoComTotal) {
  const db = c.env.DB;
  const form = await c.req.parseBody({ all: true });
  const valores = valoresDoForm(form);
  const r = validarCurso(form);
  const erros: Erros<CampoCurso> = r.ok ? {} : { ...r.erros };

  // Módulos: valida mesmo se outros campos tiverem erro, para mostrar tudo de uma vez.
  const linhas = linhasModulos(form);
  const vm = validarModulos(linhas, r.ok ? r.dados.carga_horaria : null);
  if (!vm.ok) erros.modulos = vm.erro;

  let capa: ImagemValida | null = null;
  const arquivoCapa = form.capa;
  if (arquivoCapa instanceof File && arquivoCapa.size > 0) {
    const v = await validarImagem(arquivoCapa);
    if (v.ok) capa = v.imagem;
    else erros.capa = v.erro;
  }

  let municipio: Municipio | null = null;
  if (r.ok) {
    municipio = await buscarMunicipio(db, r.dados.municipio_id);
    if (!municipio) erros.municipio_id = "Município não encontrado.";
    if (await slugEmUso(db, r.dados.slug, curso?.id)) erros.slug = "Já existe um curso com este endereço.";
  }

  if (!r.ok || !vm.ok || !municipio || Object.keys(erros).length > 0) {
    return c.html(
      <FormCurso
        titulo={curso ? "Editar curso" : "Novo curso"}
        acao={curso ? `/admin/cursos/${curso.id}` : "/admin/cursos"}
        regraAntiga={curso && regraAntigaDo(curso)}
        valores={valores}
        erros={erros}
        municipios={await listarMunicipios(db)}
        modulos={linhas}
        capaChave={curso?.capa_chave}
      />,
      422,
    );
  }

  // Capa nova substitui a atual; "Remover" sem arquivo novo volta à foto padrão.
  let capaChave = curso?.capa_chave ?? null;
  if (capa) capaChave = await salvarImagem(db, capa, agoraIso());
  else if (texto(form, "remover_capa") === "1") capaChave = null;

  const dados = {
    ...r.dados,
    municipio: municipio.nome,
    // Coluna antiga, mantida em dia: temas dos módulos, um por linha.
    programacao: vm.modulos.map((m) => m.tema).join("\n"),
    capa_chave: capaChave,
  };
  if (curso) {
    await atualizarCurso(db, curso.id, dados, vm.modulos);
    return c.redirect("/admin?ok=salvo", 303);
  }
  await criarCurso(db, dados, vm.modulos);
  return c.redirect("/admin?ok=criado", 303);
}

admin.post("/cursos", limiteEnvioCurso, (c) => salvarCursoDoForm(c));

admin.get("/cursos/:id{[0-9]+}/editar", async (c) => {
  const db = c.env.DB;
  const id = Number(c.req.param("id"));
  const curso = await buscarCursoPorId(db, id);
  if (!curso) return c.notFound();
  return c.html(
    <FormCurso
      titulo="Editar curso"
      acao={`/admin/cursos/${id}`}
      valores={valoresDoCurso(curso)}
      regraAntiga={regraAntigaDo(curso)}
      municipios={await listarMunicipios(db)}
      modulos={linhasDoBanco(await listarModulos(db, id))}
      capaChave={curso.capa_chave}
    />,
  );
});

admin.post("/cursos/:id{[0-9]+}", limiteEnvioCurso, async (c) => {
  const curso = await buscarCursoPorId(c.env.DB, Number(c.req.param("id")));
  if (!curso) return c.notFound();
  return salvarCursoDoForm(c, curso);
});

// ---------------------------------------------------------------------------
// Inscritos e relação oficial
// ---------------------------------------------------------------------------

const AVISOS_INSCRITOS: Record<string, string> = {
  guarda:
    "Não é possível gerar outra relação: o prazo de guarda terminou e escola e função foram apagadas. Use a última relação congelada, abaixo.",
  relacao: "Relação oficial gerada e congelada. Baixe o PDF ou a planilha abaixo.",
  aptos: "Aptos salvos.",
  liberados: "Certificados liberados.",
  suspensos: "Downloads de certificados suspensos.",
};

admin.get("/cursos/:id{[0-9]+}/inscritos", async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPorId(db, Number(c.req.param("id")));
  if (!curso) return c.notFound();

  const busca = (c.req.query("q") ?? "").slice(0, 100);
  const todas = await listarInscricoes(db, curso.id);
  const ordem = new Map(todas.map((i, indice) => [i.id, indice + 1]));
  const [relacoes, situacoes, municipio, assinaturaEvolucao] = await Promise.all([
    listarRelacoes(db, curso.id),
    situacaoCertificados(db, curso),
    curso.municipio_id ? buscarMunicipio(db, curso.municipio_id) : Promise.resolve(null),
    lerConfig(db, "evolucao_assinatura_chave"),
  ]);

  return c.html(
    <PaginaInscritos
      curso={curso}
      inscricoes={filtrarInscricoes(todas, busca)}
      ordem={ordem}
      busca={busca}
      relacoes={relacoes}
      situacoes={situacoes}
      agora={agoraIso()}
      aviso={AVISOS_INSCRITOS[c.req.query("ok") ?? ""]}
      pendencias={pendenciasCertificado(municipio, assinaturaEvolucao)}
    />,
  );
});

admin.post("/cursos/:id{[0-9]+}/relacoes", async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPorId(db, Number(c.req.param("id")));
  if (!curso) return c.notFound();

  const form = await c.req.parseBody();
  if (texto(form, "confirmar") !== "sim") {
    return c.redirect(`/admin/cursos/${curso.id}/inscritos#relacoes`, 303);
  }
  // Depois do prazo de guarda, uma relação nova sairia sem escola e função.
  if (await cursoComContatoApagado(db, curso.id)) {
    return c.redirect(`/admin/cursos/${curso.id}/inscritos?ok=guarda#relacoes`, 303);
  }
  await gerarRelacao(db, curso, agoraIso());
  return c.redirect(`/admin/cursos/${curso.id}/inscritos?ok=relacao#relacoes`, 303);
});

/** Lista de valores de um campo repetido (ex.: vários checkboxes "ids"). */
function lista(form: Record<string, string | File | (string | File)[]>, campo: string): string[] {
  const v = form[campo] ?? form[`${campo}[]`];
  const valores = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return valores.filter((x): x is string => typeof x === "string");
}

admin.post("/cursos/:id{[0-9]+}/aptos", async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPorId(db, Number(c.req.param("id")));
  if (!curso) return c.notFound();

  const form = await c.req.parseBody({ all: true });
  const paraNumeros = (xs: string[]) => xs.filter((x) => /^\d+$/.test(x)).map(Number);
  const ids = paraNumeros(lista(form, "ids"));
  const marcados = new Set(paraNumeros(lista(form, "apto")));
  await salvarConclusoes(db, curso.id, ids, marcados, agoraIso());

  // Com certificados já liberados, quem passou a cumprir a regra já recebe o seu.
  if (curso.certificados_liberados_em) await emitirPendentes(db, curso, agoraIso());

  const busca = texto(form, "busca");
  const q = busca ? `&q=${encodeURIComponent(busca)}` : "";
  return c.redirect(`/admin/cursos/${curso.id}/inscritos?ok=aptos${q}#inscritos`, 303);
});

admin.post("/cursos/:id{[0-9]+}/certificados/:acao{liberar|suspender}", async (c) => {
  const db = c.env.DB;
  const curso = await buscarCursoPorId(db, Number(c.req.param("id")));
  if (!curso) return c.notFound();

  const form = await c.req.parseBody();
  if (texto(form, "confirmar") !== "sim") {
    return c.redirect(`/admin/cursos/${curso.id}/inscritos#certificados`, 303);
  }

  const agora = agoraIso();
  if (c.req.param("acao") === "liberar") {
    await definirLiberacao(db, curso.id, agora);
    await emitirPendentes(db, curso, agora);
    return c.redirect(`/admin/cursos/${curso.id}/inscritos?ok=liberados#certificados`, 303);
  }
  await definirLiberacao(db, curso.id, null);
  return c.redirect(`/admin/cursos/${curso.id}/inscritos?ok=suspensos#certificados`, 303);
});

// ---------------------------------------------------------------------------
// Importação de cursistas (lista colada) e respostas do questionário
// ---------------------------------------------------------------------------

admin.get("/cursos/:id{[0-9]+}/importar", async (c) => {
  const curso = await buscarCursoPorId(c.env.DB, Number(c.req.param("id")));
  if (!curso) return c.notFound();
  return c.html(<PaginaImportar curso={curso} />);
});

admin.post(
  "/cursos/:id{[0-9]+}/importar",
  bodyLimit({
    maxSize: 512 * 1024,
    onError: (c) => c.html(<PaginaErro titulo="Lista grande demais" mensagem="Envie a lista em partes menores." />, 413),
  }),
  async (c) => {
    const db = c.env.DB;
    const curso = await buscarCursoPorId(db, Number(c.req.param("id")));
    if (!curso) return c.notFound();

    const form = await c.req.parseBody();
    const bruto = typeof form.lista === "string" ? form.lista : "";
    const marcarAptos = texto(form, "marcar_aptos") === "sim";
    const corrigirMaiusculas = texto(form, "corrigir_maiusculas") === "sim";
    const opcoes = { texto: bruto, marcarAptos, corrigirMaiusculas };
    if (bruto.split(/\r?\n/).length > LIMITE_LINHAS_IMPORTACAO) {
      return c.html(
        <PaginaImportar curso={curso} {...opcoes} erro={`Envie no máximo ${LIMITE_LINHAS_IMPORTACAO} linhas por vez.`} />,
        422,
      );
    }
    const lida = lerListaCursistas(bruto, { corrigirMaiusculas });
    if (lida.validos.length === 0 && lida.recusadas.length === 0) {
      return c.html(<PaginaImportar curso={curso} {...opcoes} erro="Nenhuma linha com CPF foi encontrada." />, 422);
    }
    const agora = agoraIso();
    const r = await importarCursistas(db, curso.id, lida.validos, marcarAptos, agora);
    // Com certificados liberados e sem questionário, os aptos já recebem o seu.
    if (curso.certificados_liberados_em) await emitirPendentes(db, curso, agora);

    const linhas = bruto.split(/\r?\n/);
    const sobra = lida.recusadas.map((l) => linhas[l.linha - 1]).join("\n");
    return c.html(
      <PaginaImportar
        curso={(await buscarCursoPorId(db, curso.id))!}
        texto={sobra}
        marcarAptos={marcarAptos}
        corrigirMaiusculas={corrigirMaiusculas}
        resultado={{ ...r, recusadas: lida.recusadas, ignoradas: lida.ignoradas }}
      />,
    );
  },
);

async function cursoComQuestionario(c: Context<AppEnv>) {
  const curso = await buscarCursoPorId(c.env.DB, Number(c.req.param("id")));
  const questionario = curso && buscarQuestionario(curso.questionario);
  return curso && questionario ? { curso, questionario } : null;
}

admin.get("/cursos/:id{[0-9]+}/questionario", async (c) => {
  const achado = await cursoComQuestionario(c);
  if (!achado) return c.notFound();
  const { curso, questionario } = achado;
  const [respostas, situacoes] = await Promise.all([listarRespostas(c.env.DB, curso.id), situacaoCertificados(c.env.DB, curso)]);
  const resumo = resumirRespostas(questionario, respostas.map((r) => r.respostas));
  const aptos = [...situacoes.values()].filter((s) => s.elegivel).length;
  return c.html(<PaginaRespostas curso={curso} questionario={questionario} aptos={aptos} {...resumo} />);
});

/** Respostas uma por linha, sem nome nem CPF (só data e hora do envio). */
admin.get("/cursos/:id{[0-9]+}/questionario/csv", async (c) => {
  const achado = await cursoComQuestionario(c);
  if (!achado) return c.notFound();
  const { curso, questionario: q } = achado;
  const respostas = (await listarRespostas(c.env.DB, curso.id)).filter((r) => r.respostas.questionario === q.id);
  const texto = (p: (typeof q.perguntas)[number], id: string | undefined) => p.opcoes.find((o) => o.id === id)?.texto ?? "";
  const csv = linhasParaCsv([
    ["Nº", "Respondida em", ...q.perguntas.map((p, i) => `${i + 1}. ${p.titulo}`)],
    ...respostas.map((r, i) => [
      String(i + 1),
      formatarDataHora(r.respondida_em),
      ...q.perguntas.map((p) => texto(p, r.respostas.respostas[p.id])),
    ]),
  ]);
  return c.body(csv, 200, {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="questionario-${curso.slug}.csv"`,
    "Cache-Control": "no-store",
  });
});

const FORMATOS = {
  csv: { tipo: "text/csv; charset=utf-8", extensao: "csv" },
  xlsx: { tipo: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extensao: "xlsx" },
} as const;

admin.get("/relacoes/:id{[0-9]+}/:formato{pdf|csv|xlsx}", async (c) => {
  const relacao = await buscarRelacao(c.env.DB, Number(c.req.param("id")));
  if (!relacao) return c.notFound();

  const formato = c.req.param("formato") as "pdf" | keyof typeof FORMATOS;
  if (formato === "pdf") {
    // O PDF é gerado no navegador (limite de CPU do Worker): a página leva o snapshot congelado.
    c.header("Cache-Control", "no-store");
    return c.html(<PaginaGerarRelacao relacao={relacao} nomeArquivo={`${nomeArquivo(relacao)}.pdf`} />);
  }
  const corpo = formato === "xlsx" ? gerarXlsx(relacao) : gerarCsv(relacao);

  return c.body(corpo as Uint8Array<ArrayBuffer> | string, 200, {
    "Content-Type": FORMATOS[formato].tipo,
    "Content-Disposition": `attachment; filename="${nomeArquivo(relacao)}.${FORMATOS[formato].extensao}"`,
  });
});
