/** "Gonçalves" → "Goncalves" (remove as marcas combinantes após decompor). */
export function removerAcentos(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "");
}

/** "Mãe d'Água" → "mae-dagua" (mesma regra da migration 0004). */
export function gerarSlug(texto: string): string {
  return removerAcentos(texto)
    .toLowerCase()
    .replace(/['’.,()]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * As fontes padrão do PDF (Helvetica) só codificam WinAnsi (Latin-1 +
 * alguns símbolos). Acentos do português estão incluídos; para qualquer
 * outro caractere, tentamos remover o diacrítico e, em último caso, "?".
 */
const EXTRAS_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
export function winAnsi(texto: string): string {
  let saida = "";
  for (const ch of texto.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || EXTRAS_WINANSI.has(ch)) {
      saida += ch;
    } else if (cp === 0x09 || cp === 0x0a || cp === 0x0d) {
      saida += " ";
    } else {
      const base = removerAcentos(ch);
      saida += base && [...base].every((b) => b.codePointAt(0)! <= 0xff) ? base : "?";
    }
  }
  return saida;
}
