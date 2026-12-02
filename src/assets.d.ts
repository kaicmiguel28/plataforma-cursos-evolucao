// Arquivos binários importados pelo Worker (regra "Data" no wrangler.jsonc).
declare module "*.ttf" {
  const dados: ArrayBuffer;
  export default dados;
}
declare module "*.png" {
  const dados: ArrayBuffer;
  export default dados;
}
