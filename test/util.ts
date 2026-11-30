import { env } from "cloudflare:workers";

/**
 * Limpa o banco entre testes. As relações são protegidas por triggers contra
 * DELETE, então os triggers são removidos, a tabela é limpa e eles são
 * recriados com a mesma definição da migration 0002.
 */
export async function limparBanco(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("DROP TRIGGER IF EXISTS relacoes_sem_delete"),
    env.DB.prepare("DELETE FROM relacoes"),
    env.DB.prepare("DELETE FROM certificados"),
    env.DB.prepare("DELETE FROM conclusoes"),
    env.DB.prepare("DELETE FROM avaliacoes"),
    env.DB.prepare("DELETE FROM inscricoes"),
    env.DB.prepare("DELETE FROM cursos"),
    env.DB.prepare(
      `CREATE TRIGGER relacoes_sem_delete BEFORE DELETE ON relacoes
       BEGIN SELECT RAISE(ABORT, 'relação congelada não pode ser excluída'); END`,
    ),
  ]);
}

const DIA = 24 * 60 * 60 * 1000;

export function isoEmDias(dias: number): string {
  return new Date(Date.now() + dias * DIA).toISOString();
}

export async function criarCurso(opcoes: {
  slug: string;
  inicio?: number;
  fim?: number;
  vagas?: number | null;
  ativo?: number;
}): Promise<number> {
  const r = await env.DB.prepare(
    `INSERT INTO cursos (slug, titulo, carga_horaria, municipio, inicio_inscricoes, fim_inscricoes, vagas, ativo)
     VALUES (?, ?, 40, 'Município Teste', ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      opcoes.slug,
      `Curso ${opcoes.slug}`,
      isoEmDias(opcoes.inicio ?? -1),
      isoEmDias(opcoes.fim ?? 10),
      opcoes.vagas ?? null,
      opcoes.ativo ?? 1,
    )
    .first<{ id: number }>();
  return r!.id;
}

export async function inserirInscricao(
  cursoId: number,
  dados: { nome: string; cpf: string; escola?: string; funcao?: string; criadoEm?: string },
): Promise<number> {
  const quando = dados.criadoEm ?? new Date().toISOString();
  const r = await env.DB.prepare(
    `INSERT INTO inscricoes (curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em)
     VALUES (?, ?, ?, 'pessoa@exemplo.com', '85987654321', ?, ?, ?, ?) RETURNING id`,
  )
    .bind(cursoId, dados.nome, dados.cpf, dados.escola ?? "EMEF Exemplo", dados.funcao ?? "Professora", quando, quando)
    .first<{ id: number }>();
  return r!.id;
}
