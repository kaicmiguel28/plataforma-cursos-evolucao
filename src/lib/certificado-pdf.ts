import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFEmbeddedPage, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";
import qrcode from "qrcode-generator";
import { EVOLUCAO } from "../config";
import type { Certificado } from "../tipos";
import { formatarCodigo } from "./codigo";
import { SIMBOLO_EVOLUCAO } from "./simbolo-evolucao";
import {
  assinaturaSecretario,
  localEData,
  modulosDoCertificado,
  municipioComUf,
  trechosCertificado,
  type Trecho,
} from "./texto-certificado";
import { removerAcentos } from "./texto";

/**
 * Certificado em PDF — layout "opção 3" escolhido pelo cliente
 * (docs/design/certificado-opcao3-frente.html e -verso.html).
 *
 * As medidas seguem a referência (página de 1123 × 794 px) e são convertidas
 * para A4 paisagem em pontos (× K). Todo texto usa as fontes do site
 * (Sora e Atkinson Hyperlegible, embutidas só com os caracteres usados).
 *
 * Tudo vem dos dados CONGELADOS no certificado (ver db/certificados.ts).
 *
 * O PDF é gerado NO NAVEGADOR do cursista (src/cliente/certificado.ts): embutir
 * as fontes custa ~100 ms de CPU, acima do limite do plano gratuito do Workers.
 * Por isso fontes e logo chegam como parâmetro (arquivos em public/certificado/).
 * A aptidão/nota nunca aparece no certificado.
 */

const LARGURA = 841.89;
const ALTURA = 595.28;
const K = LARGURA / 1123;

const cor = (hex: string): RGB =>
  rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

const C = {
  marinho: cor("#0B2A3F"),
  acao: cor("#0A6A9E"),
  texto: cor("#1C2126"),
  texto2: cor("#4B5563"),
  texto3: cor("#3B4450"),
  celeste: cor("#7FD0F5"),
  linha: cor("#DCE6EE"),
  linhaTabela: cor("#D7E2EA"),
  linhaRodapeVerso: cor("#E1E9EF"),
  divisoria: cor("#C9D6DF"),
  branco: rgb(1, 1, 1),
  preto: rgb(0, 0, 0),
};

/** Arquivos fixos do layout (public/certificado/). */
export type RecursosCertificado = {
  soraBold: ArrayBuffer | Uint8Array;
  soraExtraBold: ArrayBuffer | Uint8Array;
  atkinson: ArrayBuffer | Uint8Array;
  atkinsonBold: ArrayBuffer | Uint8Array;
  logoEvolucao: ArrayBuffer | Uint8Array;
};

/** Endereços públicos dos recursos (o navegador baixa e passa ao gerador). */
export const URLS_RECURSOS: Record<keyof RecursosCertificado, string> = {
  soraBold: "/certificado/Sora-Bold.ttf",
  soraExtraBold: "/certificado/Sora-ExtraBold.ttf",
  atkinson: "/certificado/AtkinsonHyperlegible-Regular.ttf",
  atkinsonBold: "/certificado/AtkinsonHyperlegible-Bold.ttf",
  logoEvolucao: "/certificado/logo-evolucao.png",
};

/** Arquivo guardado no D1 (logo/assinatura), carregado sob demanda. */
export type CarregarArquivo = (chave: string) => Promise<{ tipo: string; dados: Uint8Array } | null>;

type Fontes = { soraBold: PDFFont; soraExtra: PDFFont; normal: PDFFont; negrito: PDFFont };

// ---------------------------------------------------------------- texto

const conjuntos = new WeakMap<PDFFont, Set<number>>();

/** Troca caracteres que a fonte não tem (ex.: emoji) por versões sem acento ou "?". */
function seguro(texto: string, fonte: PDFFont): string {
  let conjunto = conjuntos.get(fonte);
  if (!conjunto) {
    conjunto = new Set(fonte.getCharacterSet());
    conjuntos.set(fonte, conjunto);
  }
  let saida = "";
  for (const ch of texto.normalize("NFC").replace(/[\t\r\n]+/g, " ")) {
    const cp = ch.codePointAt(0)!;
    if (cp === 0xa0 || conjunto.has(cp)) saida += ch;
    else {
      const base = removerAcentos(ch);
      saida += base && [...base].every((b) => conjunto!.has(b.codePointAt(0)!)) ? base : "?";
    }
  }
  return saida;
}

type OpcoesTexto = {
  /** Linha de base, em px a partir do topo da referência. */
  base: number;
  tamanho: number; // px
  fonte: PDFFont;
  cor?: RGB;
  alinhar?: "esq" | "centro" | "dir";
  /** Espaçamento entre letras em px (letter-spacing). */
  espacamento?: number;
};

/** Largura em pontos. */
function larguraTexto(texto: string, o: Pick<OpcoesTexto, "fonte" | "tamanho" | "espacamento">): number {
  const t = seguro(texto, o.fonte);
  return o.fonte.widthOfTextAtSize(t, o.tamanho * K) + (o.espacamento ?? 0) * K * Math.max([...t].length - 1, 0);
}

/** Desenha um texto; `x` em px (ponto de referência conforme o alinhamento). */
function texto(pagina: PDFPage, s: string, x: number, o: OpcoesTexto) {
  const t = seguro(s, o.fonte);
  const tam = o.tamanho * K;
  const largura = larguraTexto(t, o);
  let xpt = x * K;
  if (o.alinhar === "centro") xpt -= largura / 2;
  if (o.alinhar === "dir") xpt -= largura;
  const y = ALTURA - o.base * K;
  const corTexto = o.cor ?? C.texto;
  if (!o.espacamento) {
    pagina.drawText(t, { x: xpt, y, size: tam, font: o.fonte, color: corTexto });
    return;
  }
  for (const ch of t) {
    pagina.drawText(ch, { x: xpt, y, size: tam, font: o.fonte, color: corTexto });
    xpt += o.fonte.widthOfTextAtSize(ch, tam) + o.espacamento * K;
  }
}

type Parte = { texto: string; fonte: PDFFont; largura: number };
type Palavra = { partes: Parte[]; largura: number };
type Quebra = { linhas: Palavra[][]; espaco: number };

/**
 * Quebra trechos (com fontes diferentes) em linhas de no máximo `largura` px.
 * Trechos sem espaço entre si ficam grudados (ex.: "Silva" + ",").
 */
function quebrarTrechos(trechos: { texto: string; fonte: PDFFont }[], tamanho: number, largura: number): Quebra {
  const tam = tamanho * K;
  const palavras: Palavra[] = [];
  let colar = false;
  for (const t of trechos) {
    const s = seguro(t.texto, t.fonte);
    s.split(/ +/).forEach((p, i) => {
      if (!p) return;
      const parte = { texto: p, fonte: t.fonte, largura: t.fonte.widthOfTextAtSize(p, tam) };
      const anterior = palavras[palavras.length - 1];
      if (i === 0 && colar && anterior) {
        anterior.partes.push(parte);
        anterior.largura += parte.largura;
      } else palavras.push({ partes: [parte], largura: parte.largura });
    });
    colar = !/ $/.test(s);
  }
  const espaco = trechos[0]!.fonte.widthOfTextAtSize(" ", tam);
  const maximo = largura * K;
  const linhas: Palavra[][] = [];
  let atual: Palavra[] = [];
  let larg = 0;
  for (const p of palavras) {
    const nova = atual.length ? larg + espaco + p.largura : p.largura;
    if (atual.length && nova > maximo) {
      linhas.push(atual);
      atual = [p];
      larg = p.largura;
    } else {
      atual.push(p);
      larg = nova;
    }
  }
  if (atual.length) linhas.push(atual);
  return { linhas, espaco };
}

/** Desenha linhas já quebradas (centralizadas ou à esquerda). Retorna a próxima base. */
function desenharLinhas(
  pagina: PDFPage,
  q: Quebra,
  o: { centro?: number; esquerda?: number; base: number; tamanho: number; entrelinha: number; cor: RGB },
): number {
  let base = o.base;
  for (const linha of q.linhas) {
    const total = linha.reduce((s, p) => s + p.largura, 0) + q.espaco * (linha.length - 1);
    let x = o.esquerda !== undefined ? o.esquerda * K : o.centro! * K - total / 2;
    for (const p of linha) {
      for (const parte of p.partes) {
        pagina.drawText(parte.texto, { x, y: ALTURA - base * K, size: o.tamanho * K, font: parte.fonte, color: o.cor });
        x += parte.largura;
      }
      x += q.espaco;
    }
    base += o.entrelinha;
  }
  return base;
}

// ---------------------------------------------------------------- formas

/** Retângulo com cantos arredondados (coordenadas em px, a partir do topo). */
function retanguloArredondado(x: number, y: number, w: number, h: number, r: number): string {
  return (
    `M ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} ` +
    `L ${x + w} ${y + h - r} Q ${x + w} ${y + h} ${x + w - r} ${y + h} ` +
    `L ${x + r} ${y + h} Q ${x} ${y + h} ${x} ${y + h - r} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} Z`
  );
}

function caminho(pagina: PDFPage, d: string, corPreenchimento: RGB, opacidade = 1) {
  pagina.drawSvgPath(d, { x: 0, y: ALTURA, scale: K, color: corPreenchimento, opacity: opacidade });
}

function retangulo(pagina: PDFPage, x: number, y: number, w: number, h: number, c: RGB, opacidade = 1) {
  pagina.drawRectangle({ x: x * K, y: ALTURA - (y + h) * K, width: w * K, height: h * K, color: c, opacity: opacidade });
}

function linhaHorizontal(pagina: PDFPage, x1: number, x2: number, y: number, espessura: number, c: RGB) {
  pagina.drawLine({
    start: { x: x1 * K, y: ALTURA - y * K },
    end: { x: x2 * K, y: ALTURA - y * K },
    thickness: espessura * K,
    color: c,
  });
}

/** Mistura linear entre duas cores. */
function misturar(a: RGB, b: RGB, t: number): RGB {
  return rgb(a.red + (b.red - a.red) * t, a.green + (b.green - a.green) * t, a.blue + (b.blue - a.blue) * t);
}

/**
 * Degradê horizontal (o pdf-lib não tem um pronto): faixas finas verticais.
 * `paradas` em posição 0–1, com cor e opacidade.
 */
function degrade(
  pagina: PDFPage,
  x: number,
  y: number,
  w: number,
  h: number,
  paradas: { pos: number; cor: RGB; opacidade: number }[],
  fatias = 64,
) {
  const passo = w / fatias;
  for (let i = 0; i < fatias; i++) {
    const t = (i + 0.5) / fatias;
    let j = 0;
    while (j < paradas.length - 2 && t > paradas[j + 1]!.pos) j++;
    const a = paradas[j]!;
    const b = paradas[j + 1] ?? a;
    const f = b.pos === a.pos ? 0 : (t - a.pos) / (b.pos - a.pos);
    const op = a.opacidade + (b.opacidade - a.opacidade) * f;
    if (op <= 0.003) continue;
    // Faixas opacas se sobrepõem um pouco para não deixar fresta.
    retangulo(pagina, x + i * passo, y, passo + (op >= 0.999 ? 0.5 : 0), h, misturar(a.cor, b.cor, f), op);
  }
}

/** Desenha o símbolo da logo (página embutida) com centro e tamanho em px. */
function simbolo(pagina: PDFPage, s: PDFEmbeddedPage, cx: number, cy: number, tamanho: number, opacidade: number) {
  const t = tamanho * K;
  pagina.drawPage(s, { x: cx * K - t / 2, y: ALTURA - cy * K - t / 2, width: t, height: t, opacity: opacidade });
}

/**
 * Faixa superior: marinho + padrão de símbolos inclinado (como o <pattern>
 * da referência: ladrilho de 150 px girado −12°, dois símbolos por ladrilho)
 * + véu em degradê da esquerda para a direita + barra azul embaixo.
 */
function faixa(pagina: PDFPage, s: PDFEmbeddedPage, altura: number) {
  retangulo(pagina, 0, 0, 1123, altura, C.marinho);
  const ang = (-12 * Math.PI) / 180;
  const girar = (x: number, y: number) => [x * Math.cos(ang) - y * Math.sin(ang), x * Math.sin(ang) + y * Math.cos(ang)];
  const simbolos = [
    { dx: 48, dy: 48, tam: 52, op: 0.75 * 0.55 },
    { dx: 116, dy: 112, tam: 34, op: 0.6 * 0.55 },
  ];
  for (let i = -2; i < 10; i++) {
    for (let j = -2; j < 4; j++) {
      for (const m of simbolos) {
        const [cx, cy] = girar(i * 150 + m.dx, j * 150 + m.dy) as [number, number];
        // Só os que cabem na faixa (o pdf-lib não recorta aqui).
        if (cx < -40 || cx > 1163 || cy < -m.tam || cy > altura - m.tam / 2 - 2) continue;
        simbolo(pagina, s, cx, cy, m.tam, m.op);
      }
    }
  }
  degrade(pagina, 0, 0, 1123, altura, [
    { pos: 0, cor: C.marinho, opacidade: 0.95 },
    { pos: 0.55, cor: C.marinho, opacidade: 0.35 },
    { pos: 1, cor: C.marinho, opacidade: 0 },
  ]);
  degrade(pagina, 0, altura, 1123, 8, [
    { pos: 0, cor: cor("#33B9EA"), opacidade: 1 },
    { pos: 0.6, cor: cor("#0B8BC8"), opacidade: 1 },
    { pos: 1, cor: cor("#7FD0F5"), opacidade: 1 },
  ]);
}

function qrCode(pagina: PDFPage, url: string, x: number, y: number, tamanho: number) {
  const qr = qrcode(0, "M");
  qr.addData(url);
  qr.make();
  const n = qr.getModuleCount();
  const m = tamanho / (n + 2); // margem de 1 módulo
  retangulo(pagina, x, y, tamanho, tamanho, C.branco);
  for (let lin = 0; lin < n; lin++) {
    let inicio = -1;
    for (let col = 0; col <= n; col++) {
      const escuro = col < n && qr.isDark(lin, col);
      if (escuro && inicio < 0) inicio = col;
      if (!escuro && inicio >= 0) {
        retangulo(pagina, x + (inicio + 1) * m, y + (lin + 1) * m, (col - inicio) * m + 0.05, m + 0.05, C.marinho);
        inicio = -1;
      }
    }
  }
}

async function embutirImagem(doc: PDFDocument, arq: { tipo: string; dados: Uint8Array } | null): Promise<PDFImage | null> {
  if (!arq) return null;
  try {
    return arq.tipo === "image/png" ? await doc.embedPng(arq.dados) : await doc.embedJpg(arq.dados);
  } catch {
    return null; // imagem ilegível: o certificado sai sem ela, mas sai
  }
}

/** Desenha a imagem inteira dentro da caixa (px), centralizada ou apoiada na base. */
function imagemContida(
  pagina: PDFPage,
  img: PDFImage,
  x: number,
  y: number,
  w: number,
  h: number,
  alinhar: "centro" | "base" = "centro",
) {
  const escala = Math.min(w / img.width, h / img.height);
  const iw = img.width * escala;
  const ih = img.height * escala;
  const ix = x + (w - iw) / 2;
  const iy = alinhar === "base" ? y + h - ih : y + (h - ih) / 2;
  pagina.drawImage(img, { x: ix * K, y: ALTURA - (iy + ih) * K, width: iw * K, height: ih * K });
}

// ---------------------------------------------------------------- frente

/** Maior tamanho (até 40 px) em que o nome cabe numa linha de `largura` px. */
export function tamanhoDoNome(larguraEm: (tamanho: number) => number, maximo = 40, minimo = 22, largura = 920): number {
  for (let t = maximo; t > minimo; t--) if (larguraEm(t) <= largura) return t;
  return minimo;
}

/** Tamanhos do texto principal/complementar, do maior ao menor. */
const TAMANHOS_CORPO = [
  { principal: 19, comp: 16 },
  { principal: 18, comp: 15 },
  { principal: 17, comp: 14 },
  { principal: 16, comp: 13 },
];
/** O corpo precisa terminar antes daqui (px) para não encostar nas assinaturas. */
const LIMITE_CORPO = 552;

async function frente(
  doc: PDFDocument,
  f: Fontes,
  s: PDFEmbeddedPage,
  c: Certificado,
  url: string,
  logoEvolucaoPng: ArrayBuffer | Uint8Array,
  carregar: CarregarArquivo | undefined,
) {
  const p = doc.addPage([LARGURA, ALTURA]);

  // Marca d'água (atrás de tudo) e faixa superior.
  simbolo(p, s, 242 + 320, 176 + 320, 640, 0.06);
  faixa(p, s, 196);

  // Título da faixa, centralizado na altura do cartão das logos.
  texto(p, "CERTIFICADO", 72, { base: 124, tamanho: 76, fonte: f.soraExtra, cor: C.branco, espacamento: -0.76 });

  // Cartão branco com as logos (Evolução + prefeitura, se houver).
  const logoEvolucao = await doc.embedPng(logoEvolucaoPng);
  const logoMunicipio =
    carregar && c.logo_municipio_chave ? await embutirImagem(doc, await carregar(c.logo_municipio_chave)) : null;
  const logoW = (84 * logoEvolucao.width) / logoEvolucao.height;
  const caixaW = 22 + logoW + 22 + (logoMunicipio ? 18 + 1 + 160 : 0);
  const caixaX = 1123 - 64 - caixaW;
  caminho(p, retanguloArredondado(caixaX + 2, 40 + 8, caixaW - 4, 112, 26), C.preto, 0.18); // sombra
  caminho(p, retanguloArredondado(caixaX, 40, caixaW, 112, 26), C.branco);
  imagemContida(p, logoEvolucao, caixaX + 22, 54, logoW, 84);
  if (logoMunicipio) {
    retangulo(p, caixaX + 22 + logoW + 18, 64, 1, 64, C.divisoria);
    imagemContida(p, logoMunicipio, caixaX + 22 + logoW + 18 + 1 + 18 - 18, 54, 160, 84);
  }

  // ---- Corpo: "Certificamos que", nome, frase, complemento, local e data.
  const nome = c.nome.trim().toUpperCase();
  const tamNome = tamanhoDoNome((t) => larguraTexto(nome, { fonte: f.soraBold, tamanho: t }) / K);
  const qNome = quebrarTrechos([{ texto: nome, fonte: f.soraBold }], tamNome, 920);
  const trechos = trechosCertificado(c).map((t: Trecho) => ({ texto: t.texto, fonte: t.negrito ? f.negrito : f.normal }));
  const complemento = c.texto_complementar?.trim() ?? "";

  // Diminui o texto se um título/complemento muito longo não couber.
  let escolhido = TAMANHOS_CORPO[TAMANHOS_CORPO.length - 1]!;
  for (const t of TAMANHOS_CORPO) {
    const q = quebrarTrechos(trechos, t.principal, 920);
    const qc = complemento ? quebrarTrechos([{ texto: complemento, fonte: f.normal }], t.comp, 920) : null;
    const fim =
      263 + qNome.linhas.length * tamNome * 1.15 + 8 + q.linhas.length * t.principal * 1.5 +
      (qc ? 6 + qc.linhas.length * t.comp * 1.5 : 0) + 8 + 17 * 1.5;
    escolhido = t;
    if (fim <= LIMITE_CORPO) break;
  }

  texto(p, "Certificamos que", 561.5, { base: 257, tamanho: 19, fonte: f.normal, cor: C.texto2, alinhar: "centro" });
  let base = desenharLinhas(p, qNome, {
    centro: 561.5,
    base: 263 + tamNome * 0.95,
    tamanho: tamNome,
    entrelinha: tamNome * 1.15,
    cor: C.acao,
  });
  base += 8 - tamNome * 1.15 + tamNome * 0.2 + escolhido.principal * 1.2;
  base = desenharLinhas(p, quebrarTrechos(trechos, escolhido.principal, 920), {
    centro: 561.5,
    base,
    tamanho: escolhido.principal,
    entrelinha: escolhido.principal * 1.5,
    cor: C.texto,
  });
  if (complemento) {
    base += 6 - escolhido.principal * 1.5 + escolhido.comp * 1.5;
    base = desenharLinhas(p, quebrarTrechos([{ texto: complemento, fonte: f.normal }], escolhido.comp, 920), {
      centro: 561.5,
      base,
      tamanho: escolhido.comp,
      entrelinha: escolhido.comp * 1.5,
      cor: C.texto3,
    });
  }
  texto(p, localEData(c), 561.5, { base: base + 10, tamanho: 17, fonte: f.normal, cor: C.texto3, alinhar: "centro" });

  // ---- Assinaturas: secretário(a) à esquerda, Evolução à direita.
  const LINHA_ASSINATURA = 626;
  const colunas = [
    { x: 133.5, chave: c.assinatura_secretario_chave, ...assinaturaSecretario(c) },
    { x: 609.5, chave: c.evolucao_assinatura_chave, nome: EVOLUCAO.nome, cargo: `CNPJ ${EVOLUCAO.cnpj}` },
  ];
  for (const col of colunas) {
    const img = carregar && col.chave ? await embutirImagem(doc, await carregar(col.chave)) : null;
    if (img) imagemContida(p, img, col.x + 50, LINHA_ASSINATURA - 64, 280, 60, "base");
    linhaHorizontal(p, col.x, col.x + 380, LINHA_ASSINATURA, 1, C.texto);
    texto(p, col.nome, col.x + 190, { base: LINHA_ASSINATURA + 25, tamanho: 16.5, fonte: f.negrito, alinhar: "centro" });
    desenharLinhas(p, quebrarTrechos([{ texto: col.cargo, fonte: f.normal }], 14.5, 400), {
      centro: col.x + 190,
      base: LINHA_ASSINATURA + 44,
      tamanho: 14.5,
      entrelinha: 18,
      cor: C.texto2,
    });
  }

  // ---- Rodapé: dados da Evolução | código + QR.
  linhaHorizontal(p, 80, 1043, 700, 1, C.linha);
  texto(p, `${EVOLUCAO.nome} · CNPJ ${EVOLUCAO.cnpj}`, 80, { base: 727, tamanho: 13, fonte: f.negrito });
  // Endereço e e-mail em linhas separadas: juntos não cabem antes do código.
  for (const [linha, base] of [
    [EVOLUCAO.endereco.replace(/, (?!\d)/g, " · "), 745],
    [EVOLUCAO.email, 763],
  ] as const) {
    texto(p, linha, 80, { base, tamanho: 13, fonte: f.normal, cor: C.texto2 });
  }
  const dominio = url.replace(/^https?:\/\//, "").replace(/\/validar\/.*$/, "");
  qrCode(p, url, 981, 706, 62);
  texto(p, "Código de validação", 969, { base: 722, tamanho: 12.5, fonte: f.normal, cor: C.texto2, alinhar: "dir" });
  texto(p, formatarCodigo(c.codigo_validacao), 969, {
    base: 741,
    tamanho: 15,
    fonte: f.soraBold,
    cor: C.marinho,
    alinhar: "dir",
    espacamento: 0.75,
  });
  texto(p, `Valide em ${dominio}/validar`, 969, { base: 758, tamanho: 12.5, fonte: f.normal, cor: C.texto2, alinhar: "dir" });
}

// ---------------------------------------------------------------- verso

/** Faixa útil da tabela, por página (px a partir do topo). */
const TABELA_TOPO = 194;
const TABELA_FIM = 676;

function cabecalhoVerso(p: PDFPage, f: Fontes, s: PDFEmbeddedPage, c: Certificado, continuacao: boolean) {
  simbolo(p, s, 261 + 300, 170 + 300, 600, 0.06);
  faixa(p, s, 132);

  // Quadro "Carga horária total" à direita.
  const horas = `${c.carga_horaria} ${c.carga_horaria === 1 ? "hora" : "horas"}`;
  const quadroW =
    Math.max(
      larguraTexto(horas, { fonte: f.soraBold, tamanho: 26 }),
      larguraTexto("Carga horária total", { fonte: f.normal, tamanho: 13 }),
    ) /
      K +
    40;
  const quadroX = 1051 - quadroW;
  caminho(p, retanguloArredondado(quadroX, 33, quadroW, 66, 16), C.branco);
  texto(p, "Carga horária total", 1031, { base: 56, tamanho: 13, fonte: f.normal, cor: C.texto2, alinhar: "dir" });
  texto(p, horas, 1031, { base: 86, tamanho: 26, fonte: f.soraBold, cor: C.marinho, alinhar: "dir" });

  // Nome do curso (caixa alta) e título; o nome encolhe ou é abreviado se for longo.
  const espacoTitulo = quadroX - 24 - 72;
  const largura = (t: string, tam: number) => larguraTexto(t, { fonte: f.soraBold, tamanho: tam, espacamento: tam * 0.1 }) / K;
  let titulo = c.curso_titulo.trim().toUpperCase();
  let tam = 14;
  while (tam > 10 && largura(titulo, tam) > espacoTitulo) tam -= 0.5;
  while (largura(titulo, tam) > espacoTitulo && titulo.length > 4) titulo = `${titulo.slice(0, -2).trimEnd()}…`;
  texto(p, titulo, 72, { base: 48, tamanho: tam, fonte: f.soraBold, cor: C.celeste, espacamento: tam * 0.1 });
  texto(p, continuacao ? "Conteúdo programático (continuação)" : "Conteúdo programático", 72, {
    base: 96,
    tamanho: continuacao ? 34 : 42,
    fonte: f.soraExtra,
    cor: C.branco,
  });

  // Cabeçalho da tabela.
  const cab = { base: 181, tamanho: 13, fonte: f.negrito, cor: C.texto2, espacamento: 1 };
  texto(p, "MÓDULO", 72, cab);
  texto(p, "TEMAS", 158, cab);
  texto(p, "CARGA HORÁRIA", 1051, { ...cab, alinhar: "dir" });
}

/**
 * Nome no rodapé do verso: diminui a letra (12,5 → 10,5); se ainda não couber,
 * abrevia o nome tirando palavras do fim ("MARIA DAS GRAÇAS…"), para nunca
 * encostar nos dados da Evolução.
 */
export function encaixarNome(nome: string, cabe: (nome: string, tamanho: number) => boolean): { nome: string; tamanho: number } {
  let tamanho = 12.5;
  while (!cabe(nome, tamanho) && tamanho > 10.5) tamanho -= 0.5;
  const palavras = nome.split(/\s+/);
  let atual = nome;
  while (palavras.length > 1 && !cabe(atual, tamanho)) {
    palavras.pop();
    atual = `${palavras.join(" ")}…`;
  }
  return { nome: atual, tamanho };
}

function rodapeVerso(p: PDFPage, f: Fontes, c: Certificado) {
  linhaHorizontal(p, 72, 1051, 738, 1, C.linhaRodapeVerso);
  const direita = `${EVOLUCAO.nome} · CNPJ ${EVOLUCAO.cnpj}`;
  const partes = (nome: string) => [
    { t: "Certificado de ", f: f.normal, cor: C.texto2 },
    { t: nome, f: f.negrito, cor: C.texto },
    { t: " · Código de validação ", f: f.normal, cor: C.texto2 },
    { t: formatarCodigo(c.codigo_validacao), f: f.negrito, cor: C.texto },
  ];
  const largura = (lista: { t: string; f: PDFFont }[], tamanho: number) =>
    lista.reduce((soma, pt) => soma + larguraTexto(pt.t, { fonte: pt.f, tamanho }) / K, 0);

  const { nome, tamanho } = encaixarNome(
    c.nome.trim().toUpperCase(),
    (n, t) => largura(partes(n), t) <= 979 - 24 - largura([{ t: direita, f: f.normal }], t),
  );

  let x = 72;
  for (const pt of partes(nome)) {
    texto(p, pt.t, x, { base: 760, tamanho, fonte: pt.f, cor: pt.cor });
    x += larguraTexto(pt.t, { fonte: pt.f, tamanho }) / K;
  }
  texto(p, direita, 1051, { base: 760, tamanho, fonte: f.normal, cor: C.texto2, alinhar: "dir" });
}

function verso(doc: PDFDocument, f: Fontes, s: PDFEmbeddedPage, c: Certificado) {
  const modulos = modulosDoCertificado(c);
  if (modulos.length === 0) return; // certificados antigos (sem módulos guardados): só a frente

  let p = doc.addPage([LARGURA, ALTURA]);
  cabecalhoVerso(p, f, s, c, false);
  let y = TABELA_TOPO;
  let primeira = true;
  const novaPagina = () => {
    rodapeVerso(p, f, c);
    p = doc.addPage([LARGURA, ALTURA]);
    cabecalhoVerso(p, f, s, c, true);
    y = TABELA_TOPO;
    primeira = true;
  };

  modulos.forEach((m, i) => {
    const q = quebrarTrechos([{ texto: m.tema, fonte: f.normal }], 17, 747);
    const alturaLinha = 26 + q.linhas.length * 24.1;
    if (y + alturaLinha > TABELA_FIM) novaPagina();
    linhaHorizontal(p, 72, 1051, y, primeira ? 1.5 : 1, primeira ? C.marinho : C.linhaTabela);
    primeira = false;
    texto(p, String(i + 1).padStart(2, "0"), 72, { base: y + 31, tamanho: 18, fonte: f.soraBold, cor: C.acao });
    desenharLinhas(p, q, { esquerda: 158, base: y + 30, tamanho: 17, entrelinha: 24.1, cor: C.texto });
    texto(p, m.carga_horaria === null ? "—" : `${m.carga_horaria}h`, 1051, {
      base: y + 30,
      tamanho: 17,
      fonte: f.negrito,
      alinhar: "dir",
    });
    y += alturaLinha;
  });

  // Linha final e total (vai para a próxima página se não couber).
  if (y + 44 > TABELA_FIM + 40) novaPagina();
  linhaHorizontal(p, 72, 1051, y, 1.5, C.marinho);
  const total = modulos.reduce((t, m) => t + (m.carga_horaria ?? 0), 0) || c.carga_horaria;
  texto(p, "Total", 900, { base: y + 34, tamanho: 16, fonte: f.negrito, cor: C.texto2, alinhar: "dir" });
  texto(p, `${total}h`, 1051, { base: y + 36, tamanho: 22, fonte: f.soraBold, cor: C.marinho, alinhar: "dir" });
  rodapeVerso(p, f, c);
}

// ---------------------------------------------------------------- geral

/** Símbolo da logo desenhado uma vez numa página 100×100, reaproveitada em todo o PDF. */
async function prepararSimbolo(doc: PDFDocument): Promise<PDFEmbeddedPage> {
  const aux = await PDFDocument.create();
  const pagina = aux.addPage([100, 100]);
  for (const parte of SIMBOLO_EVOLUCAO) pagina.drawSvgPath(parte.d, { x: 50, y: 50, color: cor(parte.cor) });
  return doc.embedPage(pagina);
}

/**
 * @param urlValidacao endereço completo da validação deste certificado,
 *   ex.: https://dominio/validar/ABCD-1234-WXYZ
 * @param carregar busca logo/assinatura guardadas no D1 pela chave.
 */
export async function gerarCertificadoPdf(
  c: Certificado,
  urlValidacao: string,
  recursos: RecursosCertificado,
  carregar?: CarregarArquivo,
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontes: Fontes = {
    soraBold: await doc.embedFont(recursos.soraBold, { subset: true }),
    soraExtra: await doc.embedFont(recursos.soraExtraBold, { subset: true }),
    normal: await doc.embedFont(recursos.atkinson, { subset: true }),
    negrito: await doc.embedFont(recursos.atkinsonBold, { subset: true }),
  };

  doc.setTitle(`Certificado — ${c.nome} — ${c.curso_titulo}`);
  doc.setAuthor(EVOLUCAO.nome);
  doc.setSubject(`${c.curso_titulo} · ${municipioComUf(c)}`);
  doc.setCreator("Plataforma de cursos da Evolução");
  doc.setProducer("pdf-lib");
  doc.setCreationDate(new Date(c.emitido_em));
  doc.setModificationDate(new Date(c.emitido_em));

  const simboloPagina = await prepararSimbolo(doc);
  await frente(doc, fontes, simboloPagina, c, urlValidacao, recursos.logoEvolucao, carregar);
  verso(doc, fontes, simboloPagina, c);

  return doc.save();
}

/**
 * Dados que a página "Seu certificado" entrega ao navegador (bloco JSON) para
 * ele gerar o PDF. As imagens vão junto, em base64, só para quem informou o
 * CPF certo: assinaturas não têm rota pública.
 */
export type DadosCertificadoNavegador = {
  certificado: Certificado;
  urlValidacao: string;
  nomeArquivo: string;
  imagens: Record<string, { tipo: string; base64: string }>;
};
