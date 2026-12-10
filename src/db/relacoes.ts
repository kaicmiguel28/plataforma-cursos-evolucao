import { removerAcentos } from "../lib/texto";
import type { Curso, Inscricao, Relacao, RelacaoResumo, Snapshot } from "../tipos";

// Tipos da relação ficam em src/tipos.ts (o gerador de PDF no navegador os usa).
export type { CursoSnapshot, InscritoSnapshot, Relacao, RelacaoResumo, Snapshot } from "../tipos";

export async function listarInscricoes(db: D1Database, cursoId: number): Promise<Inscricao[]> {
  const r = await db
    .prepare("SELECT * FROM inscricoes WHERE curso_id = ? ORDER BY criado_em, id")
    .bind(cursoId)
    .all<Inscricao>();
  return r.results;
}

export async function listarRelacoes(db: D1Database, cursoId: number): Promise<RelacaoResumo[]> {
  const r = await db
    .prepare(
      `SELECT id, curso_id, numero, gerada_em, total_inscritos, hash_sha256
       FROM relacoes WHERE curso_id = ? ORDER BY numero DESC`,
    )
    .bind(cursoId)
    .all<RelacaoResumo>();
  return r.results;
}

export async function buscarRelacao(db: D1Database, id: number): Promise<Relacao | null> {
  const r = await db
    .prepare("SELECT * FROM relacoes WHERE id = ?")
    .bind(id)
    .first<RelacaoResumo & { snapshot: string }>();
  if (!r) return null;
  return { ...r, snapshot: JSON.parse(r.snapshot) as Snapshot };
}

async function sha256Hex(texto: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Gera e congela a relação oficial de inscritos do curso.
 *
 * O snapshot é montado a partir de uma leitura única das inscrições e
 * gravado junto com o total e o hash. Depois de gravada, a relação não muda
 * (triggers no banco bloqueiam UPDATE/DELETE).
 */
export async function gerarRelacao(db: D1Database, curso: Curso, agora: string): Promise<number> {
  const inscricoes = await listarInscricoes(db, curso.id);

  const snapshot: Snapshot = {
    versao: 1,
    curso: {
      id: curso.id,
      slug: curso.slug,
      titulo: curso.titulo,
      municipio: curso.municipio,
      carga_horaria: curso.carga_horaria,
      inicio_inscricoes: curso.inicio_inscricoes,
      fim_inscricoes: curso.fim_inscricoes,
      data_inicio_curso: curso.data_inicio_curso,
      data_fim_curso: curso.data_fim_curso,
      vagas: curso.vagas,
    },
    inscritos: inscricoes.map((i, indice) => ({
      ordem: indice + 1,
      inscricao_id: i.id,
      nome: i.nome,
      cpf: i.cpf,
      // Importados (só nome e CPF) entram com os demais campos em branco.
      // E-mail e WhatsApp não saem na relação e precisam poder ser apagados.
      email: "",
      whatsapp: "",
      escola: i.escola ?? "",
      funcao: i.funcao ?? "",
      inscrito_em: i.criado_em,
    })),
  };

  const json = JSON.stringify(snapshot);
  const hash = await sha256Hex(json);

  // O número sequencial é calculado na própria instrução para não repetir
  // mesmo com dois cliques simultâneos (UNIQUE garante o resto).
  const r = await db
    .prepare(
      `INSERT INTO relacoes (curso_id, numero, gerada_em, total_inscritos, snapshot, hash_sha256)
       VALUES (?, (SELECT COALESCE(MAX(numero), 0) + 1 FROM relacoes WHERE curso_id = ?), ?, ?, ?, ?)
       RETURNING id`,
    )
    .bind(curso.id, curso.id, agora, snapshot.inscritos.length, json, hash)
    .first<{ id: number }>();
  return r!.id;
}

/** Busca sem diferenciar maiúsculas nem acentos; números casam com CPF/WhatsApp. */
export function filtrarInscricoes(inscricoes: Inscricao[], busca: string): Inscricao[] {
  const normalizar = (s: string) => removerAcentos(s).toLowerCase();
  const termo = normalizar(busca.trim());
  if (!termo) return inscricoes;
  const digitos = busca.replace(/\D/g, "");
  return inscricoes.filter(
    (i) =>
      [i.nome, i.email, i.escola, i.funcao].some((campo) => normalizar(campo ?? "").includes(termo)) ||
      (digitos.length >= 3 && (i.cpf.includes(digitos) || (i.whatsapp ?? "").includes(digitos))),
  );
}
