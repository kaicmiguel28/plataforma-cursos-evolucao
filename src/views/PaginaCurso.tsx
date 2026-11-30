import type { CursoComTotal } from "../db/cursos";
import { formatarData, formatarDataHora } from "../lib/datas";
import type { CampoInscricao, Erros } from "../lib/validacao";
import type { EstadoInscricoes } from "../tipos";
import { FormInscricao } from "./FormInscricao";
import { Layout, Paragrafos } from "./Layout";

type Props = {
  curso: CursoComTotal;
  estado: EstadoInscricoes;
  valores?: Record<string, string>;
  erros?: Erros<CampoInscricao>;
  /** Mensagem geral acima do formulário (ex.: CPF já inscrito). */
  aviso?: string;
};

function periodoCurso(curso: CursoComTotal): string | null {
  const { data_inicio_curso: ini, data_fim_curso: fim } = curso;
  if (ini && fim) return ini === fim ? formatarData(ini) : `${formatarData(ini)} a ${formatarData(fim)}`;
  if (ini) return `A partir de ${formatarData(ini)}`;
  return null;
}

export function PaginaCurso({ curso, estado, valores, erros, aviso }: Props) {
  const periodo = periodoCurso(curso);
  const itens = curso.programacao.split("\n").filter(Boolean);
  const vagasRestantes = curso.vagas !== null ? Math.max(curso.vagas - curso.total_inscritos, 0) : null;

  return (
    <Layout
      titulo={curso.titulo}
      descricao={curso.descricao.split("\n")[0]}
      scripts={estado === "abertas" ? ["/js/mascaras.js"] : undefined}
    >
      <article class="curso">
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

        {curso.descricao && (
          <section>
            <h2>Sobre o curso</h2>
            <Paragrafos texto={curso.descricao} />
          </section>
        )}

        {itens.length > 0 && (
          <section>
            <h2>Programação</h2>
            <ul class="programacao">
              {itens.map((item) => (
                <li>{item}</li>
              ))}
            </ul>
          </section>
        )}

        <section id="inscricao">
          <h2>Inscrição</h2>
          {estado === "abertas" && (
            // "#inscricao" faz a resposta (com erros) abrir já rolada até o formulário.
            <FormInscricao acao={`/curso/${curso.slug}/inscricao#inscricao`} valores={valores} erros={erros} aviso={aviso} />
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
