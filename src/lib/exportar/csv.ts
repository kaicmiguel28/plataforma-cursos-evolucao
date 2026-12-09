import type { Relacao } from "../../tipos";
import { COLUNAS } from "./colunas";

/**
 * Campos que começam com = + - @ podem ser interpretados como fórmula pelo
 * Excel (CSV injection). Prefixamos com apóstrofo.
 */
function protegerFormula(valor: string): string {
  return /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
}

function celula(valor: string): string {
  const v = protegerFormula(valor);
  return /[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * CSV no padrão que o Excel em português abre direto: separador ";",
 * UTF-8 com BOM e quebras CRLF.
 */
export function gerarCsv(r: Relacao): string {
  const linhas = [
    COLUNAS.map((c) => celula(c.titulo)).join(";"),
    ...r.snapshot.inscritos.map((i) => COLUNAS.map((c) => celula(c.valor(i))).join(";")),
  ];
  return "﻿" + linhas.join("\r\n") + "\r\n";
}

/** CSV genérico (mesmo padrão da relação) a partir de linhas já montadas. */
export function linhasParaCsv(linhas: string[][]): string {
  return "﻿" + linhas.map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n";
}
