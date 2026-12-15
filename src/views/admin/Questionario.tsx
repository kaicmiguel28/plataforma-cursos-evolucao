import type { CursoComTotal } from "../../db/cursos";
import type { ResultadoImportacao } from "../../db/inscricoes";
import type { LinhaRecusada } from "../../lib/importacao";
import { LIMITE_LINHAS_IMPORTACAO } from "../../lib/importacao";
import type { Questionario, ResumoPergunta } from "../../questionarios";
import { Layout } from "../Layout";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Voltar({ curso }: { curso: CursoComTotal }) {
  return (
    <a href={`/admin/cursos/${curso.id}/inscritos`} class="voltar">
      <span aria-hidden="true">←</span> {curso.titulo}
    </a>
  );
}

type PropsImportar = {
  curso: CursoComTotal;
  texto?: string;
  marcarAptos?: boolean;
  corrigirMaiusculas?: boolean;
  resultado?: ResultadoImportacao & { recusadas: LinhaRecusada[]; ignoradas: number };
  erro?: string;
};

/**
 * Importação de cursistas por lista colada (curso já realizado, só nome e
 * CPF). Depois de importar, a caixa volta só com as linhas recusadas, para
 * corrigir e enviar de novo.
 */
export function PaginaImportar({
  curso,
  texto = "",
  marcarAptos = false,
  corrigirMaiusculas = true,
  resultado,
  erro,
}: PropsImportar) {
  return (
    <Layout titulo={`Importar cursistas — ${curso.titulo}`} secao="cursos">
      <Voltar curso={curso} />
      <h1>Importar cursistas</h1>
      <p class="dica">
        Para cursos já realizados: cole a lista de <strong>todos os inscritos</strong> enviada pelo cliente, com as colunas <strong>nome</strong> e{" "}
        <strong>CPF</strong> copiadas da planilha (uma pessoa por linha; pode vir com outras colunas). Linhas sem CPF,
        como cabeçalhos, são ignoradas. Quem já está no curso não é alterado. Depois, marque quem está apto ao certificado na lista de inscritos do curso.
      </p>

      {erro && (
        <p class="alerta alerta-erro" role="alert">
          {erro}
        </p>
      )}

      {resultado && (
        <div class={resultado.recusadas.length ? "alerta" : "alerta alerta-ok"} role="status" id="resultado-importacao">
          <p>
            <strong>{plural(resultado.novos, "cursista importado", "cursistas importados")}</strong>
            {resultado.jaInscritos > 0 && ` · ${plural(resultado.jaInscritos, "já estava", "já estavam")} no curso`}
            {marcarAptos && ` · ${plural(resultado.aptosMarcados, "marcado", "marcados")} como apto agora`}
            {resultado.ignoradas > 0 && ` · ${plural(resultado.ignoradas, "linha sem CPF ignorada", "linhas sem CPF ignoradas")}`}.
          </p>
          {resultado.recusadas.length > 0 && (
            <>
              <p>
                <strong>{plural(resultado.recusadas.length, "linha recusada", "linhas recusadas")}</strong> (ficaram na
                caixa abaixo para corrigir):
              </p>
              <ul>
                {resultado.recusadas.map((r) => (
                  <li>
                    Linha {r.linha}: {r.motivo} <code>{r.texto}</code>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p>
            <a href={`/admin/cursos/${curso.id}/inscritos#inscritos`}>Ver inscritos do curso</a>
          </p>
        </div>
      )}

      <form method="post" action={`/admin/cursos/${curso.id}/importar`} class="cartao formulario">
        <div class="campo">
          <label for="lista">Lista (nome e CPF)</label>
          <textarea id="lista" name="lista" rows={14} required aria-describedby="lista-dica">
            {texto}
          </textarea>
          <small class="dica" id="lista-dica">
            Exemplo: <code>MARIA DA SILVA	123.456.789-09</code>. Até {LIMITE_LINHAS_IMPORTACAO} linhas por envio.
          </small>
        </div>
        <label class="campo-check">
          <input type="checkbox" name="corrigir_maiusculas" value="sim" checked={corrigirMaiusculas} />
          <span>
            Corrigir maiúsculas dos nomes (“JOANA DA SILVA” vira “Joana da Silva”), como sairá no certificado.
          </span>
        </label>
        <label class="campo-check">
          <input type="checkbox" name="marcar_aptos" value="sim" checked={marcarAptos} />
          <span>Marcar todos da lista como aptos ao certificado (só se a lista tiver apenas aprovados).</span>
        </label>
        <p>
          <button type="submit" class="botao">
            Importar
          </button>
        </p>
      </form>
    </Layout>
  );
}

type PropsRespostas = {
  curso: CursoComTotal;
  questionario: Questionario;
  total: number;
  aptos: number;
  perguntas: ResumoPergunta[];
};

/** Resultado consolidado do questionário (sem identificar quem respondeu). */
export function PaginaRespostas({ curso, questionario, total, aptos, perguntas }: PropsRespostas) {
  return (
    <Layout titulo={`Questionário — ${curso.titulo}`} secao="cursos">
      <Voltar curso={curso} />
      <div class="cabecalho-acoes">
        <div>
          <h1>{questionario.titulo}</h1>
          <p class="dica">
            {plural(total, "resposta", "respostas")} de {plural(aptos, "apto", "aptos")}. As respostas não identificam
            o cursista.
          </p>
        </div>
        {total > 0 && (
          <div class="acoes">
            <a href={`/admin/cursos/${curso.id}/questionario/csv`} class="botao botao-secundario">
              Baixar respostas (CSV)
            </a>
          </div>
        )}
      </div>

      {perguntas.map((p, i) => (
        <section class="cartao resumo-pergunta">
          <h2>
            {i + 1}. {p.pergunta.titulo}
          </h2>
          <p class="dica">{p.pergunta.enunciado}</p>
          <table class="tabela">
            <thead>
              <tr>
                <th>Opção</th>
                <th class="numero">Respostas</th>
                <th class="numero">%</th>
                <th aria-hidden="true"></th>
              </tr>
            </thead>
            <tbody>
              {p.opcoes.map((o) => (
                <tr>
                  <td>{o.opcao.texto}</td>
                  <td class="numero">{o.total}</td>
                  <td class="numero">{o.percentual.toLocaleString("pt-BR")}%</td>
                  <td class="barra-celula" aria-hidden="true">
                    <progress max={100} value={o.percentual}></progress>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </Layout>
  );
}
