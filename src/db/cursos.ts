import type { Curso, EstadoInscricoes } from "../tipos";
import type { DadosCurso } from "../lib/validacao";

export type CursoComTotal = Curso & { total_inscritos: number };

const SELECT_COM_TOTAL = `
  SELECT c.*, (SELECT COUNT(*) FROM inscricoes i WHERE i.curso_id = c.id) AS total_inscritos
  FROM cursos c`;

export async function buscarCursoAtivoPorSlug(db: D1Database, slug: string): Promise<CursoComTotal | null> {
  return db.prepare(`${SELECT_COM_TOTAL} WHERE c.slug = ? AND c.ativo = 1`).bind(slug).first<CursoComTotal>();
}

export async function buscarCursoPorId(db: D1Database, id: number): Promise<CursoComTotal | null> {
  return db.prepare(`${SELECT_COM_TOTAL} WHERE c.id = ?`).bind(id).first<CursoComTotal>();
}

export async function listarCursosAtivos(db: D1Database): Promise<CursoComTotal[]> {
  const r = await db.prepare(`${SELECT_COM_TOTAL} WHERE c.ativo = 1 ORDER BY c.inicio_inscricoes DESC`).all<CursoComTotal>();
  return r.results;
}

export async function listarTodosCursos(db: D1Database): Promise<CursoComTotal[]> {
  const r = await db.prepare(`${SELECT_COM_TOTAL} ORDER BY c.inicio_inscricoes DESC`).all<CursoComTotal>();
  return r.results;
}

export async function slugEmUso(db: D1Database, slug: string, ignorarId?: number): Promise<boolean> {
  const r = await db
    .prepare("SELECT 1 FROM cursos WHERE slug = ? AND id != ?")
    .bind(slug, ignorarId ?? -1)
    .first();
  return r !== null;
}

const COLUNAS = [
  "slug",
  "titulo",
  "descricao",
  "programacao",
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
] as const satisfies readonly (keyof DadosCurso)[];

export async function criarCurso(db: D1Database, dados: DadosCurso): Promise<number> {
  const r = await db
    .prepare(
      `INSERT INTO cursos (${COLUNAS.join(", ")}) VALUES (${COLUNAS.map(() => "?").join(", ")}) RETURNING id`,
    )
    .bind(...COLUNAS.map((c) => dados[c]))
    .first<{ id: number }>();
  return r!.id;
}

export async function atualizarCurso(db: D1Database, id: number, dados: DadosCurso): Promise<void> {
  await db
    .prepare(
      `UPDATE cursos SET ${COLUNAS.map((c) => `${c} = ?`).join(", ")},
         atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE id = ?`,
    )
    .bind(...COLUNAS.map((c) => dados[c]), id)
    .run();
}

/** Situação das inscrições em `agora` (ISO UTC). */
export function estadoInscricoes(curso: CursoComTotal, agora: string): EstadoInscricoes {
  if (agora < curso.inicio_inscricoes) return "em_breve";
  if (agora >= curso.fim_inscricoes) return "encerradas";
  if (curso.vagas !== null && curso.total_inscritos >= curso.vagas) return "esgotadas";
  return "abertas";
}
