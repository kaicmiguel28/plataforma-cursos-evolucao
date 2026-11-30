import { formatarCodigo } from "../lib/codigo";
import { mascararCpf } from "../lib/cpf";
import { formatarData, formatarDataHora } from "../lib/datas";
import type { Certificado } from "../tipos";
import { Layout } from "./Layout";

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
    <Layout titulo="Validar certificado" semIndexacao>
      <h1>Validar certificado</h1>

      {certificado && (
        <section class="cartao validacao-ok" role="status">
          <p class="selo-validacao">✔ Certificado autêntico</p>
          <dl class="ficha">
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
        </section>
      )}

      {erro && (
        <p class="alerta alerta-erro" role="alert">
          {erro}
        </p>
      )}

      <form method="get" action="/validar" class="cartao formulario-inline">
        <div class="campo">
          <label for="codigo">{certificado ? "Validar outro código" : "Código de validação"}</label>
          <input
            id="codigo"
            name="codigo"
            value={certificado ? "" : (digitado ?? "")}
            placeholder="XXXX-XXXX-XXXX"
            autocomplete="off"
            autocapitalize="characters"
            maxlength={20}
            required
          />
          <small class="dica">O código está no rodapé do certificado.</small>
        </div>
        <button type="submit" class="botao">
          Validar
        </button>
      </form>
    </Layout>
  );
}
