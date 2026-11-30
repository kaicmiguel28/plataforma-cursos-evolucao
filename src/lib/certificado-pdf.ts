import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import qrcode from "qrcode-generator";
import { ASSINATURAS_CERTIFICADO, EMISSOR_CERTIFICADO } from "../config";
import type { Certificado } from "../tipos";
import { formatarCodigo } from "./codigo";
import { formatarCpf } from "./cpf";
import { formatarData, utcIsoParaLocal } from "./datas";
import { winAnsi } from "./texto";

/**
 * Certificado em PDF — MODELO PROVISÓRIO.
 *
 * Layout neutro (A4 paisagem, moldura, texto centralizado, linhas de
 * assinatura, código de validação e QR code). Quando o cliente enviar o
 * modelo oficial (fundo, logo, assinaturas digitalizadas), o fundo entra
 * como imagem e as posições do texto são ajustadas aqui.
 *
 * A nota da avaliação NUNCA aparece no certificado.
 */

const LARGURA = 841.89;
const ALTURA = 595.28;
const COR_PRIMARIA = rgb(0.114, 0.31, 0.569); // #1d4f91, mesma do site
const COR_TEXTO = rgb(0.12, 0.12, 0.12);
const COR_SUAVE = rgb(0.4, 0.4, 0.4);

/** Espaço que não quebra linha (existe no WinAnsi das fontes padrão). */
const NBSP = String.fromCharCode(0xa0);

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

/** ISO UTC → "30 de novembro de 2026" (data em Fortaleza). */
function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = utcIsoParaLocal(iso).slice(0, 10).split("-").map(Number) as [number, number, number];
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

function periodo(c: Certificado): string {
  const { data_inicio_curso: ini, data_fim_curso: fim } = c;
  if (ini && fim && ini !== fim) return `, no período de ${formatarData(ini)} a ${formatarData(fim)}`;
  if (ini) return `, em ${formatarData(ini)}`;
  return "";
}

type Trecho = { texto: string; fonte: PDFFont };

/**
 * Desenha um parágrafo centralizado com trechos de fontes diferentes
 * (ex.: nome em negrito), quebrando por palavras.
 */
function paragrafoCentralizado(
  pagina: PDFPage,
  trechos: Trecho[],
  { y, largura, tamanho, entrelinha }: { y: number; largura: number; tamanho: number; entrelinha: number },
): number {
  // Uma "palavra" pode ter partes em fontes diferentes, ex.: "Silva" (negrito)
  // + "," (normal). Trechos sem espaço entre si ficam grudados na mesma palavra.
  type Parte = { texto: string; fonte: PDFFont; largura: number };
  type Palavra = { partes: Parte[]; largura: number };
  const palavras: Palavra[] = [];
  let colarNaAnterior = false;
  for (const t of trechos) {
    const texto = winAnsi(t.texto);
    // Só quebra em espaço comum: NBSP mantém juntos "40 horas", "04/01/2027 a" etc.
    const pedacos = texto.split(/[ \t\n]+/);
    pedacos.forEach((p, i) => {
      if (!p) return;
      const parte = { texto: p, fonte: t.fonte, largura: t.fonte.widthOfTextAtSize(p, tamanho) };
      const anterior = palavras[palavras.length - 1];
      if (i === 0 && colarNaAnterior && anterior) {
        anterior.partes.push(parte);
        anterior.largura += parte.largura;
      } else {
        palavras.push({ partes: [parte], largura: parte.largura });
      }
    });
    colarNaAnterior = !/\s$/.test(texto);
  }
  const espaco = trechos[0]!.fonte.widthOfTextAtSize(" ", tamanho);

  const linhas: Palavra[][] = [];
  let atual: Palavra[] = [];
  let larguraAtual = 0;
  for (const p of palavras) {
    const nova = atual.length ? larguraAtual + espaco + p.largura : p.largura;
    if (atual.length && nova > largura) {
      linhas.push(atual);
      atual = [p];
      larguraAtual = p.largura;
    } else {
      atual.push(p);
      larguraAtual = nova;
    }
  }
  if (atual.length) linhas.push(atual);

  for (const linha of linhas) {
    const total = linha.reduce((s, p) => s + p.largura, 0) + espaco * (linha.length - 1);
    let x = (LARGURA - total) / 2;
    for (const p of linha) {
      for (const parte of p.partes) {
        pagina.drawText(parte.texto, { x, y, size: tamanho, font: parte.fonte, color: COR_TEXTO });
        x += parte.largura;
      }
      x += espaco;
    }
    y -= entrelinha;
  }
  return y;
}

function centralizado(pagina: PDFPage, texto: string, y: number, fonte: PDFFont, tamanho: number, cor = COR_TEXTO) {
  const t = winAnsi(texto);
  pagina.drawText(t, { x: (LARGURA - fonte.widthOfTextAtSize(t, tamanho)) / 2, y, size: tamanho, font: fonte, color: cor });
}

function desenharQr(pagina: PDFPage, url: string, x: number, y: number, tamanho: number) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const modulo = tamanho / n;
  for (let linha = 0; linha < n; linha++) {
    for (let coluna = 0; coluna < n; coluna++) {
      if (qr.isDark(linha, coluna)) {
        pagina.drawRectangle({
          x: x + coluna * modulo,
          y: y + tamanho - (linha + 1) * modulo,
          width: modulo,
          height: modulo,
          color: rgb(0, 0, 0),
        });
      }
    }
  }
}

/**
 * @param urlValidacao endereço completo da página de validação deste
 *   certificado, ex.: https://dominio/validar/ABCD-1234-WXYZ
 */
export async function gerarCertificadoPdf(c: Certificado, urlValidacao: string): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrito = await doc.embedFont(StandardFonts.HelveticaBold);
  const serifa = await doc.embedFont(StandardFonts.TimesRomanBold);

  doc.setTitle(winAnsi(`Certificado — ${c.nome} — ${c.curso_titulo}`));
  doc.setAuthor(winAnsi(EMISSOR_CERTIFICADO));
  doc.setCreator("Plataforma de cursos");
  doc.setProducer("pdf-lib");
  doc.setCreationDate(new Date(c.emitido_em));
  doc.setModificationDate(new Date(c.emitido_em));

  const pagina = doc.addPage([LARGURA, ALTURA]);

  // Moldura dupla.
  pagina.drawRectangle({ x: 20, y: 20, width: LARGURA - 40, height: ALTURA - 40, borderColor: COR_PRIMARIA, borderWidth: 3 });
  pagina.drawRectangle({ x: 28, y: 28, width: LARGURA - 56, height: ALTURA - 56, borderColor: COR_PRIMARIA, borderWidth: 0.75 });

  centralizado(pagina, EMISSOR_CERTIFICADO, ALTURA - 80, negrito, 13, COR_SUAVE);
  centralizado(pagina, "CERTIFICADO", ALTURA - 140, serifa, 44, COR_PRIMARIA);

  const y = paragrafoCentralizado(
    pagina,
    [
      // Espaços nas pontas dos trechos são intencionais (ver paragrafoCentralizado).
      { texto: "Certificamos que ", fonte: normal },
      { texto: c.nome, fonte: negrito },
      { texto: `, CPF ${formatarCpf(c.cpf)}, participou do curso `, fonte: normal },
      { texto: `“${c.curso_titulo}”`, fonte: negrito },
      {
        texto: `, realizado no município de ${c.municipio}${periodo(c)}, com carga horária de ${c.carga_horaria}${NBSP}horas.`,
        fonte: normal,
      },
    ],
    { y: ALTURA - 210, largura: LARGURA - 200, tamanho: 16, entrelinha: 26 },
  );

  centralizado(pagina, `Emitido em ${dataPorExtenso(c.emitido_em)}.`, Math.min(y - 14, 260), normal, 12, COR_SUAVE);

  // Assinaturas.
  const yAssinatura = 150;
  const n = ASSINATURAS_CERTIFICADO.length;
  const larguraLinha = 210;
  const passo = (LARGURA - 120) / n;
  ASSINATURAS_CERTIFICADO.forEach((a, i) => {
    const centro = 60 + passo * (i + 0.5);
    pagina.drawLine({
      start: { x: centro - larguraLinha / 2, y: yAssinatura },
      end: { x: centro + larguraLinha / 2, y: yAssinatura },
      thickness: 0.75,
      color: COR_TEXTO,
    });
    for (const [texto, fonte, dy] of [
      [a.nome, negrito, 14],
      [a.cargo, normal, 27],
    ] as const) {
      const t = winAnsi(texto);
      pagina.drawText(t, {
        x: centro - fonte.widthOfTextAtSize(t, 10) / 2,
        y: yAssinatura - dy,
        size: 10,
        font: fonte,
        color: COR_TEXTO,
      });
    }
  });

  // Validação: código + endereço + QR code.
  const tamQr = 62;
  desenharQr(pagina, urlValidacao, LARGURA - 40 - tamQr - 6, 40, tamQr);
  const xTexto = 44;
  pagina.drawText(winAnsi(`Código de validação: ${formatarCodigo(c.codigo_validacao)}`), {
    x: xTexto, y: 62, size: 10, font: negrito, color: COR_TEXTO,
  });
  pagina.drawText(winAnsi(`Confira a autenticidade em ${urlValidacao}`), {
    x: xTexto, y: 48, size: 8.5, font: normal, color: COR_SUAVE,
  });

  return doc.save();
}
