import { describe, expect, it } from "vitest";
import { dataValida, formatarData, formatarDataHora, localParaUtcIso, utcIsoParaLocal } from "../src/lib/datas";

describe("datas (America/Fortaleza, UTC−3)", () => {
  it("converte horário local para UTC", () => {
    expect(localParaUtcIso("2027-01-31T23:59")).toBe("2027-02-01T02:59:00.000Z");
    expect(localParaUtcIso("2027-01-10T00:00")).toBe("2027-01-10T03:00:00.000Z");
  });

  it("recusa valores inválidos", () => {
    expect(localParaUtcIso("2027-02-30T10:00")).toBeNull();
    expect(localParaUtcIso("2027-01-10T24:00")).toBeNull();
    expect(localParaUtcIso("10/01/2027 10:00")).toBeNull();
    expect(localParaUtcIso("")).toBeNull();
  });

  it("faz o caminho de volta para o input", () => {
    expect(utcIsoParaLocal("2027-02-01T02:59:00.000Z")).toBe("2027-01-31T23:59");
  });

  it("formata para exibição", () => {
    expect(formatarDataHora("2027-02-01T02:59:00.000Z")).toBe("31/01/2027 às 23:59");
    expect(formatarData("2027-03-05")).toBe("05/03/2027");
  });

  it("valida datas de calendário", () => {
    expect(dataValida("2028-02-29")).toBe(true);
    expect(dataValida("2027-02-29")).toBe(false);
    expect(dataValida("2027-13-01")).toBe(false);
  });
});
