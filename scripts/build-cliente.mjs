// Empacota os geradores de PDF que rodam no navegador (arquivos gerados, fora do git):
//   src/cliente/certificado.ts → public/js/certificado.js (certificado do cursista)
//   src/cliente/relacao.ts     → public/js/relacao.js     (relação oficial, no painel)
// Roda sozinho antes do `wrangler dev` e do deploy (campo "build" do wrangler.jsonc).
import { build } from "esbuild";

const resultado = await build({
  entryPoints: ["src/cliente/certificado.ts", "src/cliente/relacao.ts"],
  outdir: "public/js",
  bundle: true,
  minify: true,
  format: "iife",
  platform: "browser",
  target: ["es2020"],
  legalComments: "none",
  metafile: true,
  logLevel: "warning",
});

for (const [arquivo, { bytes }] of Object.entries(resultado.metafile.outputs)) {
  console.log(`${arquivo}: ${(bytes / 1024).toFixed(0)} KB`);
}
