import type { DadosCertificadoNavegador } from "../../lib/certificado-pdf";
import { LayoutSite } from "./LayoutSite";

type Props = {
  dados: DadosCertificadoNavegador;
  cursoSlug: string;
  cursoTitulo: string;
};

/**
 * JSON dentro de <script type="application/json">: não executa (a CSP permite)
 * e é escapado para nenhum texto do banco fechar a tag ("</script>").
 */
export function jsonSeguroParaHtml(valor: unknown): string {
  // <, >, & e os separadores de linha U+2028/U+2029 viram escapes JSON (barra + u + 4 dígitos).
  const perigosos = new RegExp(`[<>&${String.fromCharCode(0x2028, 0x2029)}]`, "g");
  const barra = String.fromCharCode(92);
  return JSON.stringify(valor).replace(perigosos, (ch) => `${barra}u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

/**
 * "Seu certificado": o navegador gera o PDF (public/js/certificado.js) com os
 * dados abaixo e inicia o download.
 */
export function PaginaGerarCertificado({ dados, cursoSlug, cursoTitulo }: Props) {
  return (
    <LayoutSite titulo="Seu certificado" semIndexacao scripts={["/js/certificado.js"]}>
      <section class="ct pagina-simples">
        <div class="cartao-mensagem sucesso">
          <span class="selo-autentico">✔ Certificado disponível</span>
          <h1>Seu certificado</h1>
          <p class="texto-apoio">
            <strong>{cursoTitulo}</strong>
          </p>
          <p class="texto-apoio" id="estado-certificado" role="status" aria-live="polite">
            Gerando o PDF do certificado… Isso leva alguns segundos.
          </p>
          <p class="alerta alerta-erro" id="erro-certificado" role="alert" hidden>
            Não foi possível gerar o certificado neste aparelho. Recarregue a página ou tente em outro navegador.
          </p>
          <noscript>
            <p class="alerta alerta-erro">
              Para gerar o certificado, ative o JavaScript do navegador e recarregue a página.
            </p>
          </noscript>
          <div class="acoes">
            <a href="#" id="baixar-certificado" class="btn btn-destaque" hidden>
              Baixar novamente (PDF)
            </a>
            <a href={`/curso/${cursoSlug}`} class="btn btn-contorno">
              Voltar para o curso
            </a>
          </div>
        </div>
      </section>
      <script
        type="application/json"
        id="dados-certificado"
        dangerouslySetInnerHTML={{ __html: jsonSeguroParaHtml(dados) }}
      ></script>
    </LayoutSite>
  );
}
