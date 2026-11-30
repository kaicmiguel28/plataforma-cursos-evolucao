import type { DadosInscricao } from "../lib/validacao";

export type ResultadoInscricao =
  | { ok: true; id: number; criadoEm: string }
  | { ok: false; motivo: "duplicada" | "indisponivel" };

export async function cpfJaInscrito(db: D1Database, cursoId: number, cpf: string): Promise<boolean> {
  const r = await db.prepare("SELECT 1 FROM inscricoes WHERE curso_id = ? AND cpf = ?").bind(cursoId, cpf).first();
  return r !== null;
}

/**
 * Grava a inscrição numa única instrução SQL que confere, no mesmo instante,
 * curso ativo, prazo e vagas. Como o D1 executa escritas em série, duas
 * pessoas não conseguem ocupar a mesma última vaga.
 *
 * "indisponivel" = fora do prazo, curso inativo ou vagas esgotadas
 * (quem chama decide a mensagem consultando o estado atual do curso).
 */
export async function inscrever(
  db: D1Database,
  cursoId: number,
  dados: DadosInscricao,
  agora: string,
): Promise<ResultadoInscricao> {
  try {
    const r = await db
      .prepare(
        `INSERT INTO inscricoes (curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em)
         SELECT c.id, ?, ?, ?, ?, ?, ?, ?, ?
         FROM cursos c
         WHERE c.id = ?
           AND c.ativo = 1
           AND ? >= c.inicio_inscricoes
           AND ? < c.fim_inscricoes
           AND (c.vagas IS NULL OR (SELECT COUNT(*) FROM inscricoes i WHERE i.curso_id = c.id) < c.vagas)
         RETURNING id`,
      )
      .bind(
        dados.nome,
        dados.cpf,
        dados.email,
        dados.whatsapp,
        dados.escola,
        dados.funcao,
        agora, // aceite_lgpd_em: o aceite é dado no mesmo envio
        agora,
        cursoId,
        agora,
        agora,
      )
      .first<{ id: number }>();

    if (!r) return { ok: false, motivo: "indisponivel" };
    return { ok: true, id: r.id, criadoEm: agora };
  } catch (e) {
    if (e instanceof Error && e.message.includes("UNIQUE constraint failed")) {
      return { ok: false, motivo: "duplicada" };
    }
    throw e;
  }
}
