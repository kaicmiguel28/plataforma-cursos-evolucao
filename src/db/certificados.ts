import { gerarCodigo } from "../lib/codigo";
import { EVOLUCAO } from "../config";
import { respondeuQuestionario } from "./avaliacoes";
import { lerConfig } from "./configuracoes";
import type { Certificado, Curso, Inscricao, Municipio, RegraCertificado } from "../tipos";

/**
 * Condição SQL de elegibilidade para cada regra (alias "i" = inscricoes).
 * Os fragmentos são fixos (nunca vêm do usuário).
 */
const CONDICAO: Record<RegraCertificado, string> = {
  todos_inscritos: "1 = 1",
  avaliacao_respondida:
    "EXISTS (SELECT 1 FROM avaliacoes a WHERE a.inscricao_id = i.id AND a.respondida_em IS NOT NULL)",
  concluinte_marcado:
    "EXISTS (SELECT 1 FROM conclusoes c WHERE c.inscricao_id = i.id AND c.concluinte = 1)",
};

export type SituacaoCertificado = {
  inscricao_id: number;
  elegivel: number; // 0 | 1
  concluinte: number | null;
  codigo_validacao: string | null;
  /** 1 se respondeu o questionário do curso. */
  respondeu: number; // 0 | 1
};

/** Condição SQL: respondeu o questionário (ou o curso não tem questionário). Alias "i" = inscricoes. */
const questionarioOk = (curso: Pick<Curso, "questionario">) =>
  curso.questionario ? CONDICAO.avaliacao_respondida : "1 = 1";

/** Situação de cada inscrição do curso: elegível? marcada? já emitido? respondeu? */
export async function situacaoCertificados(db: D1Database, curso: Curso): Promise<Map<number, SituacaoCertificado>> {
  const r = await db
    .prepare(
      `SELECT i.id AS inscricao_id,
              (${CONDICAO[curso.regra_certificado]}) AS elegivel,
              (SELECT c.concluinte FROM conclusoes c WHERE c.inscricao_id = i.id) AS concluinte,
              (SELECT ce.codigo_validacao FROM certificados ce WHERE ce.inscricao_id = i.id) AS codigo_validacao,
              (${CONDICAO.avaliacao_respondida}) AS respondeu
       FROM inscricoes i WHERE i.curso_id = ?`,
    )
    .bind(curso.id)
    .all<SituacaoCertificado>();
  return new Map(r.results.map((s) => [s.inscricao_id, s]));
}

async function elegivel(db: D1Database, curso: Curso, inscricaoId: number): Promise<boolean> {
  const r = await db
    .prepare(`SELECT 1 FROM inscricoes i WHERE i.id = ? AND i.curso_id = ? AND (${CONDICAO[curso.regra_certificado]})`)
    .bind(inscricaoId, curso.id)
    .first();
  return r !== null;
}

export async function buscarCertificadoPorInscricao(db: D1Database, inscricaoId: number): Promise<Certificado | null> {
  return db.prepare("SELECT * FROM certificados WHERE inscricao_id = ?").bind(inscricaoId).first<Certificado>();
}

export async function buscarCertificadoPorCodigo(db: D1Database, codigo: string): Promise<Certificado | null> {
  return db.prepare("SELECT * FROM certificados WHERE codigo_validacao = ?").bind(codigo).first<Certificado>();
}

/** Módulo como fica guardado (congelado) no certificado. */
export type ModuloCongelado = { ordem: number; tema: string; carga_horaria: number | null };

/**
 * Tudo o que o certificado imprime além dos dados do cursista, lido UMA vez
 * no momento da emissão. Trocar o secretário, os módulos ou o texto do curso
 * depois não altera certificados já emitidos.
 */
type DadosCongelados = {
  modulos: string; // JSON de ModuloCongelado[]
  texto_complementar: string | null;
  municipio_uf: string | null;
  secretario_nome: string | null;
  secretario_cargo: string | null;
  logo_municipio_chave: string | null;
  assinatura_secretario_chave: string | null;
  evolucao_assinante_nome: string;
  evolucao_assinante_cargo: string;
  evolucao_assinatura_chave: string | null;
};

async function lerDadosCongelados(db: D1Database, curso: Curso): Promise<DadosCongelados> {
  const [modulos, municipio, assinaturaEvolucao] = await Promise.all([
    db
      .prepare("SELECT ordem, tema, carga_horaria FROM modulos WHERE curso_id = ? ORDER BY ordem")
      .bind(curso.id)
      .all<ModuloCongelado>(),
    curso.municipio_id === null
      ? Promise.resolve(null)
      : db.prepare("SELECT * FROM municipios WHERE id = ?").bind(curso.municipio_id).first<Municipio>(),
    lerConfig(db, "evolucao_assinatura_chave"),
  ]);
  return {
    modulos: JSON.stringify(modulos.results),
    texto_complementar: curso.texto_certificado,
    municipio_uf: municipio?.uf ?? null,
    secretario_nome: municipio?.secretario_nome ?? null,
    secretario_cargo: municipio?.secretario_cargo ?? null,
    logo_municipio_chave: municipio?.logo_chave ?? null,
    assinatura_secretario_chave: municipio?.assinatura_chave ?? null,
    evolucao_assinante_nome: EVOLUCAO.assinatura.nome,
    evolucao_assinante_cargo: EVOLUCAO.assinatura.cargo,
    evolucao_assinatura_chave: assinaturaEvolucao,
  };
}

const COLUNAS_CONGELADAS = [
  "modulos",
  "texto_complementar",
  "municipio_uf",
  "secretario_nome",
  "secretario_cargo",
  "logo_municipio_chave",
  "assinatura_secretario_chave",
  "evolucao_assinante_nome",
  "evolucao_assinante_cargo",
  "evolucao_assinatura_chave",
] as const satisfies readonly (keyof DadosCongelados)[];

/** Cria o certificado (dados congelados). Se já existir, devolve o existente. */
async function emitir(
  db: D1Database,
  curso: Curso,
  inscricao: Inscricao,
  agora: string,
  congelados: DadosCongelados,
): Promise<Certificado> {
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    try {
      await db
        .prepare(
          `INSERT INTO certificados (inscricao_id, codigo_validacao, emitido_em, nome, cpf, curso_titulo,
                                     carga_horaria, municipio, data_inicio_curso, data_fim_curso,
                                     ${COLUNAS_CONGELADAS.join(", ")})
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${COLUNAS_CONGELADAS.map(() => "?").join(", ")})
           ON CONFLICT (inscricao_id) DO NOTHING`,
        )
        .bind(
          inscricao.id,
          gerarCodigo(),
          agora,
          inscricao.nome,
          inscricao.cpf,
          curso.titulo,
          curso.carga_horaria,
          curso.municipio,
          curso.data_inicio_curso,
          curso.data_fim_curso,
          ...COLUNAS_CONGELADAS.map((c) => congelados[c]),
        )
        .run();
      break;
    } catch (e) {
      // Colisão de código (chance desprezível): tenta outro.
      if (!(e instanceof Error && e.message.includes("codigo_validacao"))) throw e;
    }
  }
  return (await buscarCertificadoPorInscricao(db, inscricao.id))!;
}

export type ResultadoCertificado =
  | { ok: true; certificado: Certificado }
  /** "nao_inscrito": CPF fora da lista do curso; "nao_apto": inscrito, mas não cumpre a regra. */
  | { ok: false; motivo: "nao_liberado" | "nao_inscrito" | "nao_apto" }
  /** Apto, mas ainda não respondeu o questionário obrigatório do curso. */
  | { ok: false; motivo: "questionario_pendente"; inscricao: Inscricao };

/**
 * Certificado do cursista que informou o CPF. Emite na primeira vez.
 *
 * Distingue "não inscrito" de "não apto" (decisão do cliente, dez/2026: o
 * cursista precisa saber se o problema é a lista ou os requisitos). Isso
 * revela se um CPF está inscrito; o limite de tentativas por IP dificulta
 * consultas em massa.
 */
export async function certificadoDoCursista(
  db: D1Database,
  curso: Curso,
  cpf: string,
  agora: string,
): Promise<ResultadoCertificado> {
  if (!curso.certificados_liberados_em) return { ok: false, motivo: "nao_liberado" };

  const inscricao = await db
    .prepare("SELECT * FROM inscricoes WHERE curso_id = ? AND cpf = ?")
    .bind(curso.id, cpf)
    .first<Inscricao>();
  if (!inscricao) return { ok: false, motivo: "nao_inscrito" };

  const existente = await buscarCertificadoPorInscricao(db, inscricao.id);
  if (existente) return { ok: true, certificado: existente };

  if (!(await elegivel(db, curso, inscricao.id))) return { ok: false, motivo: "nao_apto" };
  if (curso.questionario && !(await respondeuQuestionario(db, inscricao.id))) {
    return { ok: false, motivo: "questionario_pendente", inscricao };
  }
  return { ok: true, certificado: await emitir(db, curso, inscricao, agora, await lerDadosCongelados(db, curso)) };
}

/** Emite de uma vez os certificados de todos os elegíveis que ainda não têm. */
export async function emitirPendentes(db: D1Database, curso: Curso, agora: string): Promise<number> {
  const r = await db
    .prepare(
      `SELECT i.* FROM inscricoes i
       WHERE i.curso_id = ? AND (${CONDICAO[curso.regra_certificado]}) AND (${questionarioOk(curso)})
         AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.inscricao_id = i.id)
       ORDER BY i.criado_em, i.id`,
    )
    .bind(curso.id)
    .all<Inscricao>();
  if (r.results.length === 0) return 0;
  const congelados = await lerDadosCongelados(db, curso);
  for (const inscricao of r.results) await emitir(db, curso, inscricao, agora, congelados);
  return r.results.length;
}

export async function definirLiberacao(db: D1Database, cursoId: number, liberadoEm: string | null): Promise<void> {
  await db.prepare("UPDATE cursos SET certificados_liberados_em = ? WHERE id = ?").bind(liberadoEm, cursoId).run();
}

/**
 * Marca/desmarca aptos ao certificado (tabela conclusoes, coluna
 * concluinte). Só mexe nas inscrições listadas em `ids`
 * (as que estavam visíveis na tela), para a busca não desmarcar as demais.
 */
export async function salvarConclusoes(
  db: D1Database,
  cursoId: number,
  ids: number[],
  marcados: Set<number>,
  agora: string,
): Promise<void> {
  if (ids.length === 0) return;
  const stmt = db.prepare(
    `INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em)
     SELECT id, ?, ? FROM inscricoes WHERE id = ? AND curso_id = ?
     ON CONFLICT (inscricao_id) DO UPDATE SET concluinte = excluded.concluinte, marcado_em = excluded.marcado_em
     WHERE conclusoes.concluinte != excluded.concluinte`,
  );
  await db.batch(ids.map((id) => stmt.bind(marcados.has(id) ? 1 : 0, agora, id, cursoId)));
}

export type CertificadoDisponivel = {
  slug: string;
  titulo: string;
  municipio: string;
  municipio_uf: string | null;
  carga_horaria: number;
  data_inicio_curso: string | null;
  data_fim_curso: string | null;
  /** 1 = precisa responder o questionário antes de baixar. */
  questionario_pendente: number;
};

/**
 * Cursos em que o CPF tem certificado disponível para download: certificados
 * liberados e (já emitido OU cumpre a regra do curso). Cursos em que o CPF
 * está inscrito mas sem certificado NÃO aparecem (não revelar inscrições).
 */
export async function listarCertificadosDisponiveis(db: D1Database, cpf: string): Promise<CertificadoDisponivel[]> {
  const elegivel = `CASE c.regra_certificado
      WHEN 'todos_inscritos' THEN 1
      WHEN 'avaliacao_respondida' THEN ${CONDICAO.avaliacao_respondida}
      WHEN 'concluinte_marcado' THEN ${CONDICAO.concluinte_marcado}
      ELSE 0 END`;
  const r = await db
    .prepare(
      `SELECT c.slug, c.titulo, COALESCE(m.nome, c.municipio) AS municipio, m.uf AS municipio_uf,
              c.carga_horaria, c.data_inicio_curso, c.data_fim_curso,
              (c.questionario IS NOT NULL
                AND NOT EXISTS (SELECT 1 FROM certificados ce WHERE ce.inscricao_id = i.id)
                AND NOT (${CONDICAO.avaliacao_respondida})) AS questionario_pendente
       FROM inscricoes i
       JOIN cursos c ON c.id = i.curso_id
       LEFT JOIN municipios m ON m.id = c.municipio_id
       WHERE i.cpf = ? AND c.ativo = 1 AND c.certificados_liberados_em IS NOT NULL
         AND (EXISTS (SELECT 1 FROM certificados ce WHERE ce.inscricao_id = i.id) OR (${elegivel}))
       ORDER BY COALESCE(c.data_fim_curso, c.fim_inscricoes) DESC`,
    )
    .bind(cpf)
    .all<CertificadoDisponivel>();
  return r.results;
}
