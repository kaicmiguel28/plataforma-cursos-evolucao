import { PDFDocument } from "pdf-lib";

/**
 * Arquivos de imagem (logo da prefeitura, assinatura do secretário, capa).
 *
 * Por que no D1 (tabela `arquivos`) e não no R2:
 * - o R2 exige um meio de pagamento cadastrado na conta do cliente, mesmo no
 *   plano gratuito; o D1 já está em uso;
 * - um único backup (`wrangler d1 export` / Time Travel) cobre os dados e as
 *   imagens que os certificados emitidos usam;
 * - o volume é pequeno (dezenas de imagens de até 1 MB; limite do D1 é 2 MB
 *   por linha).
 * Para migrar para o R2 no futuro, só este módulo muda.
 *
 * Só PNG e JPEG, até 1 MB, com o tipo verificado pelos primeiros bytes (nunca
 * pela extensão). SVG é recusado: pode conter script.
 */

export const TAMANHO_MAXIMO = 1024 * 1024;

export type TipoImagem = "image/png" | "image/jpeg";

const EXTENSAO: Record<TipoImagem, string> = { "image/png": "png", "image/jpeg": "jpg" };

/** Tipo real do arquivo pelos "magic bytes", ou null. */
export function detectarTipo(bytes: Uint8Array): TipoImagem | null {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (bytes.length >= 8 && png.every((b, i) => bytes[i] === b)) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export type ImagemValida = { chave: string; tipo: TipoImagem; bytes: Uint8Array };

export type ResultadoImagem = { ok: true; imagem: ImagemValida } | { ok: false; erro: string };

/** Valida o arquivo enviado e calcula a chave. Não grava nada. */
export async function validarImagem(arquivo: File): Promise<ResultadoImagem> {
  if (arquivo.size === 0) return { ok: false, erro: "O arquivo está vazio." };
  if (arquivo.size > TAMANHO_MAXIMO) return { ok: false, erro: "O arquivo passa de 1 MB. Reduza a imagem e envie de novo." };

  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = detectarTipo(bytes);
  if (!tipo) return { ok: false, erro: "Envie uma imagem PNG ou JPEG (SVG e outros formatos não são aceitos)." };

  // Garante já no envio que o gerador de PDF consegue usar a imagem.
  try {
    const doc = await PDFDocument.create();
    if (tipo === "image/png") await doc.embedPng(bytes);
    else await doc.embedJpg(bytes);
  } catch {
    return { ok: false, erro: "Não foi possível ler a imagem. Exporte de novo como PNG ou JPEG e envie outra vez." };
  }

  return { ok: true, imagem: { chave: `${await sha256Hex(bytes)}.${EXTENSAO[tipo]}`, tipo, bytes } };
}

/** Grava a imagem (se já existir com a mesma chave, não faz nada). */
export async function salvarImagem(db: D1Database, imagem: ImagemValida, agora: string): Promise<string> {
  await db
    .prepare(
      `INSERT INTO arquivos (chave, tipo, tamanho, dados, criado_em) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (chave) DO NOTHING`,
    )
    .bind(imagem.chave, imagem.tipo, imagem.bytes.length, imagem.bytes, agora)
    .run();
  return imagem.chave;
}

export type ArquivoGuardado = { chave: string; tipo: TipoImagem; dados: Uint8Array };

export async function buscarArquivo(db: D1Database, chave: string): Promise<ArquivoGuardado | null> {
  const r = await db
    .prepare("SELECT chave, tipo, dados FROM arquivos WHERE chave = ?")
    .bind(chave)
    .first<{ chave: string; tipo: TipoImagem; dados: ArrayBuffer | number[] }>();
  if (!r) return null;
  const dados = r.dados instanceof ArrayBuffer ? new Uint8Array(r.dados) : Uint8Array.from(r.dados);
  return { chave: r.chave, tipo: r.tipo, dados };
}

/** Formato aceito na URL: <64 hex>.png|jpg */
export const RE_CHAVE = /^[0-9a-f]{64}\.(png|jpg)$/;
