/**
 * Roda no NAVEGADOR (página "Seu certificado"): lê os dados do bloco JSON,
 * baixa fontes e logo de /certificado/ e gera o PDF com o mesmo código dos
 * testes (src/lib/certificado-pdf.ts). Empacotado por scripts/build-cliente.mjs
 * em public/js/certificado.js.
 */
import {
  gerarCertificadoPdf,
  URLS_RECURSOS,
  type DadosCertificadoNavegador,
  type RecursosCertificado,
} from "../lib/certificado-pdf";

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

async function iniciar() {
  const bloco = document.getElementById("dados-certificado");
  const estado = document.getElementById("estado-certificado");
  const botao = document.getElementById("baixar-certificado") as HTMLAnchorElement | null;
  const erro = document.getElementById("erro-certificado");
  if (!bloco || !estado || !botao || !erro) return;

  const dados = JSON.parse(bloco.textContent ?? "{}") as DadosCertificadoNavegador;
  try {
    const recursos = await baixarRecursos();
    const pdf = await gerarCertificadoPdf(dados.certificado, dados.urlValidacao, recursos, async (chave) => {
      const img = dados.imagens[chave];
      return img ? { tipo: img.tipo, dados: base64ParaBytes(img.base64) } : null;
    });
    const url = URL.createObjectURL(new Blob([pdf as Uint8Array<ArrayBuffer>], { type: "application/pdf" }));
    botao.href = url;
    botao.download = dados.nomeArquivo;
    botao.hidden = false;
    estado.textContent = "Certificado pronto. O download deve começar sozinho; se não começar, use o botão abaixo.";
    botao.click();
  } catch (e) {
    console.error(e);
    estado.hidden = true;
    erro.hidden = false;
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
else void iniciar();
