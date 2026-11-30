import { describe, expect, it } from "vitest";
import { cpfValido, formatarCpf, mascararCpf, normalizarCpf } from "../src/lib/cpf";

describe("CPF", () => {
  it("aceita CPFs válidos com e sem pontuação", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("52998224725")).toBe(true);
    expect(cpfValido("111.444.777-35")).toBe(true);
    // primeiro dígito verificador = 0 (resto 10 → 0)
    expect(cpfValido("123.456.789-09")).toBe(true);
  });

  it("recusa dígito verificador errado", () => {
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("529.982.247-15")).toBe(false);
    expect(cpfValido("123.456.789-00")).toBe(false);
  });

  it("recusa sequências repetidas e tamanho errado", () => {
    expect(cpfValido("000.000.000-00")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("5299822472")).toBe(false);
    expect(cpfValido("529982247250")).toBe(false);
    expect(cpfValido("")).toBe(false);
  });

  it("normaliza, formata e mascara", () => {
    expect(normalizarCpf(" 529.982.247-25 ")).toBe("52998224725");
    expect(formatarCpf("52998224725")).toBe("529.982.247-25");
    expect(mascararCpf("12345678909")).toBe("***.456.789-**");
  });
});
