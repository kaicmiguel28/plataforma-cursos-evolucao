import { strToU8, zipSync } from "fflate";
import type { Relacao } from "../../db/relacoes";
import { COLUNAS, linhasCabecalho } from "./colunas";

/**
 * Gera um .xlsx mínimo (Office Open XML) sem dependências pesadas: só os XMLs
 * obrigatórios compactados com fflate. Todas as células são texto (CPF não
 * perde zeros à esquerda), exceto o Nº, que é número.
 */

function xml(valor: string): string {
  return valor
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "") // caracteres proibidos em XML
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function nomeColuna(indice: number): string {
  let n = indice + 1;
  let s = "";
  while (n > 0) {
    const resto = (n - 1) % 26;
    s = String.fromCharCode(65 + resto) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/** Estilos: 0 = normal, 1 = negrito, 2 = título (negrito maior). */
function celTexto(ref: string, valor: string, estilo = 0): string {
  const s = estilo ? ` s="${estilo}"` : "";
  return `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xml(valor)}</t></is></c>`;
}

function celNumero(ref: string, valor: number): string {
  return `<c r="${ref}"><v>${valor}</v></c>`;
}

export function gerarXlsx(r: Relacao): Uint8Array {
  const linhas: string[] = [];
  let numLinha = 0;
  const addLinha = (celulas: string) => {
    linhas.push(`<row r="${numLinha}">${celulas}</row>`);
  };

  numLinha++;
  addLinha(celTexto(`A${numLinha}`, `Relação de inscritos nº ${r.numero}`, 2));
  for (const texto of linhasCabecalho(r)) {
    numLinha++;
    addLinha(celTexto(`A${numLinha}`, texto));
  }
  numLinha++; // linha em branco

  numLinha++;
  const linhaTitulos = numLinha;
  addLinha(COLUNAS.map((c, i) => celTexto(`${nomeColuna(i)}${numLinha}`, c.titulo, 1)).join(""));

  for (const inscrito of r.snapshot.inscritos) {
    numLinha++;
    addLinha(
      COLUNAS.map((c, i) => {
        const ref = `${nomeColuna(i)}${numLinha}`;
        return i === 0 ? celNumero(ref, inscrito.ordem) : celTexto(ref, c.valor(inscrito));
      }).join(""),
    );
  }

  const larguras = [6, 40, 16, 36, 26, 20];
  const cols = larguras.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const ultimaCol = nomeColuna(COLUNAS.length - 1);

  const sheet =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${linhaTitulos}" topLeftCell="A${linhaTitulos + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${cols}</cols>` +
    `<sheetData>${linhas.join("")}</sheetData>` +
    `<autoFilter ref="A${linhaTitulos}:${ultimaCol}${Math.max(numLinha, linhaTitulos)}"/>` +
    `</worksheet>`;

  const arquivos: Record<string, string> = {
    "[Content_Types].xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
      `<Default Extension="xml" ContentType="application/xml"/>` +
      `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
      `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
      `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
      `</Types>`,
    "_rels/.rels":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
      `</Relationships>`,
    "xl/workbook.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
      `<sheets><sheet name="Inscritos" sheetId="1" r:id="rId1"/></sheets>` +
      `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">Inscritos!$A$${linhaTitulos}:$${ultimaCol}$${Math.max(numLinha, linhaTitulos)}</definedName></definedNames>` +
      `</workbook>`,
    "xl/_rels/workbook.xml.rels":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
      `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
      `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
      `</Relationships>`,
    "xl/styles.xml":
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>` +
      `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
      `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
      `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
      `<cellXfs count="3">` +
      `<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>` +
      `<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
      `<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>` +
      `</cellXfs>` +
      `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
      `</styleSheet>`,
    "xl/worksheets/sheet1.xml": sheet,
  };

  return zipSync(Object.fromEntries(Object.entries(arquivos).map(([nome, conteudo]) => [nome, strToU8(conteudo)])));
}
