import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Relacao } from "../../db/relacoes";
import { COLUNAS, linhasCabecalho } from "./colunas";

// A4 paisagem, em pontos.
const LARGURA = 841.89;
const ALTURA = 595.28;
const MARGEM = 36;
const AREA = LARGURA - 2 * MARGEM;

const TAM_TEXTO = 9;
const ENTRELINHA = 11;
const PAD = 4;
// Larguras proporcionais das colunas (somam 1).
const PROPORCOES = [0.04, 0.29, 0.12, 0.26, 0.16, 0.13];
const LARGURAS = PROPORCOES.map((p) => p * AREA);

const COR_TEXTO = rgb(0.1, 0.1, 0.1);
const COR_SUAVE = rgb(0.35, 0.35, 0.35);
const COR_LINHA = rgb(0.75, 0.75, 0.75);
const COR_FUNDO_TITULO = rgb(0.92, 0.93, 0.95);

/**
 * As fontes padrão do PDF (Helvetica) só codificam WinAnsi (Latin-1 +
 * alguns símbolos). Acentos do português estão incluídos; para qualquer
 * outro caractere, tentamos remover o diacrítico e, em último caso, "?".
 */
const EXTRAS_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
function winAnsi(texto: string): string {
  let saida = "";
  for (const ch of texto.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || EXTRAS_WINANSI.has(ch)) {
      saida += ch;
    } else if (cp === 0x09 || cp === 0x0a || cp === 0x0d) {
      saida += " ";
    } else {
      const base = ch.normalize("NFD").replace(/[̀-ͯ]/g, "");
      saida += base && [...base].every((b) => b.codePointAt(0)! <= 0xff) ? base : "?";
    }
  }
  return saida;
}

/** Quebra o texto em linhas que caibam na largura (quebra palavras longas). */
function quebrar(texto: string, fonte: PDFFont, tamanho: number, largura: number): string[] {
  const palavras = winAnsi(texto).split(/\s+/).filter(Boolean);
  if (palavras.length === 0) return [""];
  const linhas: string[] = [];
  let atual = "";
  const cabe = (s: string) => fonte.widthOfTextAtSize(s, tamanho) <= largura;

  for (let palavra of palavras) {
    const tentativa = atual ? `${atual} ${palavra}` : palavra;
    if (cabe(tentativa)) {
      atual = tentativa;
      continue;
    }
    if (atual) linhas.push(atual);
    // Palavra sozinha maior que a coluna: corta por caracteres.
    while (!cabe(palavra)) {
      let corte = palavra.length - 1;
      while (corte > 1 && !cabe(palavra.slice(0, corte))) corte--;
      linhas.push(palavra.slice(0, corte));
      palavra = palavra.slice(corte);
    }
    atual = palavra;
  }
  if (atual) linhas.push(atual);
  return linhas;
}

export async function gerarPdf(r: Relacao): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);

  const curso = r.snapshot.curso;
  doc.setTitle(winAnsi(`Relação de inscritos nº ${r.numero} — ${curso.titulo}`));
  doc.setSubject(winAnsi(`Município: ${curso.municipio}`));
  doc.setCreator("Plataforma de cursos");
  doc.setProducer("pdf-lib");
  doc.setCreationDate(new Date(r.gerada_em));
  doc.setModificationDate(new Date(r.gerada_em));

  const paginas: PDFPage[] = [];
  let pagina!: PDFPage;
  let y = 0;

  const texto = (s: string, x: number, yy: number, fonte = normal, tamanho = TAM_TEXTO, cor = COR_TEXTO) =>
    pagina.drawText(winAnsi(s), { x, y: yy, font: fonte, size: tamanho, color: cor });

  const desenharTitulosColunas = () => {
    const altura = ENTRELINHA + 2 * PAD;
    pagina.drawRectangle({ x: MARGEM, y: y - altura, width: AREA, height: altura, color: COR_FUNDO_TITULO });
    let x = MARGEM;
    COLUNAS.forEach((c, i) => {
      texto(c.titulo, x + PAD, y - PAD - TAM_TEXTO + 1, negrito);
      x += LARGURAS[i]!;
    });
    y -= altura;
  };

  const novaPagina = (primeira: boolean) => {
    pagina = doc.addPage([LARGURA, ALTURA]);
    paginas.push(pagina);
    y = ALTURA - MARGEM;

    if (primeira) {
      texto(`RELAÇÃO DE INSCRITOS Nº ${r.numero}`, MARGEM, y - 14, negrito, 14);
      y -= 24;
      for (const linha of linhasCabecalho(r)) {
        for (const parte of quebrar(linha, normal, 10, AREA)) {
          texto(parte, MARGEM, y - 10, normal, 10);
          y -= 13;
        }
      }
      y -= 8;
    } else {
      texto(`Relação de inscritos nº ${r.numero} — ${curso.titulo} (continuação)`, MARGEM, y - 10, negrito, 10);
      y -= 20;
    }
    desenharTitulosColunas();
  };

  const LIMITE_INFERIOR = MARGEM + 24; // espaço do rodapé

  novaPagina(true);

  if (r.snapshot.inscritos.length === 0) {
    texto("Nenhum inscrito no momento da geração.", MARGEM + PAD, y - PAD - TAM_TEXTO, normal);
    y -= ENTRELINHA + 2 * PAD;
  }

  for (const inscrito of r.snapshot.inscritos) {
    const celulas = COLUNAS.map((c, i) => quebrar(c.valor(inscrito), normal, TAM_TEXTO, LARGURAS[i]! - 2 * PAD));
    const nLinhas = Math.max(...celulas.map((l) => l.length));
    const altura = nLinhas * ENTRELINHA + 2 * PAD;

    if (y - altura < LIMITE_INFERIOR) novaPagina(false);

    let x = MARGEM;
    celulas.forEach((linhas, i) => {
      linhas.forEach((linha, n) => texto(linha, x + PAD, y - PAD - TAM_TEXTO + 1 - n * ENTRELINHA));
      x += LARGURAS[i]!;
    });
    y -= altura;
    pagina.drawLine({
      start: { x: MARGEM, y },
      end: { x: MARGEM + AREA, y },
      thickness: 0.5,
      color: COR_LINHA,
    });
  }

  // Total ao final da tabela.
  if (y - 30 < LIMITE_INFERIOR) novaPagina(false);
  y -= 18;
  texto(`Total de inscritos: ${r.total_inscritos}`, MARGEM, y, negrito, 11);

  // Rodapé com paginação e código de conferência (início do hash SHA-256).
  const codigo = r.hash_sha256.slice(0, 16).toUpperCase();
  paginas.forEach((p, i) => {
    pagina = p;
    const esquerda = `Relação nº ${r.numero} · ${curso.municipio} · Código de conferência: ${codigo}`;
    texto(esquerda, MARGEM, MARGEM - 8, normal, 8, COR_SUAVE);
    const direita = `Página ${i + 1} de ${paginas.length}`;
    texto(direita, LARGURA - MARGEM - normal.widthOfTextAtSize(direita, 8), MARGEM - 8, normal, 8, COR_SUAVE);
  });

  return doc.save();
}
