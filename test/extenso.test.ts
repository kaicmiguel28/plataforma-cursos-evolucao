import { describe, expect, it } from "vitest";
import { cargaHorariaPorExtenso, dataPorExtenso, numeroPorExtenso, periodoPorMes } from "../src/lib/extenso";

describe("número por extenso", () => {
  it("masculino (padrão)", () => {
    expect(numeroPorExtenso(1)).toBe("um");
    expect(numeroPorExtenso(14)).toBe("quatorze");
    expect(numeroPorExtenso(21)).toBe("vinte e um");
    expect(numeroPorExtenso(100)).toBe("cem");
    expect(numeroPorExtenso(101)).toBe("cento e um");
    expect(numeroPorExtenso(110)).toBe("cento e dez");
    expect(numeroPorExtenso(999)).toBe("novecentos e noventa e nove");
  });

  it("feminino concorda com “hora”", () => {
    expect(numeroPorExtenso(1, true)).toBe("uma");
    expect(numeroPorExtenso(2, true)).toBe("duas");
    expect(numeroPorExtenso(12, true)).toBe("doze");
    expect(numeroPorExtenso(200, true)).toBe("duzentas");
    expect(numeroPorExtenso(321, true)).toBe("trezentas e vinte e uma");
    expect(numeroPorExtenso(502, true)).toBe("quinhentas e duas");
  });

  it("recusa fora de 0–999", () => {
    expect(() => numeroPorExtenso(1000)).toThrow(RangeError);
    expect(() => numeroPorExtenso(-1)).toThrow(RangeError);
    expect(() => numeroPorExtenso(1.5)).toThrow(RangeError);
  });
});

describe("carga horária por extenso", () => {
  it("formata como no certificado", () => {
    expect(cargaHorariaPorExtenso(180)).toBe("180 (cento e oitenta) horas");
    expect(cargaHorariaPorExtenso(1)).toBe("1 (uma) hora");
    expect(cargaHorariaPorExtenso(40)).toBe("40 (quarenta) horas");
    expect(cargaHorariaPorExtenso(200)).toBe("200 (duzentas) horas");
  });

  it("acima de 999 mostra só o número", () => {
    expect(cargaHorariaPorExtenso(1200)).toBe("1200 horas");
  });
});

describe("período por mês", () => {
  it("mesmo mês", () => {
    expect(periodoPorMes("2026-07-01", "2026-07-31")).toBe("em julho de 2026");
  });
  it("meses diferentes no mesmo ano", () => {
    expect(periodoPorMes("2026-07-10", "2026-09-05")).toBe("no período de julho a setembro de 2026");
  });
  it("anos diferentes", () => {
    expect(periodoPorMes("2026-11-10", "2027-02-20")).toBe("de novembro de 2026 a fevereiro de 2027");
  });
  it("só início ou sem datas", () => {
    expect(periodoPorMes("2027-03-02", null)).toBe("em março de 2027");
    expect(periodoPorMes(null, null)).toBe("");
  });
});

describe("data por extenso", () => {
  it("usa o horário de Fortaleza", () => {
    expect(dataPorExtenso("2026-11-10T15:00:00.000Z")).toBe("10 de novembro de 2026");
    // 01:30 UTC do dia 11 ainda é dia 10 em Fortaleza (UTC−3).
    expect(dataPorExtenso("2026-11-11T01:30:00.000Z")).toBe("10 de novembro de 2026");
  });
});
