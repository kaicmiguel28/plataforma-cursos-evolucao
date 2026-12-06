// Prepara arquivos estáticos do site público (rodar após trocar fontes ou fotos):
//   npm run assets
//
// 1. Copia as fontes Sora e Atkinson Hyperlegible (woff2, subsets latin e
//    latin-ext) dos pacotes @fontsource para public/fonts/, com as licenças.
// 2. Gera versões das fotos de public/img/fotos/*.jpg em 800 e 1600 px de
//    largura, em WebP e JPEG (ex.: professora-800.webp), para srcset.
//
// Os arquivos gerados são versionados: o site não depende do npm em produção.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const FONTES = {
  sora: { pacote: "@fontsource/sora", pesos: [700, 800] },
  "atkinson-hyperlegible": { pacote: "@fontsource/atkinson-hyperlegible", pesos: [400, 700] },
};

mkdirSync("public/fonts", { recursive: true });
for (const [nome, { pacote, pesos }] of Object.entries(FONTES)) {
  const origem = join("node_modules", pacote, "files");
  for (const peso of pesos) {
    for (const subset of ["latin", "latin-ext"]) {
      const arquivo = `${nome}-${subset}-${peso}-normal.woff2`;
      copyFileSync(join(origem, arquivo), join("public/fonts", arquivo));
    }
  }
  copyFileSync(join("node_modules", pacote, "LICENSE"), join("public/fonts", `LICENSE-${nome}.txt`));
}
console.log("Fontes copiadas para public/fonts/");

const PASTA_FOTOS = "public/img/fotos";
const originais = readdirSync(PASTA_FOTOS).filter((f) => /^[a-z]+\.jpg$/.test(f));
for (const arquivo of originais) {
  const base = arquivo.replace(/\.jpg$/, "");
  for (const largura of [800, 1600]) {
    const img = sharp(join(PASTA_FOTOS, arquivo)).rotate().resize({ width: largura, withoutEnlargement: true });
    await img.clone().webp({ quality: 72 }).toFile(join(PASTA_FOTOS, `${base}-${largura}.webp`));
    await img.clone().jpeg({ quality: 78, mozjpeg: true }).toFile(join(PASTA_FOTOS, `${base}-${largura}.jpg`));
  }
}
console.log(`Fotos geradas: ${originais.join(", ")}`);

// Logos de origem (convertidas do vetor docs/marca/logo-evolucao-vetorial.pdf):
//   public/img/marca/logo-evolucao.png           sem a frase, para tamanhos pequenos
//   public/img/marca/logo-evolucao-completa.png  com "Estratégia e Inovação"
//
// 3. Logo da Evolução em tamanho de cabeçalho/rodapé (sem a frase: ilegível tão pequena).
await sharp("public/img/marca/logo-evolucao.png")
  .resize({ height: 160, withoutEnlargement: true })
  .png({ compressionLevel: 9, palette: true })
  .toFile("public/img/marca/logo-evolucao-160.png");
console.log("Logo reduzida: public/img/marca/logo-evolucao-160.png");

// 4. Logo da Evolução para o certificado em PDF (completa; baixada pelo navegador, que gera o PDF).
await sharp("public/img/marca/logo-evolucao-completa.png")
  .resize({ height: 300, withoutEnlargement: true })
  .png({ compressionLevel: 9, palette: true })
  .toFile("public/certificado/logo-evolucao.png");
console.log("Logo do certificado: public/certificado/logo-evolucao.png");

// 5. Ícone do site (aba do navegador e tela inicial do celular), a partir do
//    símbolo vetorizado da logo (src/lib/simbolo-evolucao.ts).
const fonteSimbolo = readFileSync("src/lib/simbolo-evolucao.ts", "utf8");
const partes = [...fonteSimbolo.matchAll(/cor: "(#[0-9A-Fa-f]{6})", d: "([^"]+)"/g)].map(([, cor, d]) => ({ cor, d }));
if (partes.length === 0) throw new Error("Não encontrei os caminhos do símbolo em simbolo-evolucao.ts");
const caminhos = partes.map((p) => `<path fill="${p.cor}" d="${p.d}"/>`).join("");
writeFileSync(
  "public/favicon.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-50 -50 100 100">${caminhos}</svg>\n`,
);
const iconeFundoBranco = Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -60 120 120"><rect x="-60" y="-60" width="120" height="120" fill="#FFFFFF"/>${caminhos}</svg>`,
);
await sharp(iconeFundoBranco).resize(180, 180).png({ compressionLevel: 9 }).toFile("public/apple-touch-icon.png");
await sharp(iconeFundoBranco).resize(48, 48).png({ compressionLevel: 9 }).toFile("public/favicon-48.png");
console.log("Ícones: public/favicon.svg, public/favicon-48.png, public/apple-touch-icon.png");

// 6. Imagem padrão de compartilhamento (prévia do link no WhatsApp etc.):
//    foto da home escurecida + cartão branco com a logo. 1200 × 630.
const logoCartao = await sharp("public/img/marca/logo-evolucao-completa.png").resize({ height: 240 }).png().toBuffer();
const { width: logoL } = await sharp(logoCartao).metadata();
const cartaoL = logoL + 120;
await sharp("public/img/fotos/professora.jpg")
  .resize(1200, 630, { fit: "cover" })
  .composite([
    {
      input: Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#07192A" fill-opacity="0.72"/><rect x="${(1200 - cartaoL) / 2}" y="165" width="${cartaoL}" height="300" rx="36" fill="#FFFFFF"/></svg>`,
      ),
    },
    { input: logoCartao, top: 195, left: Math.round((1200 - logoL) / 2) },
  ])
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile("public/img/compartilhar.jpg");
console.log("Imagem de compartilhamento: public/img/compartilhar.jpg");

// 7. /favicon.ico (pedido automaticamente por navegadores): ICO com o PNG de
//    48 px dentro (formato aceito desde o Windows Vista e por todos os navegadores).
const png48 = readFileSync("public/favicon-48.png");
const ico = Buffer.alloc(6 + 16);
ico.writeUInt16LE(0, 0); // reservado
ico.writeUInt16LE(1, 2); // tipo: ícone
ico.writeUInt16LE(1, 4); // 1 imagem
ico.writeUInt8(48, 6); // largura
ico.writeUInt8(48, 7); // altura
ico.writeUInt16LE(1, 10); // planos
ico.writeUInt16LE(32, 12); // bits por pixel
ico.writeUInt32LE(png48.length, 14);
ico.writeUInt32LE(22, 18); // posição dos dados
writeFileSync("public/favicon.ico", Buffer.concat([ico, png48]));
console.log("Ícone: public/favicon.ico");
