/** Remove tudo que não for dígito. */
export function normalizarCpf(valor: string): string {
  return valor.replace(/\D/g, "");
}

/** Valida tamanho e dígitos verificadores. Aceita com ou sem pontuação. */
export function cpfValido(valor: string): boolean {
  const cpf = normalizarCpf(valor);
  if (cpf.length !== 11) return false;
  // 000.000.000-00, 111.111.111-11 etc. passam no cálculo, mas são inválidos.
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  const digitos = cpf.split("").map(Number);
  const calcularDv = (quantidade: number): number => {
    let soma = 0;
    for (let i = 0; i < quantidade; i++) {
      soma += digitos[i]! * (quantidade + 1 - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  return calcularDv(9) === digitos[9] && calcularDv(10) === digitos[10];
}

/** 12345678909 → 123.456.789-09 */
export function formatarCpf(valor: string): string {
  const cpf = normalizarCpf(valor);
  if (cpf.length !== 11) return valor;
  return `${cpf.slice(0, 3)}.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-${cpf.slice(9)}`;
}

/** 12345678909 → ***.456.789-** (uso em páginas públicas, LGPD). */
export function mascararCpf(valor: string): string {
  const cpf = normalizarCpf(valor);
  if (cpf.length !== 11) return "***.***.***-**";
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}
