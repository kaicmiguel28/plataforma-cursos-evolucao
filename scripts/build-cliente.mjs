// Empacota o gerador de certificado para o navegador:
// src/cliente/certificado.ts → public/js/certificado.js (arquivo gerado, fora do git).
// Roda sozinho antes do `wrangler dev` e do deploy (campo "build" do wrangler.jsonc).
import { build } from "esbuild";

const resultado = await build({
  entryPoints: ["src/cliente/certificado.ts"],
  outfile: "public/js/certificado.js",
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  legalComments: "none",
  metafile: true,
  logLevel: "warning",
});

const bytes = Object.values(resultado.metafile.outputs)[0].bytes;
console.log(`public/js/certificado.js: ${(bytes / 1024).toFixed(0)} KB`);
