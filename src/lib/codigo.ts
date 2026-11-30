/**
 * Código de validação de certificado.
 *
 * 12 caracteres do alfabeto Crockford base32 (sem I, L, O, U, que confundem
 * com 1, 0 e V) = 60 bits aleatórios. Impossível de adivinhar na prática e
 * curto o bastante para digitar: XXXX-XXXX-XXXX.
 */
const ALFABETO = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const TAMANHO_CODIGO = 12;

export function gerarCodigo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TAMANHO_CODIGO));
  // 256 é múltiplo de 32: o resto da divisão não tem viés.
  return [...bytes].map((b) => ALFABETO[b % 32]).join("");
}

/**
 * Normaliza o que a pessoa digitou: ignora hífens, espaços e caixa, e
 * corrige letras parecidas com números (O→0, I/L→1). Retorna null se não
 * puder ser um código válido.
 */
export function normalizarCodigo(valor: string): string | null {
  const c = valor
    .toUpperCase()
    .replace(/[\s-]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (c.length !== TAMANHO_CODIGO) return null;
  return [...c].every((ch) => ALFABETO.includes(ch)) ? c : null;
}

/** ABCD1234WXYZ → ABCD-1234-WXYZ */
export function formatarCodigo(codigo: string): string {
  return codigo.match(/.{1,4}/g)!.join("-");
}
