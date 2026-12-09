import type { CertificadoDisponivel } from "../../db/certificados";
import { periodoPorMes } from "../../lib/extenso";
import { LayoutSite } from "./LayoutSite";

type Props = {
  cpf: string;
  certificados: CertificadoDisponivel[];
  erro?: string;
};

/**
 * Resultado da busca de certificados por CPF (rota POST /certificados).
 * O CPF vem no corpo do formulário e é repetido só nos formulários de
 * download desta página (nunca na URL).
 */
export function PaginaCertificados({ cpf, certificados, erro }: Props) {
  return (
    <LayoutSite titulo="Meus certificados" semIndexacao scripts={["/js/mascaras.js"]}>
      <section class="ct pagina-simples">
        <div class="cartao-mensagem">
          <h1>Meus certificados</h1>

          {erro && (
            <p class="alerta alerta-erro" role="alert">
              {erro}
            </p>
          )}

          {!erro && certificados.length === 0 && (
            <p class="alerta" role="status">
              Não há certificado disponível para este CPF. Os certificados aparecem aqui depois que a Evolução
              registra a conclusão do curso e libera os downloads. Se você concluiu um curso e acredita que é um erro,
              entre em contato.
            </p>
          )}

          {certificados.length > 0 && (
            <>
              <p class="texto-apoio" role="status">
                {certificados.length === 1
                  ? "Encontramos 1 certificado disponível."
                  : `Encontramos ${certificados.length} certificados disponíveis.`}
              </p>
              <ul class="lista-certificados">
                {certificados.map((c) => {
                  const periodo = periodoPorMes(c.data_inicio_curso, c.data_fim_curso);
                  return (
                    <li>
                      <div>
                        <h2>{c.titulo}</h2>
                        <p>
                          {c.municipio_uf ? `${c.municipio}-${c.municipio_uf}` : c.municipio} · {c.carga_horaria} horas
                          {periodo && ` · ${periodo}`}
                        </p>
                      </div>
                      <form method="post" action={`/curso/${c.slug}/certificado`}>
                        <input type="hidden" name="cpf" value={cpf} />
                        <button type="submit" class="btn btn-destaque">
                          {c.questionario_pendente ? "Responder avaliação e baixar" : "Baixar PDF"}
                        </button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          <form method="post" action="/certificados" class="form-linha">
            <div class="campo-site">
              <label for="cpf-busca">{certificados.length ? "Buscar com outro CPF" : "CPF"}</label>
              <input
                id="cpf-busca"
                name="cpf"
                class="campo-texto campo-escuro"
                inputmode="numeric"
                autocomplete="off"
                maxlength={14}
                placeholder="000.000.000-00"
                data-mascara="cpf"
                value={erro ? cpf : ""}
                aria-invalid={erro ? "true" : undefined}
                autofocus={erro ? true : undefined}
                required
              />
            </div>
            <button type="submit" class="btn btn-contorno">
              Buscar
            </button>
          </form>
        </div>
      </section>
    </LayoutSite>
  );
}
