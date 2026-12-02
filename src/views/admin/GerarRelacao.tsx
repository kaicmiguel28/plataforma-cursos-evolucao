import type { Relacao } from "../../db/relacoes";
import { formatarDataHora } from "../../lib/datas";
import type { DadosRelacaoNavegador } from "../../lib/exportar/pdf";
import { jsonSeguroParaHtml } from "../../lib/json-html";
import { Layout } from "../Layout";

/**
 * Relação oficial em PDF: o navegador gera o arquivo (public/js/relacao.js)
 * a partir do snapshot congelado abaixo e inicia o download.
 */
export function PaginaGerarRelacao({ relacao, nomeArquivo }: { relacao: Relacao; nomeArquivo: string }) {
  const dados: DadosRelacaoNavegador = { relacao, nomeArquivo };
  const curso = relacao.snapshot.curso;
  return (
    <Layout titulo={`Relação nº ${relacao.numero} em PDF`} scripts={["/js/relacao.js"]}>
      <a href={`/admin/cursos/${relacao.curso_id}/inscritos#relacoes`} class="voltar">
        <span aria-hidden="true">←</span> Inscritos
      </a>
      <h1>Relação nº {relacao.numero} em PDF</h1>
      <section class="cartao">
        <p>
          <strong>{curso.titulo}</strong> · {relacao.total_inscritos}{" "}
          {relacao.total_inscritos === 1 ? "inscrito" : "inscritos"} · gerada em {formatarDataHora(relacao.gerada_em)}
        </p>
        <p class="dica" id="estado-relacao" role="status" aria-live="polite">
          Gerando o PDF da relação…
        </p>
        <p class="alerta alerta-erro" id="erro-relacao" role="alert" hidden>
          Não foi possível gerar o PDF neste navegador. Recarregue a página ou use o XLSX/CSV.
        </p>
        <noscript>
          <p class="alerta alerta-erro">Para gerar o PDF, ative o JavaScript do navegador.</p>
        </noscript>
        <p>
          <a href="#" id="baixar-relacao" class="botao" hidden>
            Baixar novamente (PDF)
          </a>
        </p>
      </section>
      <script
        type="application/json"
        id="dados-relacao"
        dangerouslySetInnerHTML={{ __html: jsonSeguroParaHtml(dados) }}
      ></script>
    </Layout>
  );
}
