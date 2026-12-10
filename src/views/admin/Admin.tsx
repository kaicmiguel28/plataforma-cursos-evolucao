import { DIAS_GUARDA_CONTATO } from "../../config";
import type { CursoComTotal, Modulo } from "../../db/cursos";
import { utcIsoParaLocal } from "../../lib/datas";
import { LIMITE_TEXTO_CERTIFICADO, type CampoCurso, type Erros, type LinhaModulo } from "../../lib/validacao";
import { REGRA_PADRAO, ROTULOS_REGRA, type Municipio, type RegraCertificado } from "../../tipos";
import { QUESTIONARIOS } from "../../questionarios";
import { Layout } from "../Layout";

type FormCursoProps = {
  titulo: string;
  acao: string;
  valores: Record<string, string>;
  erros?: Erros<CampoCurso>;
  /** Curso antigo com regra diferente de "apto": mostra o aviso de conversão. */
  regraAntiga?: RegraCertificado;
  municipios: Municipio[];
  /** Módulos como estão no banco ou como vieram do formulário. */
  modulos: LinhaModulo[];
  /** Capa já gravada (edição). */
  capaChave?: string | null;
};

/** Converte um curso do banco para os valores do formulário. */
export function valoresDoCurso(c: CursoComTotal): Record<string, string> {
  return {
    slug: c.slug,
    titulo: c.titulo,
    descricao: c.descricao,
    carga_horaria: String(c.carga_horaria),
    municipio_id: c.municipio_id === null ? "" : String(c.municipio_id),
    inicio_inscricoes: utcIsoParaLocal(c.inicio_inscricoes),
    fim_inscricoes: utcIsoParaLocal(c.fim_inscricoes),
    data_inicio_curso: c.data_inicio_curso ?? "",
    data_fim_curso: c.data_fim_curso ?? "",
    guarda_desde: c.guarda_desde ?? "",
    vagas: c.vagas === null ? "" : String(c.vagas),
    texto_certificado: c.texto_certificado ?? "",
    questionario: c.questionario ?? "",
    ativo: c.ativo ? "1" : "",
  };
}

export function linhasDoBanco(modulos: Modulo[]): LinhaModulo[] {
  return modulos.map((m) => ({ tema: m.tema, horas: m.carga_horaria === null ? "" : String(m.carga_horaria) }));
}

export const VALORES_CURSO_NOVO: Record<string, string> = {
  ativo: "1",
};

/** Regra antiga a avisar na edição (null quando o curso já usa "apto"). */
export function regraAntigaDo(c: CursoComTotal): RegraCertificado | undefined {
  return c.regra_certificado === REGRA_PADRAO ? undefined : c.regra_certificado;
}

/** Linhas em branco extras no formulário (para quem estiver sem JavaScript). */
const LINHAS_EXTRAS = 3;

function LinhaDeModulo({ linha, comErro }: { linha: LinhaModulo; comErro: boolean }) {
  return (
    <li class={comErro ? "modulo com-erro" : "modulo"}>
      <input
        name="modulo_tema"
        value={linha.tema}
        maxlength={200}
        placeholder="Tema do módulo"
        aria-label="Tema do módulo"
        class="modulo-tema"
      />
      <input
        name="modulo_horas"
        type="number"
        min={1}
        value={linha.horas}
        placeholder="h"
        aria-label="Horas do módulo"
        class="modulo-horas"
      />
      <span class="modulo-acoes" hidden>
        <button type="button" class="botao-icone" data-mover="-1" aria-label="Mover para cima" title="Mover para cima">
          ↑
        </button>
        <button type="button" class="botao-icone" data-mover="1" aria-label="Mover para baixo" title="Mover para baixo">
          ↓
        </button>
        <button type="button" class="botao-icone" data-remover aria-label="Remover módulo" title="Remover módulo">
          ✕
        </button>
      </span>
    </li>
  );
}

/** Linha de módulo incompleta (só para destacar depois de um erro). */
const incompleta = (l: LinhaModulo) => !l.tema || !/^[1-9]\d*$/.test(l.horas);

export function FormCurso({
  titulo,
  acao,
  valores,
  erros = {},
  regraAntiga,
  municipios,
  modulos,
  capaChave,
}: FormCursoProps) {
  const v = (campo: string) => valores[campo] ?? "";
  const Erro = ({ campo }: { campo: CampoCurso }) =>
    erros[campo] ? <small class="erro">{erros[campo]}</small> : null;
  const cls = (campo: CampoCurso) => (erros[campo] ? "campo com-erro" : "campo");

  const somaHoras = modulos.reduce((t, l) => t + (/^\d+$/.test(l.horas) ? Number(l.horas) : 0), 0);
  const carga = /^\d+$/.test(v("carga_horaria")) ? Number(v("carga_horaria")) : null;
  const vazias: LinhaModulo[] = Array.from({ length: LINHAS_EXTRAS }, () => ({ tema: "", horas: "" }));

  return (
    <Layout titulo={titulo} admin scripts={["/js/form-curso.js"]}>
      <a href="/admin" class="voltar">
        <span aria-hidden="true">←</span> Cursos
      </a>
      <h1>{titulo}</h1>
      {Object.keys(erros).length > 0 && (
        <p class="alerta alerta-erro" role="alert">
          Corrija os campos destacados.
          {!erros.capa && " Se você tinha escolhido uma imagem de capa, selecione-a de novo."}
        </p>
      )}
      <form
        method="post"
        action={acao}
        enctype="multipart/form-data"
        class="formulario formulario-largo form-curso"
        novalidate
      >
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
          <div class={cls("capa")}>
            <label for="capa">Imagem de capa (opcional)</label>
            {capaChave && (
              <div class="previa-arquivo">
                <img src={`/admin/arquivos/${capaChave}`} alt="Capa atual" />
                <label class="campo-check">
                  <input type="checkbox" name="remover_capa" value="1" /> Remover (volta a usar a foto padrão)
                </label>
              </div>
            )}
            <input id="capa" name="capa" type="file" accept="image/png,image/jpeg" />
            <small class="dica">
              {capaChave ? "Envie um arquivo só se quiser trocar. " : "Sem capa, o site usa uma foto padrão. "}
              Foto horizontal, de preferência 1600 × 900. PNG ou JPEG, até 1 MB.
            </small>
            <Erro campo="capa" />
          </div>
          <div class="linha">
            <div class={cls("carga_horaria")}>
              <label for="carga_horaria">Carga horária total (horas)</label>
              <input id="carga_horaria" name="carga_horaria" type="number" min={1} value={v("carga_horaria")} required />
              <Erro campo="carga_horaria" />
            </div>
            <div class={cls("municipio_id")}>
              <label for="municipio_id">Município</label>
              <select id="municipio_id" name="municipio_id" required>
                <option value="" selected={v("municipio_id") === ""}>
                  Escolha…
                </option>
                {municipios.map((m) => (
                  <option value={String(m.id)} selected={v("municipio_id") === String(m.id)}>
                    {m.nome} – {m.uf}
                  </option>
                ))}
              </select>
              <small class="dica">
                Não está na lista? <a href="/admin/municipios/novo">Cadastre o município</a> antes.
              </small>
              <Erro campo="municipio_id" />
            </div>
          </div>
        </fieldset>

        <fieldset id="modulos">
          <legend>Conteúdo programático</legend>
          <p class="dica">
            Um módulo por linha, na ordem do curso. Aparece na página do curso e no verso do certificado. A soma das
            horas precisa ser igual à carga horária total.
          </p>
          <div class={erros.modulos ? "campo com-erro" : "campo"}>
            <ol class="modulos" data-modulos>
              {modulos.map((l) => (
                <LinhaDeModulo linha={l} comErro={!!erros.modulos && incompleta(l)} />
              ))}
              {vazias.map((l) => (
                <LinhaDeModulo linha={l} comErro={false} />
              ))}
            </ol>
            <template id="modelo-modulo">
              <LinhaDeModulo linha={{ tema: "", horas: "" }} comErro={false} />
            </template>
            <p class="acoes-modulos" hidden>
              <button type="button" class="botao botao-secundario" data-adicionar>
                Adicionar módulo
              </button>
            </p>
            <p
              id="soma-modulos"
              class={carga !== null && somaHoras !== carga ? "soma-modulos divergente" : "soma-modulos"}
              aria-live="polite"
            >
              Soma dos módulos: {somaHoras} h{carga !== null && ` de ${carga} h`}
            </p>
            <Erro campo="modulos" />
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
          <div class={cls("guarda_desde")}>
            <label for="guarda_desde">Contar o prazo de guarda a partir de (opcional)</label>
            <input id="guarda_desde" name="guarda_desde" type="date" value={v("guarda_desde")} />
            <p class="dica">
              E-mail, WhatsApp, escola e função são apagados {DIAS_GUARDA_CONTATO} dias após o fim do curso; sem a data
              de fim, não são apagados. Preencha só se o prazo deste curso começar em outro dia.
            </p>
            <Erro campo="guarda_desde" />
          </div>
        </fieldset>

        <fieldset>
          <legend>Certificado</legend>
          <div class="campo">
            <p class="dica">
              Recebe certificado quem for marcado como <strong>apto</strong> na lista de inscritos do curso. A
              avaliação e os requisitos são feitos fora do site.
            </p>
            {regraAntiga && (
              <p class="alerta">
                Este curso usa a regra antiga “{ROTULOS_REGRA[regraAntiga]}”. Ao salvar, passa a valer “
                {ROTULOS_REGRA[REGRA_PADRAO]}”: só quem for marcado como apto poderá baixar o certificado. Os
                certificados já emitidos continuam válidos.
              </p>
            )}
          </div>
          <div class={cls("texto_certificado")}>
            <label for="texto_certificado">Texto complementar (opcional)</label>
            <textarea
              id="texto_certificado"
              name="texto_certificado"
              rows={3}
              maxlength={LIMITE_TEXTO_CERTIFICADO}
              aria-describedby="texto_certificado-dica"
              data-contador="texto_certificado-contador"
            >
              {v("texto_certificado")}
            </textarea>
            <small class="dica" id="texto_certificado-dica">
              2º parágrafo do certificado: modalidade, base legal etc. Até {LIMITE_TEXTO_CERTIFICADO} caracteres.{" "}
              <span id="texto_certificado-contador" aria-live="polite"></span>
            </small>
            <Erro campo="texto_certificado" />
          </div>
          <div class={cls("questionario")}>
            <label for="questionario">Questionário antes do certificado</label>
            <select id="questionario" name="questionario" aria-describedby="questionario-dica">
              <option value="">Nenhum (baixa direto)</option>
              {Object.values(QUESTIONARIOS).map((q) => (
                <option value={q.id} selected={v("questionario") === q.id}>
                  {q.titulo}
                </option>
              ))}
            </select>
            <small class="dica" id="questionario-dica">
              Só quem está apto vê o questionário; o certificado sai depois que a pessoa responde.
            </small>
            <Erro campo="questionario" />
          </div>
        </fieldset>

        <fieldset>
          <legend>Inscrições</legend>
          <div class={cls("vagas")}>
            <label for="vagas">Limite de vagas (opcional)</label>
            <input id="vagas" name="vagas" type="number" min={1} value={v("vagas")} />
            <small class="dica">Em branco = sem limite.</small>
            <Erro campo="vagas" />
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
