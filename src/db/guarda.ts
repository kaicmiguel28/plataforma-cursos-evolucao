import { DIAS_GUARDA_CONTATO } from "../config";
import { dataLocal } from "../lib/datas";
import { buscarCursoPorId } from "./cursos";
import { gerarRelacao } from "./relacoes";

/**
 * Fim do prazo de guarda (política de privacidade): apaga e-mail, WhatsApp,
 * escola e função de quem se inscreveu pelo site. Nome, CPF, aptidão,
 * certificado, respostas do questionário e relação oficial continuam.
 *
 * A tabela exige esses campos nas inscrições do site (CHECK da migration
 * 0007), então "apagado" é texto vazio e, no WhatsApp, só zeros.
 */
export const WHATSAPP_APAGADO = "00000000000";

export function contatoApagado(i: { origem: string; email: string | null }): boolean {
  return i.origem === "site" && i.email === "";
}

export async function cursoComContatoApagado(db: D1Database, cursoId: number): Promise<boolean> {
  const r = await db
    .prepare("SELECT 1 FROM inscricoes WHERE curso_id = ? AND origem = 'site' AND email = '' LIMIT 1")
    .bind(cursoId)
    .first();
  return r !== null;
}

/**
 * Roda uma vez por dia (cron em wrangler.jsonc). O último dia do prazo ainda
 * conta: a limpeza acontece no dia seguinte, no calendário de Fortaleza.
 * Curso sem data de fim (nem `guarda_desde`) não entra.
 *
 * A relação oficial traz escola e função e é base de pagamento: se ainda não
 * houver uma com todos os inscritos, ela é congelada antes de apagar.
 */
export async function apagarContatosVencidos(db: D1Database, agora: string): Promise<number> {
  const vencidos = await db
    .prepare(
      `SELECT c.id,
              MAX(i.criado_em) > COALESCE((SELECT MAX(r.gerada_em) FROM relacoes r WHERE r.curso_id = c.id), '')
                AS falta_relacao
       FROM cursos c JOIN inscricoes i ON i.curso_id = c.id AND i.origem = 'site' AND i.email != ''
       WHERE date(COALESCE(c.guarda_desde, c.data_fim_curso), ?) < ?
         AND c.fim_inscricoes <= ?
       GROUP BY c.id`,
    )
    .bind(`+${DIAS_GUARDA_CONTATO} days`, dataLocal(agora), agora)
    .all<{ id: number; falta_relacao: number }>();

  let apagados = 0;
  for (const { id, falta_relacao } of vencidos.results) {
    try {
      if (falta_relacao) await gerarRelacao(db, (await buscarCursoPorId(db, id))!, agora);
      const r = await db
        .prepare(
          `UPDATE inscricoes SET email = '', whatsapp = ?, escola = '', funcao = ''
           WHERE curso_id = ? AND origem = 'site' AND email != ''`,
        )
        .bind(WHATSAPP_APAGADO, id)
        .run();
      apagados += r.meta.changes;
    } catch (e) {
      // Um curso com problema não impede os outros; tenta de novo no dia seguinte.
      console.error(`Limpeza do curso ${id} falhou`, e);
    }
  }
  return apagados;
}
