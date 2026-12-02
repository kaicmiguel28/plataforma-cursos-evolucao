import { urlCapa, type CursoPublico } from "../db/cursos";
import { formatarData, formatarDataHora } from "../lib/datas";
import type { CampoInscricao, Erros } from "../lib/validacao";
import type { EstadoInscricoes } from "../tipos";
import { FormInscricao } from "./FormInscricao";
import { Layout, Paragrafos } from "./Layout";

type Props = {
  curso: CursoPublico;
  estado: EstadoInscricoes;
  valores?: Record<string, string>;
  erros?: Erros<CampoInscricao>;
  /** Mensagem geral acima do formulário (ex.: CPF já inscrito). */
  aviso?: string;
  /** Formulário de certificado: CPF digitado e erro, se houver. */
  certificado?: { cpf: string; erro: string };
};

function SecaoCertificado({ curso, estado }: { curso: CursoPublico; estado?: Props["certificado"] }) {
  return (
    <section id="certificado" class="cartao destaque">
      <h2>Certificado</h2>
      <p>Os certificados deste curso estão disponíveis. Informe seu CPF para baixar o seu.</p>
      <form method="post" action={`/curso/${curso.slug}/certificado`} class="formulario-inline" novalidate>
        {estado?.erro && (
          <p class="alerta alerta-erro" role="alert" id="certificado-erro">
            {estado.erro}
          </p>
        )}
        <div class={estado?.erro ? "campo com-erro" : "campo"}>
          <label for="cpf-certificado">CPF</label>
          <input
            id="cpf-certificado"
            name="cpf"
            inputmode="numeric"
            autocomplete="off"
            maxlength={14}
            placeholder="000.000.000-00"
            data-mascara="cpf"
            value={estado?.cpf ?? ""}
            aria-invalid={estado?.erro ? "true" : undefined}
            aria-describedby={estado?.erro ? "certificado-erro" : undefined}
            autofocus={estado?.erro ? true : undefined}
            required
          />
        </div>
        <button type="submit" class="botao">
          Baixar certificado (PDF)
        </button>
      </form>
    </section>
  );
}

function periodoCurso(curso: CursoPublico): string | null {
  const { data_inicio_curso: ini, data_fim_curso: fim } = curso;
  if (ini && fim) return ini === fim ? formatarData(ini) : `${formatarData(ini)} a ${formatarData(fim)}`;
  if (ini) return `A partir de ${formatarData(ini)}`;
  return null;
}

export function PaginaCurso({ curso, estado, valores, erros, aviso, certificado }: Props) {
  const certificadosLiberados = curso.certificados_liberados_em !== null;
  const periodo = periodoCurso(curso);
  const vagasRestantes = curso.vagas !== null ? Math.max(curso.vagas - curso.total_inscritos, 0) : null;

  return (
    <Layout
      titulo={curso.titulo}
      descricao={curso.descricao.split("\n")[0]}
      scripts={estado === "abertas" || certificadosLiberados ? ["/js/mascaras.js"] : undefined}
    >
      <article class="curso">
        <img src={urlCapa(curso)} alt="" class="capa-curso" />
        <h1>{curso.titulo}</h1>

        <dl class="ficha">
          <div>
            <dt>Município</dt>
            <dd>{curso.municipio}</dd>
          </div>
          <div>
            <dt>Carga horária</dt>
            <dd>{curso.carga_horaria} horas</dd>
          </div>
          {periodo && (
            <div>
              <dt>Período do curso</dt>
              <dd>{periodo}</dd>
            </div>
          )}
          <div>
            <dt>Inscrições</dt>
            <dd>
              {formatarDataHora(curso.inicio_inscricoes)} até {formatarDataHora(curso.fim_inscricoes)}
            </dd>
          </div>
          {vagasRestantes !== null && estado === "abertas" && (
            <div>
              <dt>Vagas</dt>
              <dd>
                {vagasRestantes} {vagasRestantes === 1 ? "vaga restante" : "vagas restantes"}
              </dd>
            </div>
          )}
        </dl>

        {estado === "abertas" && (
          <p>
            <a href="#inscricao" class="botao">
              Fazer inscrição
            </a>
          </p>
        )}

        {certificadosLiberados ? (
          <SecaoCertificado curso={curso} estado={certificado} />
        ) : (
          certificado?.erro && (
            <section id="certificado">
              <p class="alerta" role="alert" tabindex={-1} autofocus>
                {certificado.erro}
              </p>
            </section>
          )
        )}

        {curso.descricao && (
          <section>
            <h2>Sobre o curso</h2>
            <Paragrafos texto={curso.descricao} />
          </section>
        )}

        {curso.modulos.length > 0 && (
          <section>
            <h2>Conteúdo programático</h2>
            <ol class="modulos-publico">
              {curso.modulos.map((m) => (
                <li>
                  {m.tema}
                  {m.carga_horaria !== null && (
                    <span class="horas">
                      {" "}
                      — {m.carga_horaria} {m.carga_horaria === 1 ? "hora" : "horas"}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        <section id="inscricao">
          <h2>Inscrição</h2>
          {estado === "abertas" && (
            // Sem "#âncora" na ação: o navegador ignora autofocus quando a URL
            // aponta para um elemento. O autofocus no 1º erro já rola até ele.
            <FormInscricao acao={`/curso/${curso.slug}/inscricao`} valores={valores} erros={erros} aviso={aviso} />
          )}
          {estado === "em_breve" && (
            <p class="alerta">
              As inscrições abrem em <strong>{formatarDataHora(curso.inicio_inscricoes)}</strong>.
            </p>
          )}
          {estado === "encerradas" && (
            <p class="alerta">
              As inscrições foram encerradas em {formatarDataHora(curso.fim_inscricoes)}.
            </p>
          )}
          {estado === "esgotadas" && <p class="alerta">As vagas deste curso estão esgotadas.</p>}
        </section>
      </article>
    </Layout>
  );
}
