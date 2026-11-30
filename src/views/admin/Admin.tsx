import { estadoInscricoes, type CursoComTotal } from "../../db/cursos";
import { formatarDataHora, utcIsoParaLocal } from "../../lib/datas";
import type { CampoCurso, Erros } from "../../lib/validacao";
import { REGRAS_CERTIFICADO, ROTULOS_REGRA } from "../../tipos";
import { Layout } from "../Layout";

const ROTULO_ESTADO = {
  abertas: "Abertas",
  em_breve: "Em breve",
  encerradas: "Encerradas",
  esgotadas: "Esgotadas",
} as const;

export function ListaCursos({ cursos, agora, aviso }: { cursos: CursoComTotal[]; agora: string; aviso?: string }) {
  return (
    <Layout titulo="Cursos" admin>
      <div class="cabecalho-acoes">
        <h1>Cursos</h1>
        <a href="/admin/cursos/novo" class="botao">
          Novo curso
        </a>
      </div>
      {aviso && (
        <p class="alerta alerta-ok" role="status">
          {aviso}
        </p>
      )}
      {cursos.length === 0 ? (
        <p>Nenhum curso cadastrado.</p>
      ) : (
        <div class="tabela-rolagem">
          <table class="tabela">
            <thead>
              <tr>
                <th>Curso</th>
                <th>Município</th>
                <th>Inscrições</th>
                <th>Situação</th>
                <th>Inscritos</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cursos.map((c) => (
                <tr>
                  <td>
                    <strong>{c.titulo}</strong>
                    <br />
                    <small>/curso/{c.slug}</small>
                  </td>
                  <td>{c.municipio}</td>
                  <td>
                    <small>
                      {formatarDataHora(c.inicio_inscricoes)}
                      <br />
                      até {formatarDataHora(c.fim_inscricoes)}
                    </small>
                  </td>
                  <td>{c.ativo ? ROTULO_ESTADO[estadoInscricoes(c, agora)] : "Inativo"}</td>
                  <td>
                    {c.total_inscritos}
                    {c.vagas !== null && ` / ${c.vagas}`}
                  </td>
                  <td class="acoes">
                    <a href={`/admin/cursos/${c.id}/inscritos`}>Inscritos</a>
                    <a href={`/admin/cursos/${c.id}/editar`}>Editar</a>
                    {c.ativo ? (
                      <a href={`/curso/${c.slug}`} target="_blank" rel="noopener">
                        Ver página
                      </a>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Layout>
  );
}

type FormCursoProps = {
  titulo: string;
  acao: string;
  valores: Record<string, string>;
  erros?: Erros<CampoCurso>;
};

/** Converte um curso do banco para os valores do formulário. */
export function valoresDoCurso(c: CursoComTotal): Record<string, string> {
  return {
    slug: c.slug,
    titulo: c.titulo,
    descricao: c.descricao,
    programacao: c.programacao,
    carga_horaria: String(c.carga_horaria),
    municipio: c.municipio,
    inicio_inscricoes: utcIsoParaLocal(c.inicio_inscricoes),
    fim_inscricoes: utcIsoParaLocal(c.fim_inscricoes),
    data_inicio_curso: c.data_inicio_curso ?? "",
    data_fim_curso: c.data_fim_curso ?? "",
    vagas: c.vagas === null ? "" : String(c.vagas),
    regra_certificado: c.regra_certificado,
    tipo_avaliacao: c.tipo_avaliacao ?? "",
    ativo: c.ativo ? "1" : "",
  };
}

export const VALORES_CURSO_NOVO: Record<string, string> = {
  regra_certificado: "todos_inscritos",
  ativo: "1",
};

export function FormCurso({ titulo, acao, valores, erros = {} }: FormCursoProps) {
  const v = (campo: string) => valores[campo] ?? "";
  const Erro = ({ campo }: { campo: CampoCurso }) =>
    erros[campo] ? <small class="erro">{erros[campo]}</small> : null;
  const cls = (campo: CampoCurso) => (erros[campo] ? "campo com-erro" : "campo");

  return (
    <Layout titulo={titulo} admin>
      <p>
        <a href="/admin">← Voltar para cursos</a>
      </p>
      <h1>{titulo}</h1>
      {Object.keys(erros).length > 0 && (
        <p class="alerta alerta-erro" role="alert">
          Corrija os campos destacados.
        </p>
      )}
      <form method="post" action={acao} class="formulario formulario-largo" novalidate>
        <fieldset>
          <legend>Apresentação</legend>
          <div class={cls("titulo")}>
            <label for="titulo">Título</label>
            <input id="titulo" name="titulo" value={v("titulo")} required maxlength={200} />
            <Erro campo="titulo" />
          </div>
          <div class={cls("slug")}>
            <label for="slug">Endereço da página</label>
            <div class="prefixo">
              <span>/curso/</span>
              <input id="slug" name="slug" value={v("slug")} required maxlength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" />
            </div>
            <small class="dica">Letras minúsculas sem acento, números e hífens.</small>
            <Erro campo="slug" />
          </div>
          <div class={cls("descricao")}>
            <label for="descricao">Descrição</label>
            <textarea id="descricao" name="descricao" rows={5}>
              {v("descricao")}
            </textarea>
            <Erro campo="descricao" />
          </div>
          <div class={cls("programacao")}>
            <label for="programacao">Programação</label>
            <textarea id="programacao" name="programacao" rows={6}>
              {v("programacao")}
            </textarea>
            <small class="dica">Um item por linha.</small>
            <Erro campo="programacao" />
          </div>
          <div class="linha">
            <div class={cls("carga_horaria")}>
              <label for="carga_horaria">Carga horária (horas)</label>
              <input id="carga_horaria" name="carga_horaria" type="number" min={1} value={v("carga_horaria")} required />
              <Erro campo="carga_horaria" />
            </div>
            <div class={cls("municipio")}>
              <label for="municipio">Município</label>
              <input id="municipio" name="municipio" value={v("municipio")} required maxlength={120} />
              <Erro campo="municipio" />
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Datas (horário de Fortaleza)</legend>
          <div class="linha">
            <div class={cls("inicio_inscricoes")}>
              <label for="inicio_inscricoes">Abertura das inscrições</label>
              <input id="inicio_inscricoes" name="inicio_inscricoes" type="datetime-local" value={v("inicio_inscricoes")} required />
              <Erro campo="inicio_inscricoes" />
            </div>
            <div class={cls("fim_inscricoes")}>
              <label for="fim_inscricoes">Encerramento das inscrições</label>
              <input id="fim_inscricoes" name="fim_inscricoes" type="datetime-local" value={v("fim_inscricoes")} required />
              <Erro campo="fim_inscricoes" />
            </div>
          </div>
          <div class="linha">
            <div class={cls("data_inicio_curso")}>
              <label for="data_inicio_curso">Início do curso (opcional)</label>
              <input id="data_inicio_curso" name="data_inicio_curso" type="date" value={v("data_inicio_curso")} />
              <Erro campo="data_inicio_curso" />
            </div>
            <div class={cls("data_fim_curso")}>
              <label for="data_fim_curso">Fim do curso (opcional)</label>
              <input id="data_fim_curso" name="data_fim_curso" type="date" value={v("data_fim_curso")} />
              <Erro campo="data_fim_curso" />
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>Regras</legend>
          <div class={cls("vagas")}>
            <label for="vagas">Limite de vagas (opcional)</label>
            <input id="vagas" name="vagas" type="number" min={1} value={v("vagas")} />
            <small class="dica">Em branco = sem limite.</small>
            <Erro campo="vagas" />
          </div>
          <div class={cls("regra_certificado")}>
            <label for="regra_certificado">Quem recebe certificado</label>
            <select id="regra_certificado" name="regra_certificado">
              {REGRAS_CERTIFICADO.map((r) => (
                <option value={r} selected={v("regra_certificado") === r}>
                  {ROTULOS_REGRA[r]}
                </option>
              ))}
            </select>
            <Erro campo="regra_certificado" />
          </div>
          <div class={cls("tipo_avaliacao")}>
            <label for="tipo_avaliacao">Avaliação</label>
            <select id="tipo_avaliacao" name="tipo_avaliacao">
              <option value="" selected={v("tipo_avaliacao") === ""}>
                Ainda não definida
              </option>
              <option value="online" selected={v("tipo_avaliacao") === "online"}>
                Online (no site)
              </option>
              <option value="papel" selected={v("tipo_avaliacao") === "papel"}>
                Em papel (notas lançadas no painel)
              </option>
            </select>
            <Erro campo="tipo_avaliacao" />
          </div>
          <div class="campo campo-check">
            <label>
              <input type="checkbox" name="ativo" value="1" checked={v("ativo") === "1"} /> Curso ativo (página
              pública visível)
            </label>
          </div>
        </fieldset>

        <button type="submit" class="botao">
          Salvar
        </button>
      </form>
    </Layout>
  );
}
