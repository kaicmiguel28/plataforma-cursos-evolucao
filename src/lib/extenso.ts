import { utcIsoParaLocal } from "./datas";

/**
 * Textos por extenso para o certificado (funções puras).
 */

const UNIDADES = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove"];
const DEZ_A_DEZENOVE = [
  "dez", "onze", "doze", "treze", "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove",
];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = [
  "", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos",
  "novecentos",
];

function feminino(palavra: string): string {
  if (palavra === "um") return "uma";
  if (palavra === "dois") return "duas";
  return palavra.replace(/entos$/, "entas"); // duzentos → duzentas …
}

/**
 * 0 a 999 por extenso. `fem` concorda com substantivo feminino
 * ("hora"): 1 → "uma", 2 → "duas", 200 → "duzentas".
 */
export function numeroPorExtenso(n: number, fem = false): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) throw new RangeError(`Fora do intervalo 0–999: ${n}`);
  if (n === 0) return "zero";
  if (n === 100) return "cem";

  const partes: string[] = [];
  const c = Math.floor(n / 100);
  const resto = n % 100;
  if (c > 0) partes.push(CENTENAS[c]!);
  if (resto >= 10 && resto < 20) {
    partes.push(DEZ_A_DEZENOVE[resto - 10]!);
  } else {
    const d = Math.floor(resto / 10);
    const u = resto % 10;
    if (d > 0) partes.push(DEZENAS[d]!);
    if (u > 0) partes.push(UNIDADES[u]!);
  }
  const palavras = fem ? partes.map(feminino) : partes;
  return palavras.join(" e ");
}

/** 180 → "180 (cento e oitenta) horas"; 1 → "1 (uma) hora". Acima de 999: só o número. */
export function cargaHorariaPorExtenso(horas: number): string {
  const unidade = horas === 1 ? "hora" : "horas";
  if (!Number.isInteger(horas) || horas < 1 || horas > 999) return `${horas} ${unidade}`;
  return `${horas} (${numeroPorExtenso(horas, true)}) ${unidade}`;
}

export const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function mesAno(data: string): { mes: string; ano: string } {
  const [ano, mes] = data.split("-") as [string, string];
  return { mes: MESES[Number(mes) - 1]!, ano };
}

/**
 * Período do curso por mês (datas "YYYY-MM-DD"):
 * - mesmo mês: "em julho de 2026"
 * - meses diferentes no mesmo ano: "no período de julho a setembro de 2026"
 * - anos diferentes: "de novembro de 2026 a fevereiro de 2027"
 * - só início: "em julho de 2026"; sem datas: "".
 */
export function periodoPorMes(inicio: string | null, fim: string | null): string {
  if (!inicio) return "";
  const a = mesAno(inicio);
  if (!fim) return `em ${a.mes} de ${a.ano}`;
  const b = mesAno(fim);
  if (a.ano !== b.ano) return `de ${a.mes} de ${a.ano} a ${b.mes} de ${b.ano}`;
  if (a.mes !== b.mes) return `no período de ${a.mes} a ${b.mes} de ${a.ano}`;
  return `em ${a.mes} de ${a.ano}`;
}

/** ISO UTC → "10 de novembro de 2026" (data no horário de Fortaleza). */
export function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = utcIsoParaLocal(iso).slice(0, 10).split("-").map(Number) as [number, number, number];
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}
