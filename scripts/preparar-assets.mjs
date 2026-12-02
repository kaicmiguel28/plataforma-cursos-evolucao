// Prepara arquivos estáticos do site público (rodar após trocar fontes ou fotos):
//   npm run assets
//
// 1. Copia as fontes Sora e Atkinson Hyperlegible (woff2, subsets latin e
//    latin-ext) dos pacotes @fontsource para public/fonts/, com as licenças.
// 2. Gera versões das fotos de public/img/fotos/*.jpg em 800 e 1600 px de
//    largura, em WebP e JPEG (ex.: professora-800.webp), para srcset.
//
// Os arquivos gerados são versionados: o site não depende do npm em produção.
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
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

// 3. Logo da Evolução em tamanho de cabeçalho/rodapé (a original tem ~280 KB).
await sharp("public/img/marca/logo-evolucao.png")
  .resize({ height: 160, withoutEnlargement: true })
  .png({ compressionLevel: 9, palette: true })
  .toFile("public/img/marca/logo-evolucao-160.png");
console.log("Logo reduzida: public/img/marca/logo-evolucao-160.png");

// 4. Logo da Evolução para o certificado em PDF (embutida no Worker).
await sharp("public/img/marca/logo-evolucao.png")
  .resize({ height: 260, withoutEnlargement: true })
  .png({ compressionLevel: 9, palette: true })
  .toFile("src/assets/logo-evolucao-certificado.png");
console.log("Logo do certificado: src/assets/logo-evolucao-certificado.png");
