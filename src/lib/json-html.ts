/**
 * JSON dentro de <script type="application/json">: não executa (a CSP permite)
 * e é escapado para nenhum texto do banco fechar a tag ("</script>").
 */
export function jsonSeguroParaHtml(valor: unknown): string {
  // <, >, & e os separadores de linha U+2028/U+2029 viram escapes JSON (barra + u + 4 dígitos).
  const perigosos = new RegExp(`[<>&${String.fromCharCode(0x2028, 0x2029)}]`, "g");
  const barra = String.fromCharCode(92);
  return JSON.stringify(valor).replace(perigosos, (ch) => `${barra}u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}
