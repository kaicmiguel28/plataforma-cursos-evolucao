import type { Certificado } from "../tipos";
import { formatarCpf } from "./cpf";
import { cargaHorariaPorExtenso, dataPorExtenso, periodoPorMes } from "./extenso";

/** Trecho de texto com ou sem negrito (o PDF quebra as linhas depois). */
export type Trecho = { texto: string; negrito?: boolean };

const CARGO_PADRAO = "Secretário(a) Municipal de Educação";

/** "Gurjão-PB" (ou só o nome, em certificados antigos sem UF). */
export function municipioComUf(c: Pick<Certificado, "municipio" | "municipio_uf">): string {
  return c.municipio_uf ? `${c.municipio}-${c.municipio_uf}` : c.municipio;
}

/**
 * Frase principal da frente:
 * "portador(a) do CPF nº …, **concluiu com aproveitamento** o **{curso}**,
 * realizado {período por mês}, com carga horária total de **{N} ({extenso}) horas**."
 *
 * Concordância: títulos que começam com "Curso" ficam "o Curso de …"; os
 * demais (ex.: "Formação em …") ficam "o curso Formação em …".
 */
export function trechosCertificado(
  c: Pick<Certificado, "cpf" | "curso_titulo" | "carga_horaria" | "data_inicio_curso" | "data_fim_curso">,
): Trecho[] {
  const titulo = c.curso_titulo.trim();
  const periodo = periodoPorMes(c.data_inicio_curso, c.data_fim_curso);
  return [
    { texto: `portador(a) do CPF nº ${formatarCpf(c.cpf)}, ` },
    { texto: "concluiu com aproveitamento", negrito: true },
    { texto: /^curso\b/i.test(titulo) ? " o " : " o curso " },
    { texto: titulo, negrito: true },
    { texto: periodo ? `, realizado ${periodo}, com carga horária total de ` : ", com carga horária total de " },
    { texto: cargaHorariaPorExtenso(c.carga_horaria), negrito: true },
    { texto: "." },
  ];
}

/** "Gurjão-PB, 10 de novembro de 2026." (data da emissão, em Fortaleza). */
export function localEData(c: Pick<Certificado, "municipio" | "municipio_uf" | "emitido_em">): string {
  return `${municipioComUf(c)}, ${dataPorExtenso(c.emitido_em)}.`;
}

/**
 * Linhas da assinatura do(a) secretário(a): nome (negrito) e cargo com o
 * município. Sem nome cadastrado, o cargo vai em negrito e o município embaixo.
 */
export function assinaturaSecretario(
  c: Pick<Certificado, "secretario_nome" | "secretario_cargo" | "municipio" | "municipio_uf">,
): { nome: string; cargo: string } {
  const cargo = c.secretario_cargo?.trim() || CARGO_PADRAO;
  if (!c.secretario_nome?.trim()) return { nome: cargo, cargo: municipioComUf(c) };
  return { nome: c.secretario_nome.trim(), cargo: `${cargo} de ${municipioComUf(c)}` };
}

/** Módulos congelados no certificado (JSON), ou [] em certificados antigos. */
export function modulosDoCertificado(c: Pick<Certificado, "modulos">): {
  ordem: number;
  tema: string;
  carga_horaria: number | null;
}[] {
  if (!c.modulos) return [];
  try {
    const lista = JSON.parse(c.modulos);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return [];
  }
}
