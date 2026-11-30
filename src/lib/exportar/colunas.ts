import type { InscritoSnapshot, Relacao } from "../../db/relacoes";
import { formatarCpf } from "../cpf";
import { formatarData, formatarDataHora } from "../datas";

/**
 * Colunas da relação entregue ao município. E-mail e WhatsApp ficam de fora
 * de propósito (minimização de dados, LGPD): o município só precisa
 * identificar os cursistas. Os contatos continuam no snapshot e no painel.
 */
export const COLUNAS: { titulo: string; valor: (i: InscritoSnapshot) => string }[] = [
  { titulo: "Nº", valor: (i) => String(i.ordem) },
  { titulo: "Nome", valor: (i) => i.nome },
  { titulo: "CPF", valor: (i) => formatarCpf(i.cpf) },
  { titulo: "Escola", valor: (i) => i.escola },
  { titulo: "Função", valor: (i) => i.funcao },
  { titulo: "Inscrição em", valor: (i) => formatarDataHora(i.inscrito_em) },
];

export function periodoCurso(r: Relacao): string | null {
  const { data_inicio_curso: ini, data_fim_curso: fim } = r.snapshot.curso;
  if (ini && fim) return ini === fim ? formatarData(ini) : `${formatarData(ini)} a ${formatarData(fim)}`;
  if (ini) return `a partir de ${formatarData(ini)}`;
  return null;
}

/** Nome-base dos arquivos: relacao-<slug>-n<numero> */
export function nomeArquivo(r: Relacao): string {
  return `relacao-${r.snapshot.curso.slug}-n${r.numero}`;
}

/** Linhas de cabeçalho comuns ao PDF e à planilha. */
export function linhasCabecalho(r: Relacao): string[] {
  const c = r.snapshot.curso;
  const periodo = periodoCurso(r);
  return [
    `Curso: ${c.titulo}`,
    `Município: ${c.municipio}`,
    `Carga horária: ${c.carga_horaria} horas${periodo ? ` · Período do curso: ${periodo}` : ""}`,
    `Inscrições: ${formatarDataHora(c.inicio_inscricoes)} até ${formatarDataHora(c.fim_inscricoes)}`,
    `Gerada em: ${formatarDataHora(r.gerada_em)} (horário de Fortaleza) · Total de inscritos: ${r.total_inscritos}`,
  ];
}
