import type { RespostasGuardadas } from "../questionarios";

/**
 * Questionário respondido pelo cursista antes do certificado (tabela
 * avaliacoes; a coluna nota não é usada).
 */

export async function respondeuQuestionario(db: D1Database, inscricaoId: number): Promise<boolean> {
  const r = await db
    .prepare("SELECT 1 FROM avaliacoes WHERE inscricao_id = ? AND respondida_em IS NOT NULL")
    .bind(inscricaoId)
    .first();
  return r !== null;
}

/**
 * Grava as respostas e, se a inscrição ainda não tinha aceite da política
 * (importados), registra o aceite dado no mesmo envio. A primeira resposta
 * vale: enviar de novo não muda o que já foi gravado.
 */
export async function salvarRespostas(
  db: D1Database,
  inscricaoId: number,
  guardadas: RespostasGuardadas,
  agora: string,
): Promise<void> {
  await db.batch([
    db
      .prepare(
        `INSERT INTO avaliacoes (inscricao_id, respondida_em, respostas) VALUES (?, ?, ?)
         ON CONFLICT (inscricao_id) DO UPDATE SET respondida_em = excluded.respondida_em, respostas = excluded.respostas
         WHERE avaliacoes.respondida_em IS NULL`,
      )
      .bind(inscricaoId, agora, JSON.stringify(guardadas)),
    db.prepare("UPDATE inscricoes SET aceite_lgpd_em = ? WHERE id = ? AND aceite_lgpd_em IS NULL").bind(agora, inscricaoId),
  ]);
}

export type RespostaDoCurso = { respondida_em: string; respostas: RespostasGuardadas };

/** Respostas do curso (sem identificar quem respondeu), na ordem de envio. */
export async function listarRespostas(db: D1Database, cursoId: number): Promise<RespostaDoCurso[]> {
  const r = await db
    .prepare(
      `SELECT a.respondida_em, a.respostas FROM avaliacoes a
       JOIN inscricoes i ON i.id = a.inscricao_id
       WHERE i.curso_id = ? AND a.respondida_em IS NOT NULL AND a.respostas IS NOT NULL
       ORDER BY a.respondida_em, a.inscricao_id`,
    )
    .bind(cursoId)
    .all<{ respondida_em: string; respostas: string }>();
  return r.results.map((l) => ({ respondida_em: l.respondida_em, respostas: JSON.parse(l.respostas) as RespostasGuardadas }));
}
