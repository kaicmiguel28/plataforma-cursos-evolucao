import { formatarCodigo } from "../lib/codigo";
import { mascararCpf } from "../lib/cpf";
import { formatarData, formatarDataHora } from "../lib/datas";
import type { Certificado } from "../tipos";
import { LayoutSite } from "./site/LayoutSite";

type Props = {
  /** O que a pessoa digitou (para repreencher o campo). */
  digitado?: string;
  certificado?: Certificado;
  erro?: string;
};

function periodo(c: Certificado): string | null {
  const { data_inicio_curso: ini, data_fim_curso: fim } = c;
  if (ini && fim) return ini === fim ? formatarData(ini) : `${formatarData(ini)} a ${formatarData(fim)}`;
  if (ini) return `A partir de ${formatarData(ini)}`;
  return null;
}

export function PaginaValidar({ digitado, certificado, erro }: Props) {
  const p = certificado && periodo(certificado);
  return (
    <LayoutSite titulo="Validar certificado" semIndexacao>
      <section class="ct pagina-simples">
        <div class="cartao-mensagem">
          <h1>Validar certificado</h1>

          {certificado && (
            <div class="cartao-mensagem sucesso" role="status">
              <span class="selo-autentico">✔ Certificado autêntico</span>
              <dl class="ficha-site">
                <div>
                  <dt>Nome</dt>
                  <dd>{certificado.nome}</dd>
                </div>
                <div>
                  <dt>CPF</dt>
                  <dd>{mascararCpf(certificado.cpf)}</dd>
                </div>
                <div>
                  <dt>Curso</dt>
                  <dd>{certificado.curso_titulo}</dd>
                </div>
                <div>
                  <dt>Carga horária</dt>
                  <dd>{certificado.carga_horaria} horas</dd>
                </div>
                <div>
                  <dt>Município</dt>
                  <dd>{certificado.municipio}</dd>
                </div>
                {p && (
                  <div>
                    <dt>Período</dt>
                    <dd>{p}</dd>
                  </div>
                )}
                <div>
                  <dt>Código</dt>
                  <dd>{formatarCodigo(certificado.codigo_validacao)}</dd>
                </div>
                <div>
                  <dt>Emitido em</dt>
                  <dd>{formatarDataHora(certificado.emitido_em)}</dd>
                </div>
              </dl>
            </div>
          )}

          {erro && (
            <p class="alerta alerta-erro" role="alert">
              {erro}
            </p>
          )}

          <form method="get" action="/validar" class="form-linha">
            <div class="campo-site">
              <label for="codigo">{certificado ? "Validar outro código" : "Código de validação"}</label>
              <input
                id="codigo"
                name="codigo"
                class="campo-texto campo-escuro"
                value={certificado ? "" : (digitado ?? "")}
                placeholder="XXXX-XXXX-XXXX"
                autocomplete="off"
                autocapitalize="characters"
                maxlength={20}
                aria-describedby="codigo-dica"
                required
              />
              <small class="dica" id="codigo-dica">
                O código está no rodapé do certificado, ao lado do QR code.
              </small>
            </div>
            <button type="submit" class="btn btn-destaque">
              Validar
            </button>
          </form>
        </div>
      </section>
    </LayoutSite>
  );
}
