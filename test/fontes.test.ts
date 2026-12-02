import fontkit from "@pdf-lib/fontkit";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import atkinsonBold from "../public/certificado/AtkinsonHyperlegible-Bold.ttf";
import atkinson from "../public/certificado/AtkinsonHyperlegible-Regular.ttf";
import soraBold from "../public/certificado/Sora-Bold.ttf";
import soraExtra from "../public/certificado/Sora-ExtraBold.ttf";
import logo from "../public/certificado/logo-evolucao.png";

/** Caracteres que o certificado usa e que fogem do ASCII básico. */
const NECESSARIOS = "ÁÀÂÃÉÊÍÓÔÕÚÇáàâãéêíóôõúçº·–—“”’ª";

describe("fontes e imagens embutidas no Worker", () => {
  it("as quatro fontes carregam, embutem e cobrem os caracteres do português", async () => {
    const doc = await PDFDocument.create();
    doc.registerFontkit(fontkit);
    for (const dados of [soraBold, soraExtra, atkinson, atkinsonBold]) {
      expect(dados.byteLength).toBeGreaterThan(40_000);
      const fonte = await doc.embedFont(dados, { subset: true });
      const conjunto = new Set(fonte.getCharacterSet());
      const faltando = [...NECESSARIOS].filter((ch) => !conjunto.has(ch.codePointAt(0)!));
      expect(faltando, fonte.name).toEqual([]);
    }
  });

  it("a logo da Evolução para o certificado é um PNG válido", async () => {
    const doc = await PDFDocument.create();
    const img = await doc.embedPng(logo);
    expect(img.height).toBe(260);
  });
});
