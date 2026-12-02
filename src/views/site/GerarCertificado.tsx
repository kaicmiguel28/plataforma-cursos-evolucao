import type { DadosCertificadoNavegador } from "../../lib/certificado-pdf";
import { jsonSeguroParaHtml } from "../../lib/json-html";
import { LayoutSite } from "./LayoutSite";

type Props = {
  dados: DadosCertificadoNavegador;
  cursoSlug: string;
  cursoTitulo: string;
};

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
