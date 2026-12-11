import { HOME } from "../../config";
import { estadoInscricoes, type CursoComTotal } from "../../db/cursos";
import { formatarDiaMes, textoPrazo } from "../../lib/datas";
import type { Municipio } from "../../tipos";
import { CapaCurso, Foto } from "./Foto";
import { LayoutSite } from "./LayoutSite";

type Props = {
  /** Cursos ativos (do município filtrado, se houver). */
  cursos: CursoComTotal[];
  agora: string;
  /** Municípios com cursos abertos ou em breve. */
  municipios: Municipio[];
  municipioAtual: Municipio | null;
  /** Origem do site: ativa a prévia ao compartilhar o link. */
  origem?: string;
};

/** Arcos segmentados da marca (decorativo). */
export function Arcos() {
  return (
    <svg viewBox="0 0 540 540" aria-hidden="true" focusable="false">
      <g transform="rotate(-100 270 270)" fill="none" stroke-width="54">
        <circle cx="270" cy="270" r="200" stroke="#FFFFFF" stroke-dasharray="220 22 220 22 220 553" opacity=".9" />
        <circle cx="270" cy="270" r="200" stroke="#7FD0F5" stroke-dasharray="160 22 160 914" stroke-dashoffset="-726" />
      </g>
    </svg>
  );
}

function Check() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#33B9EA" stroke-width="2.4" aria-hidden="true">
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}

function Pino() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0A6A9E" stroke-width="2" aria-hidden="true">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  );
}

const nomeMunicipio = (c: CursoComTotal) => (c.municipio_uf ? `${c.municipio}-${c.municipio_uf}` : c.municipio);

/** Curso concluído com certificados liberados: o cartão leva direto ao download. */
function CartaoCertificado({ curso }: { curso: CursoComTotal }) {
  return (
    <a href={`/curso/${curso.slug}`} class="cartao-curso">
      <div class="cartao-foto">
        <CapaCurso curso={curso} sizes="(min-width: 1280px) 400px, (min-width: 720px) 50vw, 100vw" />
        <span class="etiqueta etiqueta-escura">{nomeMunicipio(curso)}</span>
      </div>
      <div class="cartao-corpo">
        <h3>{curso.titulo}</h3>
        <p class="cartao-info">{curso.carga_horaria} horas</p>
        <div class="cartao-rodape">
          <span class="btn btn-destaque">
            Baixar certificado <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </a>
  );
}

function CartaoCurso({ curso, agora }: { curso: CursoComTotal; agora: string }) {
  const estado = estadoInscricoes(curso, agora);
  const prazo = estado === "abertas" ? textoPrazo(curso.fim_inscricoes, agora) : null;
  const emBreve = estado === "em_breve";
  return (
    <a href={`/curso/${curso.slug}`} class="cartao-curso">
      <div class="cartao-foto">
        <CapaCurso curso={curso} sizes="(min-width: 1280px) 400px, (min-width: 720px) 50vw, 100vw" />
        <span class="etiqueta etiqueta-escura">{nomeMunicipio(curso)}</span>
        {prazo && <span class="etiqueta etiqueta-prazo">{prazo}</span>}
        {estado === "esgotadas" && <span class="etiqueta etiqueta-esgotado">Vagas esgotadas</span>}
      </div>
      <div class="cartao-corpo">
        <h3>{curso.titulo}</h3>
        <p class="cartao-info">{curso.carga_horaria} horas</p>
        <div class="cartao-rodape">
          <div>
            <small>{emBreve ? "Inscrições abrem em" : "Inscrições até"}</small>
            <strong>{formatarDiaMes(emBreve ? curso.inicio_inscricoes : curso.fim_inscricoes)}</strong>
          </div>
          <span class="btn btn-destaque">
            {estado === "abertas" ? "Inscrever-se" : "Ver curso"} <span aria-hidden="true">→</span>
          </span>
        </div>
      </div>
    </a>
  );
}

export function PaginaInicial({ cursos, agora, municipios, municipioAtual, origem }: Props) {
  // Encerrados não aparecem; abertos/esgotados primeiro (prazo mais curto antes).
  const comEstado = cursos.map((c) => ({ c, e: estadoInscricoes(c, agora) }));
  const abertos = comEstado
    .filter((x) => x.e === "abertas" || x.e === "esgotadas")
    .map((x) => x.c)
    .sort((a, b) => a.fim_inscricoes.localeCompare(b.fim_inscricoes));
  const emBreve = comEstado
    .filter((x) => x.e === "em_breve")
    .map((x) => x.c)
    .sort((a, b) => a.inicio_inscricoes.localeCompare(b.inicio_inscricoes));
  // Sem nenhum curso aberto ou em breve, quem chega veio buscar o certificado:
  // o topo mostra o campo de CPF. Volta ao normal sozinho no próximo curso.
  const concluidos = comEstado
    .filter((x) => x.e === "encerradas" && x.c.certificados_liberados_em !== null)
    .map((x) => x.c);
  const focoCertificado = municipios.length === 0 && concluidos.length > 0;
  const unico = concluidos.length === 1 ? concluidos[0]! : null;

  return (
    <LayoutSite
      titulo="Cursos de formação"
      descricao="Inscrições e certificados dos cursos de formação continuada da Evolução para redes municipais."
      compartilhar={origem ? { origem, caminho: "/" } : undefined}
      cabecalhoSobreposto
      scripts={["/js/mascaras.js"]}
      inscricoesAbertas={abertos.length > 0}
    >
      {/* Topo */}
      <section class="hero">
        <div class="hero-palco" aria-hidden="true">
          <div class="mosaico">
            <div class="mosaico-col">
              <Foto nome="biblioteca" alt="" sizes="20vw" class="r45 pos-40" carregamento="eager" />
              <div class="mosaico-arco">
                <Arcos />
              </div>
            </div>
            <div class="mosaico-col">
              <Foto nome="sala" alt="" sizes="20vw" class="r34 pos-55" carregamento="eager" />
              <Foto nome="turma" alt="" sizes="20vw" class="r45 pos-70" carregamento="eager" />
            </div>
            <div class="mosaico-col">
              <Foto nome="formadora" alt="" sizes="20vw" class="r45 pos-70" carregamento="eager" />
              <Foto nome="menino" alt="" sizes="20vw" class="r11 pos-35" carregamento="eager" />
            </div>
          </div>
          <div class="hero-veu"></div>
          <div class="hero-veu-base"></div>
        </div>

        <div class="ct hero-conteudo">
          <div class="hero-texto">
            <span class="etiqueta etiqueta-celeste entra">
              {focoCertificado
                ? `Certificados disponíveis${unico ? ` · ${nomeMunicipio(unico)}` : ""}`
                : "Formação continuada para redes municipais"}
            </span>
            <h1 class="titulo-hero entra entra-2">
              {focoCertificado ? (
                <>
                  Baixe aqui o seu <em>certificado</em>
                </>
              ) : (
                <>
                  Formação que <em>transforma</em> a sala de aula
                </>
              )}
            </h1>
            <span class="barrinha entra entra-2" aria-hidden="true"></span>
            <p class="hero-subtitulo entra entra-3">
              {focoCertificado ? (
                <>
                  {unico ? (
                    <>
                      Concluiu o curso <strong>{unico.titulo}</strong>?
                    </>
                  ) : (
                    "Concluiu um curso da Evolução?"
                  )}{" "}
                  Digite seu CPF para baixar o certificado em PDF.
                </>
              ) : (
                "Escolha o curso do seu município, faça a inscrição em poucos minutos e baixe seu certificado ao final, tudo por aqui."
              )}
            </p>
            {focoCertificado && (
              <form
                method="post"
                action={unico ? `/curso/${unico.slug}/certificado` : "/certificados"}
                class="busca-municipio busca-cpf entra entra-3"
              >
                <label>
                  <span class="visualmente-oculto">Seu CPF</span>
                  <input
                    name="cpf"
                    inputmode="numeric"
                    autocomplete="off"
                    maxlength={14}
                    placeholder="Digite seu CPF"
                    data-mascara="cpf"
                    required
                  />
                </label>
                <button type="submit" class="btn btn-acao btn-grande">
                  Baixar certificado
                </button>
              </form>
            )}
            {municipios.length > 0 && (
              <form method="get" action="/#cursos" class="busca-municipio entra entra-3" role="search">
                <label>
                  <Pino />
                  <span class="visualmente-oculto">Seu município</span>
                  <select name="municipio">
                    <option value="" selected={!municipioAtual}>
                      Escolha seu município
                    </option>
                    {municipios.map((m) => (
                      <option value={m.slug} selected={municipioAtual?.id === m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="submit" class="btn btn-acao btn-grande">
                  Ver cursos
                </button>
              </form>
            )}
            <ul class="vantagens entra entra-3">
              {HOME.mostrarSemCusto && (
                <li>
                  <Check />
                  Sem custo para o cursista
                </li>
              )}
              <li>
                <Check />
                Certificado com validação online
              </li>
            </ul>
          </div>
        </div>
      </section>

      {/* Inscrições abertas */}
      <section id="cursos" class="ct secao">
        <div class="cabeca-secao">
          <div>
            <h2 class="titulo-secao">
              {focoCertificado
                ? "Cursos concluídos"
                : municipioAtual
                  ? `Cursos em ${municipioAtual.nome}`
                  : "Inscrições abertas"}
            </h2>
            <p class="texto-apoio">
              {focoCertificado
                ? "Certificados prontos para baixar. Os próximos cursos com inscrições abertas aparecerão aqui."
                : municipios.length > 1
                  ? "Cursos com vagas agora. Filtre pelo seu município."
                  : "Cursos com vagas agora."}
            </p>
          </div>
          {municipios.length > 1 && (
            <nav class="chips" aria-label="Filtrar por município">
              <a href="/#cursos" class="chip" aria-current={municipioAtual ? undefined : "true"}>
                Todos
              </a>
              {municipios.map((m) => (
                <a
                  href={`/?municipio=${m.slug}#cursos`}
                  class="chip"
                  aria-current={municipioAtual?.id === m.id ? "true" : undefined}
                >
                  {m.nome}
                </a>
              ))}
            </nav>
          )}
        </div>

        {focoCertificado ? (
          <div class="grade-cursos">
            {concluidos.map((c) => (
              <CartaoCertificado curso={c} />
            ))}
          </div>
        ) : abertos.length > 0 ? (
          <div class="grade-cursos">
            {abertos.map((c) => (
              <CartaoCurso curso={c} agora={agora} />
            ))}
          </div>
        ) : (
          <p class="vazio">
            {municipioAtual
              ? `Nenhum curso com inscrições abertas em ${municipioAtual.nome} no momento.`
              : "Nenhum curso com inscrições abertas no momento."}
            {emBreve.length > 0 && " Veja abaixo os que abrem em breve."}
          </p>
        )}

        {emBreve.length > 0 && (
          <>
            <h3 class="titulo-em-breve">Em breve</h3>
            <div class="grade-cursos">
              {emBreve.map((c) => (
                <CartaoCurso curso={c} agora={agora} />
              ))}
            </div>
          </>
        )}
      </section>

      {/* A Evolução */}
      <section id="sobre" class="sobre">
        <Foto nome="sala" alt="" sizes="100vw" />
        <div class="ct">
          <div class="sobre-texto">
            <span class="sobretitulo">A Evolução</span>
            <h2>{HOME.sobreTitulo}</h2>
            <p>{HOME.sobreTexto}</p>
            <ul class="sobre-areas" aria-label="Áreas de atuação">
              {HOME.sobreAreas.map((area) => (
                <li>{area}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      {/* Como funciona */}
      <section id="como" class="secao secao-claro">
        <div class="ct">
          <div class="cabeca-secao">
            <h2 class="titulo-secao">
              Da inscrição ao certificado, <span class="cor-acao">sem papelada</span>
            </h2>
            <p class="texto-apoio">Tudo acontece neste site: você só precisa do seu CPF.</p>
          </div>
          <div class="bento">
            <div class="bloco bloco-foto largo">
              <Foto
                nome="turma"
                alt="Formadora conduzindo um encontro com profissionais de apoio escolar em Sumé-PB"
                sizes="(min-width: 701px) 66vw, 100vw"
              />
              <div>
                <span class="numero">01</span>
                <h3>Escolha o curso do seu município</h3>
                <p>Veja carga horária, conteúdo programático e prazo antes de se inscrever.</p>
              </div>
            </div>
            <div class="bloco bloco-azul">
              <span class="numero">02</span>
              <h3>Inscreva-se em 2 minutos</h3>
              <p>Nome, CPF, contato, escola e função. A confirmação aparece na hora, com protocolo.</p>
              <div class="protocolo-exemplo" aria-hidden="true">
                <small>Protocolo</small>
                <strong>000127</strong>
              </div>
            </div>
            <div class="bloco bloco-branco">
              <span class="numero">03</span>
              <h3>Participe dos encontros</h3>
              <p>A avaliação e os requisitos do curso são feitos presencialmente, com a equipe da Evolução.</p>
            </div>
            <div class="bloco bloco-noite largo">
              <div>
                <span class="numero">04</span>
                <h3>Baixe o certificado com QR code</h3>
                <p>Qualquer pessoa confere a autenticidade apontando a câmera para o código.</p>
              </div>
              <div class="mini-certificado" aria-hidden="true">
                <strong>CERTIFICADO</strong>
                <span class="linha l90"></span>
                <span class="linha l75"></span>
                <div class="mini-rodape">
                  <div class="assin">
                    <span></span>
                    <span></span>
                  </div>
                  <svg width="56" height="56" viewBox="0 0 7 7" shape-rendering="crispEdges">
                    <rect width="7" height="7" fill="#FFFFFF" />
                    <path
                      fill="#07192A"
                      d="M0 0h3v3H0zM4 0h3v3H4zM0 4h3v3H0zM1 1v1h1V1zM5 1v1h1V1zM1 5v1h1V5zM4 4h1v1H4zM6 4h1v1H6zM5 5h1v1H5zM4 6h1v1H4zM6 6h1v1H6z"
                    />
                    <path fill="#FFFFFF" d="M1 1h1v1H1zM5 1h1v1H5zM1 5h1v1H1z" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Certificados */}
      <section id="certificados" class="secao">
        <div class="ct certificados">
          <div>
            <h2 class="titulo-secao">Já concluiu um curso?</h2>
            <p class="texto-apoio">
              Baixe seu certificado pelo CPF ou confira se um certificado emitido pela Evolução é autêntico.
            </p>
          </div>
          <div>
            <form method="post" action="/certificados" class="form-escuro">
              <label>
                Baixar meu certificado
                <input
                  class="campo-texto campo-escuro"
                  name="cpf"
                  inputmode="numeric"
                  autocomplete="off"
                  maxlength={14}
                  placeholder="Digite seu CPF"
                  data-mascara="cpf"
                  required
                />
              </label>
              <button type="submit" class="btn btn-destaque">
                Buscar
              </button>
            </form>
            <form method="get" action="/validar" class="form-escuro">
              <label>
                Validar um certificado
                <input
                  class="campo-texto campo-escuro"
                  name="codigo"
                  autocomplete="off"
                  autocapitalize="characters"
                  maxlength={20}
                  placeholder="Código impresso no certificado"
                  required
                />
              </label>
              <button type="submit" class="btn btn-contorno">
                Validar
              </button>
            </form>
          </div>
        </div>
      </section>

    </LayoutSite>
  );
}
