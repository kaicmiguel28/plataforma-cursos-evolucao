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

export type ResultadoImportacao = { novos: number; jaInscritos: number; aptosMarcados: number };

/**
 * Importa cursistas de uma lista (curso já realizado): grava só nome e CPF,
 * com origem "importada", sem conferir prazo nem vagas. CPF que já está no
 * curso não é alterado. Com `marcarAptos`, todos os CPFs da lista (novos e
 * já inscritos) ficam aptos ao certificado.
 */
export async function importarCursistas(
  db: D1Database,
  cursoId: number,
  cursistas: { nome: string; cpf: string }[],
  marcarAptos: boolean,
  agora: string,
): Promise<ResultadoImportacao> {
  if (cursistas.length === 0) return { novos: 0, jaInscritos: 0, aptosMarcados: 0 };
  const inserir = db.prepare(
    `INSERT INTO inscricoes (curso_id, nome, cpf, criado_em, origem) VALUES (?, ?, ?, ?, 'importada')
     ON CONFLICT (curso_id, cpf) DO NOTHING`,
  );
  const apto = db.prepare(
    `INSERT INTO conclusoes (inscricao_id, concluinte, marcado_em)
     SELECT id, 1, ? FROM inscricoes WHERE curso_id = ? AND cpf = ?
     ON CONFLICT (inscricao_id) DO UPDATE SET concluinte = 1, marcado_em = excluded.marcado_em
     WHERE conclusoes.concluinte != 1`,
  );
  const resultados = await db.batch([
    ...cursistas.map((c) => inserir.bind(cursoId, c.nome, c.cpf, agora)),
    ...(marcarAptos ? cursistas.map((c) => apto.bind(agora, cursoId, c.cpf)) : []),
  ]);
  const novos = resultados.slice(0, cursistas.length).filter((r) => r.meta.changes > 0).length;
  const aptosMarcados = resultados.slice(cursistas.length).filter((r) => r.meta.changes > 0).length;
  return { novos, jaInscritos: cursistas.length - novos, aptosMarcados };
}
