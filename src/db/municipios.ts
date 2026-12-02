import type { Municipio } from "../tipos";

export type MunicipioComTotais = Municipio & { total_cursos: number; cursos_ativos: number };

export type DadosMunicipio = {
  slug: string;
  nome: string;
  uf: string;
  secretario_nome: string | null;
  secretario_cargo: string;
  logo_chave: string | null;
  assinatura_chave: string | null;
};

export async function listarMunicipios(db: D1Database): Promise<MunicipioComTotais[]> {
  const r = await db
    .prepare(
      `SELECT m.*,
              (SELECT COUNT(*) FROM cursos c WHERE c.municipio_id = m.id) AS total_cursos,
              (SELECT COUNT(*) FROM cursos c WHERE c.municipio_id = m.id AND c.ativo = 1) AS cursos_ativos
       FROM municipios m ORDER BY m.nome`,
    )
    .all<MunicipioComTotais>();
  return r.results;
}

/**
 * Municípios com ao menos um curso ativo com inscrições abertas ou em breve
 * (filtro da home; cursos encerrados não aparecem lá).
 */
export async function listarMunicipiosComCursosAbertos(db: D1Database, agora: string): Promise<Municipio[]> {
  const r = await db
    .prepare(
      `SELECT m.* FROM municipios m
       WHERE EXISTS (SELECT 1 FROM cursos c WHERE c.municipio_id = m.id AND c.ativo = 1 AND c.fim_inscricoes > ?)
       ORDER BY m.nome`,
    )
    .bind(agora)
    .all<Municipio>();
  return r.results;
}

export async function buscarMunicipio(db: D1Database, id: number): Promise<Municipio | null> {
  return db.prepare("SELECT * FROM municipios WHERE id = ?").bind(id).first<Municipio>();
}

export async function buscarMunicipioPorSlug(db: D1Database, slug: string): Promise<Municipio | null> {
  return db.prepare("SELECT * FROM municipios WHERE slug = ?").bind(slug).first<Municipio>();
}

/** Conflitos de slug ou de nome+UF com outro município. */
export async function conflitosMunicipio(
  db: D1Database,
  dados: { slug: string; nome: string; uf: string },
  ignorarId?: number,
): Promise<{ slug: boolean; nome: boolean }> {
  const r = await db
    .prepare(
      `SELECT
         EXISTS (SELECT 1 FROM municipios WHERE slug = ? AND id != ?) AS slug,
         EXISTS (SELECT 1 FROM municipios WHERE nome = ? AND uf = ? AND id != ?) AS nome`,
    )
    .bind(dados.slug, ignorarId ?? -1, dados.nome, dados.uf, ignorarId ?? -1)
    .first<{ slug: number; nome: number }>();
  return { slug: !!r?.slug, nome: !!r?.nome };
}

const COLUNAS = [
  "slug",
  "nome",
  "uf",
  "secretario_nome",
  "secretario_cargo",
  "logo_chave",
  "assinatura_chave",
] as const satisfies readonly (keyof DadosMunicipio)[];

export async function criarMunicipio(db: D1Database, dados: DadosMunicipio): Promise<number> {
  const r = await db
    .prepare(`INSERT INTO municipios (${COLUNAS.join(", ")}) VALUES (${COLUNAS.map(() => "?").join(", ")}) RETURNING id`)
    .bind(...COLUNAS.map((c) => dados[c]))
    .first<{ id: number }>();
  return r!.id;
}

/**
 * Atualiza o município e mantém em dia a coluna de texto antiga
 * cursos.municipio dos cursos dele (ela só existe por compatibilidade).
 */
export async function atualizarMunicipio(db: D1Database, id: number, dados: DadosMunicipio): Promise<void> {
  await db.batch([
    db
      .prepare(
        `UPDATE municipios SET ${COLUNAS.map((c) => `${c} = ?`).join(", ")},
           atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = ?`,
      )
      .bind(...COLUNAS.map((c) => dados[c]), id),
    db.prepare("UPDATE cursos SET municipio = ? WHERE municipio_id = ?").bind(dados.nome, id),
  ]);
}

/**
 * Imagens que podem ser servidas publicamente: logos de prefeituras e capas
 * de cursos. Assinaturas nunca entram aqui.
 */
export async function arquivoPublico(db: D1Database, chave: string): Promise<boolean> {
  const r = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM municipios WHERE logo_chave = ?)
           OR EXISTS (SELECT 1 FROM cursos WHERE capa_chave = ?) AS publico`,
    )
    .bind(chave, chave)
    .first<{ publico: number }>();
  return !!r?.publico;
}
