import { EVOLUCAO } from "../config";
import type { CursoPublico } from "../db/cursos";
import { dataLocal, formatarData, formatarDataHora, formatarHora } from "../lib/datas";
import type { CampoInscricao, Erros } from "../lib/validacao";
import type { EstadoInscricoes } from "../tipos";
import { FormInscricao } from "./FormInscricao";
import { Paragrafos } from "./Layout";
import { CapaCurso } from "./site/Foto";
import { LayoutSite } from "./site/LayoutSite";

type Props = {
  curso: CursoPublico;
  estado: EstadoInscricoes;
  valores?: Record<string, string>;
  erros?: Erros<CampoInscricao>;
  /** Mensagem geral acima do formulário (ex.: CPF já inscrito). */
  aviso?: string;
  /** Formulário de certificado: CPF digitado e erro, se houver. */
  certificado?: { cpf: string; erro: string };
  /** Origem do site (ex.: https://dominio): ativa a prévia ao compartilhar o link. */
  origem?: string;
};

const ROTULO_SITUACAO: Record<EstadoInscricoes, string> = {
  abertas: "Inscrições abertas",
  em_breve: "Em breve",
  encerradas: "Inscrições encerradas",
  esgotadas: "Vagas esgotadas",
};

/** "06/01 a 05/02/2027" ou "06/01/2027". */
function periodoCurso(curso: CursoPublico): string | null {
  const { data_inicio_curso: ini, data_fim_curso: fim } = curso;
  if (ini && fim && ini !== fim) {
    const mesmoAno = ini.slice(0, 4) === fim.slice(0, 4);
    return `${mesmoAno ? formatarData(ini).slice(0, 5) : formatarData(ini)} a ${formatarData(fim)}`;
  }
  if (ini) return formatarData(ini);
  return null;
}

/** Data longa do cartão de prazo: "31/12/2026". */
const dataCompleta = (iso: string) => formatarData(dataLocal(iso));

function IconeRelogio() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function IconeCalendario() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

/** Cartão do prazo, com destaque equivalente ao título. */
function CartaoPrazo({ curso, estado }: { curso: CursoPublico; estado: EstadoInscricoes }) {
  const temVagas = curso.vagas !== null;
  const restantes = temVagas ? Math.max(curso.vagas! - curso.total_inscritos, 0) : 0;

  if (estado === "em_breve") {
    return (
      <aside class="cartao-prazo entra entra-2" aria-label="Prazo de inscrição">
        <p class="prazo-rotulo">Inscrições abrem em</p>
        <div>
          <p class="prazo-data">{dataCompleta(curso.inicio_inscricoes)}</p>
          <p class="prazo-hora">às {formatarHora(curso.inicio_inscricoes)}</p>
        </div>
        <p class="prazo-nota">Ficam abertas até {dataCompleta(curso.fim_inscricoes)}.</p>
      </aside>
    );
  }

  if (estado === "encerradas") {
    return (
      <aside class="cartao-prazo entra entra-2" aria-label="Prazo de inscrição">
        <p class="prazo-rotulo">Inscrições encerradas em</p>
        <p class="prazo-data">{dataCompleta(curso.fim_inscricoes)}</p>
      </aside>
    );
  }

  return (
    <aside class="cartao-prazo entra entra-2" aria-label="Prazo de inscrição">
      <p class="prazo-rotulo">{estado === "esgotadas" ? "Inscrições até" : "Inscrições abertas até"}</p>
      <div>
        <p class="prazo-data">{dataCompleta(curso.fim_inscricoes)}</p>
        <p class="prazo-hora">às {formatarHora(curso.fim_inscricoes)}</p>
      </div>
      {temVagas && (
        <div class="prazo-vagas">
          <p>
            <span>Vagas restantes</span>
            <strong>
              {restantes} de {curso.vagas}
            </strong>
          </p>
          <meter min={0} max={curso.vagas!} value={curso.total_inscritos} aria-label="Vagas preenchidas">
            {curso.total_inscritos} de {curso.vagas} vagas preenchidas
          </meter>
        </div>
      )}
      {estado === "abertas" ? (
        <a href="#inscricao" class="btn btn-claro btn-grande">
          Fazer minha inscrição
        </a>
      ) : (
        <p class="prazo-nota">Todas as vagas foram preenchidas.</p>
      )}
    </aside>
  );
}

function FormCertificado({ curso, estado }: { curso: CursoPublico; estado?: Props["certificado"] }) {
  return (
    <form method="post" action={`/curso/${curso.slug}/certificado`} class="form-linha" novalidate>
      {estado?.erro && (
        <p class="alerta alerta-erro" role="alert" id="certificado-erro">
          {estado.erro}
        </p>
      )}
      <div class={estado?.erro ? "campo-site com-erro" : "campo-site"}>
        <label for="cpf-certificado">CPF</label>
        <input
          id="cpf-certificado"
          name="cpf"
          class="campo-texto campo-escuro"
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
      <button type="submit" class="btn btn-destaque">
        Baixar certificado (PDF)
      </button>
    </form>
  );
}

/** Curso encerrado com certificados liberados: o download ocupa o lugar do prazo, no topo. */
function CartaoCertificado({ curso, estado }: { curso: CursoPublico; estado?: Props["certificado"] }) {
  return (
    <section id="certificado" class="cartao-prazo cartao-certificado entra entra-2" aria-labelledby="titulo-certificado">
      <h2 id="titulo-certificado">Baixe seu certificado</h2>
      <FormCertificado curso={curso} estado={estado} />
      <ol class="passos-certificado">
        <li>Digite seu CPF</li>
        {curso.questionario && <li>Responda à avaliação do curso (2 minutos)</li>}
        <li>O certificado em PDF é baixado na hora</li>
      </ol>
      <p class="prazo-nota">
        Não conseguiu? Fale com a Evolução no{" "}
        <a href={EVOLUCAO.whatsappLink} target="_blank" rel="noopener">
          WhatsApp {EVOLUCAO.whatsapp}
        </a>
        .
      </p>
    </section>
  );
}

function SecaoCertificado({ curso, estado }: { curso: CursoPublico; estado?: Props["certificado"] }) {
  return (
    <section id="certificado" class="ct secao-curta">
      <div class="bloco-certificado">
        <div class="bloco-certificado-texto">
          <span class="icone-redondo" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2">
              <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            </svg>
          </span>
          <div>
            <h2>Certificado</h2>
            <p class="texto-apoio">
              Os certificados deste curso estão disponíveis. Informe seu CPF para baixar o seu.
              {curso.questionario && " Antes do download, você responde a uma avaliação rápida do curso."}
            </p>
          </div>
        </div>
        <FormCertificado curso={curso} estado={estado} />
      </div>
    </section>
  );
}

export function PaginaCurso({ curso, estado, valores, erros, aviso, certificado, origem }: Props) {
  const certificadosLiberados = curso.certificados_liberados_em !== null;
  // Curso concluído: a página serve para baixar o certificado.
  const focoCertificado = estado === "encerradas" && certificadosLiberados;
  const periodo = periodoCurso(curso);
  const resumo = curso.descricao.split("\n")[0] ?? "";
  const municipio = curso.municipio_uf ? `${curso.municipio}-${curso.municipio_uf}` : curso.municipio;

  return (
    <LayoutSite
      titulo={curso.titulo}
      descricao={
        focoCertificado
          ? `Baixe seu certificado do curso realizado em ${municipio}. É só informar o CPF.`
          : resumo || `Curso de formação para ${municipio}, com ${curso.carga_horaria} horas.`
      }
      inscricoesAbertas={estado === "abertas"}
      compartilhar={
        origem
          ? {
              origem,
              caminho: `/curso/${curso.slug}`,
              imagem: curso.capa_chave ? `/arquivos/${curso.capa_chave}` : undefined,
            }
          : undefined
      }
      cabecalhoSobreposto
      scripts={estado === "abertas" || certificadosLiberados ? ["/js/mascaras.js"] : undefined}
    >
      <section class="curso-topo">
        <CapaCurso curso={curso} sizes="100vw" class="curso-topo-foto" carregamento="eager" />
        <div class="curso-topo-veu" aria-hidden="true"></div>
        <div class="ct curso-topo-conteudo">
          <a href="/#cursos" class="voltar">
            <span aria-hidden="true">←</span> Todos os cursos
          </a>
          <div class="curso-topo-grade">
            <div class="curso-topo-texto entra">
              <div class="chips">
                <span class="etiqueta etiqueta-escura">{municipio}</span>
                {focoCertificado ? (
                  <span class="etiqueta etiqueta-situacao situacao-abertas">Certificados disponíveis</span>
                ) : (
                  <span class={`etiqueta etiqueta-situacao situacao-${estado}`}>{ROTULO_SITUACAO[estado]}</span>
                )}
              </div>
              <h1>{curso.titulo}</h1>
              {/* No celular, o resumo empurraria o campo de CPF para baixo; ele já está em "Sobre o curso". */}
              {resumo && !focoCertificado && <p class="curso-resumo">{resumo}</p>}
              <ul class="curso-fatos">
                <li>
                  <IconeRelogio />
                  <strong>{curso.carga_horaria} horas</strong>
                </li>
                {periodo && (
                  <li>
                    <IconeCalendario />
                    <span>
                      Curso {periodo.includes(" a ") ? "de" : "em"} <strong>{periodo}</strong>
                    </span>
                  </li>
                )}
              </ul>
            </div>
            {focoCertificado ? (
              <CartaoCertificado curso={curso} estado={certificado} />
            ) : (
              <CartaoPrazo curso={curso} estado={estado} />
            )}
          </div>
        </div>
      </section>

      {focoCertificado ? null : certificadosLiberados ? (
        <SecaoCertificado curso={curso} estado={certificado} />
      ) : (
        certificado?.erro && (
          <section id="certificado" class="ct secao-curta">
            <p class="alerta" role="alert" tabindex={-1} autofocus>
              {certificado.erro}
            </p>
          </section>
        )
      )}

      {(curso.descricao || curso.modulos.length > 0) && (
        <section class="secao secao-claro claro">
          <div class="ct curso-corpo">
            {curso.descricao && (
              <div>
                <h2 class="sobretitulo traco">Sobre o curso</h2>
                <div class="texto-longo">
                  <Paragrafos texto={curso.descricao} />
                </div>
              </div>
            )}
            {curso.modulos.length > 0 && (
              <div>
                <h2 class="sobretitulo traco">Conteúdo programático</h2>
                <ol class="modulos-publico">
                  {curso.modulos.map((m, i) => (
                    <li>
                      <span class="modulo-numero" aria-hidden="true">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span class="modulo-tema">{m.tema}</span>
                      {m.carga_horaria !== null && (
                        <span class="modulo-horas">
                          {m.carga_horaria} {m.carga_horaria === 1 ? "hora" : "horas"}
                        </span>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </section>
      )}

      {!focoCertificado && (
        <section id="inscricao" class="secao inscricao">
          <div class="ct inscricao-conteudo">
            <div class="inscricao-cabeca">
              <span class="sobretitulo traco-duplo">Inscrição</span>
              {estado === "abertas" ? (
                <>
                  <h2 class="titulo-secao">Garanta sua vaga</h2>
                  <p class="texto-apoio">
                    Até{" "}
                    <strong>
                      {dataCompleta(curso.fim_inscricoes)} às {formatarHora(curso.fim_inscricoes)}
                    </strong>{" "}
                    · leva cerca de 2 minutos
                  </p>
                </>
              ) : (
                <h2 class="titulo-secao">{ROTULO_SITUACAO[estado]}</h2>
              )}
            </div>
            {estado === "abertas" && (
              // Sem "#âncora" na ação: o navegador ignora autofocus quando a URL
              // aponta para um elemento. O autofocus no 1º erro já rola até ele.
              <FormInscricao acao={`/curso/${curso.slug}/inscricao`} valores={valores} erros={erros} aviso={aviso} />
            )}
            {estado === "em_breve" && (
              <p class="aviso-estado">
                As inscrições abrem em <strong>{formatarDataHora(curso.inicio_inscricoes)}</strong>. Volte nessa data
                para garantir sua vaga.
              </p>
            )}
            {estado === "encerradas" && (
              <p class="aviso-estado">
                As inscrições foram encerradas em {formatarDataHora(curso.fim_inscricoes)}.
                
              </p>
            )}
            {estado === "esgotadas" && (
              <p class="aviso-estado">
                As vagas deste curso estão esgotadas. Fique atento aos próximos cursos do seu município na{" "}
                <a href="/#cursos">página inicial</a>.
              </p>
            )}
          </div>
        </section>
      )}
    </LayoutSite>
  );
}
