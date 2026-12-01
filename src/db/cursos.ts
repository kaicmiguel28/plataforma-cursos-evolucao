import type { Curso, EstadoInscricoes } from "../tipos";
import type { DadosCurso } from "../lib/validacao";

/**
 * Curso com o total de inscritos e os dados do município. O campo
 * `municipio` traz o nome ATUAL do cadastro de municípios (a coluna de texto
 * antiga só é usada se o curso ainda não tiver município ligado).
 */
export type CursoComTotal = Curso & {
  total_inscritos: number;
  municipio_slug: string | null;
  municipio_uf: string | null;
};

const SELECT_COM_TOTAL = `
  SELECT c.*,
         (SELECT COUNT(*) FROM inscricoes i WHERE i.curso_id = c.id) AS total_inscritos,
         m.nome AS municipio_nome, m.slug AS municipio_slug, m.uf AS municipio_uf
  FROM cursos c LEFT JOIN municipios m ON m.id = c.municipio_id`;

type Linha = CursoComTotal & { municipio_nome: string | null };

function paraCurso(linha: Linha): CursoComTotal {
  const { municipio_nome, ...curso } = linha;
  return { ...curso, municipio: municipio_nome ?? curso.municipio };
}

export async function buscarCursoAtivoPorSlug(db: D1Database, slug: string): Promise<CursoComTotal | null> {
  const r = await db.prepare(`${SELECT_COM_TOTAL} WHERE c.slug = ? AND c.ativo = 1`).bind(slug).first<Linha>();
  return r && paraCurso(r);
}

export async function buscarCursoPorId(db: D1Database, id: number): Promise<CursoComTotal | null> {
  const r = await db.prepare(`${SELECT_COM_TOTAL} WHERE c.id = ?`).bind(id).first<Linha>();
  return r && paraCurso(r);
}

/** Cursos ativos; com `municipioSlug`, só os daquele município. */
export async function listarCursosAtivos(db: D1Database, municipioSlug?: string): Promise<CursoComTotal[]> {
  const r = municipioSlug
    ? await db
        .prepare(`${SELECT_COM_TOTAL} WHERE c.ativo = 1 AND m.slug = ? ORDER BY c.inicio_inscricoes DESC`)
        .bind(municipioSlug)
        .all<Linha>()
    : await db.prepare(`${SELECT_COM_TOTAL} WHERE c.ativo = 1 ORDER BY c.inicio_inscricoes DESC`).all<Linha>();
  return r.results.map(paraCurso);
}

export async function listarTodosCursos(db: D1Database): Promise<CursoComTotal[]> {
  const r = await db.prepare(`${SELECT_COM_TOTAL} ORDER BY c.inicio_inscricoes DESC`).all<Linha>();
  return r.results.map(paraCurso);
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
  "municipio_id",
  "municipio",
  "inicio_inscricoes",
  "fim_inscricoes",
  "data_inicio_curso",
  "data_fim_curso",
  "vagas",
  "regra_certificado",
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
