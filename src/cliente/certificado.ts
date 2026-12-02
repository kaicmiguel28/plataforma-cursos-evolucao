/**
 * Roda no NAVEGADOR (página "Seu certificado"): baixa fontes e logo de
 * /certificado/ e gera o PDF com o mesmo código dos testes
 * (src/lib/certificado-pdf.ts). Empacotado por scripts/build-cliente.mjs.
 */
import {
  gerarCertificadoPdf,
  URLS_RECURSOS,
  type DadosCertificadoNavegador,
  type RecursosCertificado,
} from "../lib/certificado-pdf";
import { gerarNoNavegador } from "./gerar-pdf";

function base64ParaBytes(base64: string): Uint8Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function baixarRecursos(): Promise<RecursosCertificado> {
  const pares = await Promise.all(
    Object.entries(URLS_RECURSOS).map(async ([nome, url]) => {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Falha ao baixar ${url}: ${r.status}`);
      return [nome, await r.arrayBuffer()] as const;
    }),
  );
  return Object.fromEntries(pares) as RecursosCertificado;
}

gerarNoNavegador<DadosCertificadoNavegador>(
  "certificado",
  async (dados) => {
    const pdf = await gerarCertificadoPdf(dados.certificado, dados.urlValidacao, await baixarRecursos(), async (chave) => {
      const img = dados.imagens[chave];
      return img ? { tipo: img.tipo, dados: base64ParaBytes(img.base64) } : null;
    });
    return { pdf, nomeArquivo: dados.nomeArquivo };
  },
  "Certificado pronto. O download deve começar sozinho; se não começar, use o botão abaixo.",
);
