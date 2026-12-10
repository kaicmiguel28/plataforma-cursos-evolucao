import type { SituacaoCertificado } from "../../db/certificados";
import type { CursoComTotal } from "../../db/cursos";
import { estadoInscricoes } from "../../db/cursos";
import { contatoApagado } from "../../db/guarda";
import type { RelacaoResumo } from "../../db/relacoes";
import { formatarCodigo } from "../../lib/codigo";
import { formatarCpf } from "../../lib/cpf";
import { dataLocal, formatarData, formatarDataHora, formatarDiaMes, formatarHora, utcIsoParaLocal } from "../../lib/datas";
import { REGRA_PADRAO, ROTULOS_REGRA, type EstadoInscricoes, type Inscricao } from "../../tipos";
import { Layout } from "../Layout";

type Props = {
  curso: CursoComTotal;
  inscricoes: Inscricao[];
  /** Posição de cada inscrição na ordem de chegada (1, 2, 3...). */
  ordem: Map<number, number>;
  busca: string;
  relacoes: RelacaoResumo[];
  situacoes: Map<number, SituacaoCertificado>;
  agora: string;
  aviso?: string;
  /** O que falta para o certificado sair completo (aviso, não bloqueia). */
  pendencias?: string[];
};

/**
 * Itens que faltam para o certificado sair completo. Não impede a liberação:
 * o certificado sai sem a logo/assinatura ausente.
 */
export function pendenciasCertificado(
  municipio: { nome: string; secretario_nome: string | null; logo_chave: string | null; assinatura_chave: string | null } | null,
  assinaturaEvolucao: string | null,
): string[] {
  const p: string[] = [];
  if (!municipio) p.push("município do curso não cadastrado (sem logo, secretário(a) e assinatura)");
  else {
    if (!municipio.logo_chave) p.push(`logo da prefeitura de ${municipio.nome}`);
    if (!municipio.secretario_nome?.trim()) p.push(`nome do(a) secretário(a) de ${municipio.nome}`);
    if (!municipio.assinatura_chave) p.push(`assinatura do(a) secretário(a) de ${municipio.nome}`);
  }
  if (!assinaturaEvolucao) p.push("assinatura do responsável pela Evolução");
  return p;
}

function formatarTelefone(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

/** "30/11 · 09:12" (horário de Fortaleza). */
const diaHora = (iso: string) => `${formatarDiaMes(iso)} · ${utcIsoParaLocal(iso).slice(11, 16)}`;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Totais do curso inteiro (não dependem da busca). */
export function contarCertificados(situacoes: Map<number, SituacaoCertificado>) {
  const todas = [...situacoes.values()];
  return {
    inscritos: todas.length,
    aptos: todas.filter((s) => s.concluinte === 1).length,
    elegiveis: todas.filter((s) => s.elegivel).length,
    emitidos: todas.filter((s) => s.codigo_validacao).length,
  };
}

/** "32 inscritos · 25 aptos · 3 certificados emitidos" */
export function textoContador(t: ReturnType<typeof contarCertificados>, regraAptos: boolean): string {
  const partes = [plural(t.inscritos, "inscrito", "inscritos")];
  if (regraAptos) partes.push(plural(t.aptos, "apto", "aptos"));
  partes.push(plural(t.emitidos, "certificado emitido", "certificados emitidos"));
  return partes.join(" · ");
}

/** Chip de situação do topo, ex.: "Inscrições abertas até 30/12 às 23h59". */
function chipSituacao(curso: CursoComTotal, estado: EstadoInscricoes): { classe: string; texto: string } {
  const ate = `${formatarDiaMes(curso.fim_inscricoes)} às ${formatarHora(curso.fim_inscricoes)}`;
  switch (estado) {
    case "abertas":
      return { classe: "situacao-abertas", texto: `Inscrições abertas até ${ate}` };
    case "esgotadas":
      return { classe: "situacao-esgotadas", texto: `Vagas esgotadas · inscrições até ${ate}` };
    case "em_breve":
      return {
        classe: "situacao-em_breve",
        texto: `Inscrições abrem em ${formatarDiaMes(curso.inicio_inscricoes)} às ${formatarHora(curso.inicio_inscricoes)}`,
      };
    default:
      return { classe: "situacao-encerradas", texto: `Inscrições encerradas em ${formatarData(dataLocal(curso.fim_inscricoes))}` };
  }
}

function IconeDocumento() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h6" />
    </svg>
  );
}

function IconeEscudo() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function SecaoRelacoes({ curso, relacoes, estado }: { curso: CursoComTotal; relacoes: RelacaoResumo[]; estado: string }) {
  return (
    <section id="relacoes" class="cartao">
      <div class="titulo-icone">
        <span class="icone-circulo">
          <IconeDocumento />
        </span>
        <h2>Relação oficial</h2>
      </div>
      <p class="dica">
        Congela a lista de inscritos com data, hora e total. Depois de gerada, não muda mais, mesmo que o curso seja
        editado ou cheguem novas inscrições. É o documento que vai para o município.
      </p>

      <form method="post" action={`/admin/cursos/${curso.id}/relacoes`} class="acao-confirmada">
        {(estado === "abertas" || estado === "em_breve") && (
          <p class="alerta">
            Atenção: as inscrições ainda não terminaram. Uma relação gerada agora não incluirá quem se inscrever depois.
          </p>
        )}
        <label class="campo-check">
          <input type="checkbox" name="confirmar" value="sim" required />
          <span>
            Confirmo a geração da relação nº {(relacoes[0]?.numero ?? 0) + 1} com{" "}
            {plural(curso.total_inscritos, "inscrito", "inscritos")}.
          </span>
        </label>
        <button type="submit" class="botao">
          Gerar relação oficial
        </button>
      </form>

      {relacoes.length > 0 && (
        <ul class="lista-relacoes" aria-label="Relações geradas">
          {relacoes.map((r) => (
            <li>
              <div>
                <strong>Nº {r.numero}</strong> · {plural(r.total_inscritos, "inscrito", "inscritos")} ·{" "}
                {formatarDataHora(r.gerada_em)}
                <small class="detalhe dica">
                  Conferência: <code>{r.hash_sha256.slice(0, 16).toUpperCase()}</code>
                </small>
              </div>
              <div class="arquivos">
                <a href={`/admin/relacoes/${r.id}/pdf`} class="botao botao-secundario botao-pequeno">
                  PDF
                </a>
                <a href={`/admin/relacoes/${r.id}/xlsx`} class="botao botao-secundario botao-pequeno">
                  XLSX
                </a>
                <a href={`/admin/relacoes/${r.id}/csv`} class="botao botao-secundario botao-pequeno">
                  CSV
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Curso antigo, criado antes da regra única de aptos. */
function AvisoRegraAntiga({ curso }: { curso: CursoComTotal }) {
  return (
    <p class="alerta">
      Este curso usa a regra antiga “{ROTULOS_REGRA[curso.regra_certificado]}”. Para marcar aptos,{" "}
      <a href={`/admin/cursos/${curso.id}/editar`}>edite o curso</a> e salve: ele passa a usar a regra de aptos. Os
      certificados já emitidos continuam válidos.
    </p>
  );
}

function AvisoPendencias({ pendencias, curso }: { pendencias: string[]; curso: CursoComTotal }) {
  if (pendencias.length === 0) return null;
  return (
    <div class="alerta" id="pendencias-certificado">
      <p>
        <strong>Antes de liberar, confira:</strong> o certificado sairá sem
      </p>
      <ul>
        {pendencias.map((p) => (
          <li>{p}</li>
        ))}
      </ul>
      <p>
        {curso.municipio_id ? (
          <a href={`/admin/municipios/${curso.municipio_id}/editar`}>Editar o município</a>
        ) : (
          <a href={`/admin/cursos/${curso.id}/editar`}>Editar o curso</a>
        )}{" "}
        · <a href="/admin/evolucao">Assinatura da Evolução</a>. Os dados ficam congelados na emissão.
      </p>
    </div>
  );
}

function SecaoCertificados({
  curso,
  situacoes,
  pendencias,
}: {
  curso: CursoComTotal;
  situacoes: Map<number, SituacaoCertificado>;
  pendencias: string[];
}) {
  const t = contarCertificados(situacoes);
  const regraAptos = curso.regra_certificado === REGRA_PADRAO;
  const base = `/admin/cursos/${curso.id}/certificados`;

  return (
    <section id="certificados" class="cartao">
      <div class="titulo-icone">
        <span class="icone-circulo">
          <IconeEscudo />
        </span>
        <h2>Certificados</h2>
      </div>
      <dl class="mini-resumo">
        <div>
          <dt>{regraAptos ? "Aptos" : "Cumprem a regra"}</dt>
          <dd>{regraAptos ? t.aptos : t.elegiveis}</dd>
        </div>
        <div>
          <dt>Emitidos</dt>
          <dd>{t.emitidos}</dd>
        </div>
      </dl>
      {regraAptos ? (
        <p class="dica">
          Recebe certificado quem for marcado como <strong>apto</strong> na lista de inscritos (
          {plural(t.aptos, "apto", "aptos")} · {plural(t.emitidos, "certificado emitido", "certificados emitidos")}).
          {curso.questionario &&
            " Antes do download, o apto responde ao questionário do curso; o certificado é emitido depois da resposta."}
        </p>
      ) : (
        <>
          <p class="dica">
            {plural(t.elegiveis, "inscrito cumpre", "inscritos cumprem")} a regra ·{" "}
            {plural(t.emitidos, "certificado emitido", "certificados emitidos")}.
          </p>
          <AvisoRegraAntiga curso={curso} />
        </>
      )}

      {curso.certificados_liberados_em ? (
        <>
          <p class="alerta alerta-ok">
            Liberados em {formatarDataHora(curso.certificados_liberados_em)}. Os cursistas já podem baixar o
            certificado informando o CPF.
          </p>
          <form method="post" action={`${base}/suspender`} class="acao-confirmada">
            <label class="campo-check">
              <input type="checkbox" name="confirmar" value="sim" required />
              <span>Suspender os downloads (os certificados já emitidos continuam válidos na página de validação).</span>
            </label>
            <button type="submit" class="botao botao-contorno">
              Suspender downloads
            </button>
          </form>
        </>
      ) : (
        <form method="post" action={`${base}/liberar`} class="acao-confirmada">
          <AvisoPendencias pendencias={pendencias} curso={curso} />
          <p class="dica">
            Ao liberar, o sistema emite os certificados de quem está apto e o download passa a aparecer no site. Nome,
            curso, carga horária, período, módulos e assinaturas ficam congelados na emissão: confira antes.
          </p>
          <label class="campo-check">
            <input type="checkbox" name="confirmar" value="sim" required />
            <span>Confirmo a liberação dos certificados.</span>
          </label>
          <button type="submit" class="botao">
            Liberar certificados
          </button>
        </form>
      )}
    </section>
  );
}

export function PaginaInscritos({ curso, inscricoes, ordem, busca, relacoes, situacoes, agora, aviso, pendencias = [] }: Props) {
  const estado = estadoInscricoes(curso, agora);
  const base = `/admin/cursos/${curso.id}`;
  const marcarAptos = curso.regra_certificado === REGRA_PADRAO;
  const totais = contarCertificados(situacoes);
  const liberados = curso.certificados_liberados_em !== null;
  const chip = chipSituacao(curso, estado);
  const municipio = curso.municipio_uf ? `${curso.municipio}-${curso.municipio_uf}` : curso.municipio;
  const ultima = relacoes[0];

  return (
    <Layout titulo={`Inscritos — ${curso.titulo}`} secao="cursos" scripts={marcarAptos ? ["/js/aptos.js"] : undefined}>
      <a href="/admin" class="voltar">
        <span aria-hidden="true">←</span> Cursos
      </a>

      <div class="cabecalho-acoes">
        <div>
          <div class="chips">
            <span class="pilula pilula-municipio">{municipio}</span>
            <span class={`pilula ${chip.classe}`}>{chip.texto}</span>
            {!curso.ativo && <span class="pilula situacao-inativo">Inativo</span>}
          </div>
          <h1>{curso.titulo}</h1>
        </div>
        <div class="acoes">
          <a href={`${base}/editar`} class="botao botao-contorno">
            Editar curso
          </a>
          {curso.ativo ? (
            <a href={`/curso/${curso.slug}`} target="_blank" rel="noopener" class="link-externo">
              Ver página
            </a>
          ) : null}
        </div>
      </div>

      {aviso && (
        <p class="alerta alerta-ok" role="status">
          {aviso}
        </p>
      )}

      <dl class="resumo">
        <div>
          <dt>Inscritos</dt>
          <dd>
            {curso.total_inscritos}
            {curso.vagas !== null && <small> / {curso.vagas} vagas</small>}
          </dd>
        </div>
        <div>
          <dt>Relações geradas</dt>
          <dd>
            {relacoes.length === 0 ? "Nenhuma" : relacoes.length}
            {ultima && <small> · última em {formatarDiaMes(ultima.gerada_em)}</small>}
          </dd>
        </div>
        <div>
          <dt>Certificados</dt>
          <dd>
            {liberados ? "Liberados" : "Não liberados"}
            {liberados && <small> · {plural(totais.emitidos, "emitido", "emitidos")}</small>}
          </dd>
        </div>
      </dl>

      <nav class="atalhos" aria-label="Seções do curso">
        <a href="#inscritos">Inscritos ({curso.total_inscritos})</a>
        <a href="#relacoes">Relação oficial</a>
        <a href="#certificados">Certificados</a>
        {curso.questionario && <a href={base + "/questionario"}>Respostas do questionário</a>}
        <a href={base + "/importar"}>Importar lista de cursistas</a>
      </nav>

      <section id="inscritos" class="cartao cartao-tabela" aria-label="Inscritos">
        <div class="cartao-cabeca">
          <form method="get" action={`${base}/inscritos`} class="busca" role="search">
            <label class="campo-busca">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
              <span class="visualmente-oculto">Buscar inscrito</span>
              <input id="q" name="q" type="search" value={busca} placeholder="Nome, CPF, escola, e-mail…" />
            </label>
            <button type="submit" class="botao botao-secundario">
              Buscar
            </button>
            {busca && <a href={`${base}/inscritos`}>Limpar</a>}
          </form>
          <p class="contador" id="contador">
            {textoContador(totais, marcarAptos)}
          </p>
        </div>

        {busca && (
          <p class="cartao-rodape">
            {inscricoes.length} {inscricoes.length === 1 ? "resultado" : "resultados"} para “{busca}”.
          </p>
        )}

        {!marcarAptos && (
          <div class="cartao-rodape">
            <AvisoRegraAntiga curso={curso} />
          </div>
        )}

        {inscricoes.length === 0 ? (
          <p class="vazio">{busca ? "Nenhum inscrito encontrado." : "Nenhuma inscrição ainda."}</p>
        ) : (
          <form method="post" action={`${base}/aptos`} class="form-aptos">
            {/* Só as inscrições visíveis são atualizadas (a busca não desmarca as demais). */}
            <input type="hidden" name="busca" value={busca} />
            {marcarAptos && (
              <div class="cartao-cabeca">
                {/* Marcar/desmarcar dependem de JS (public/js/aptos.js), que os revela. */}
                <div class="acoes-aptos" hidden>
                  <button type="button" class="botao botao-secundario botao-pequeno" data-aptos="marcar">
                    Marcar todos
                  </button>
                  <button type="button" class="botao botao-secundario botao-pequeno" data-aptos="desmarcar">
                    Desmarcar todos
                  </button>
                  {busca && (
                    <small class="dica">
                      {inscricoes.length === 1
                        ? "Afeta só o inscrito da busca."
                        : `Afeta só os ${inscricoes.length} inscritos da busca.`}
                    </small>
                  )}
                </div>
                <p class="salvar-aptos">
                  <span class="nao-salvo" role="status" aria-live="polite"></span>
                  <button type="submit" class="botao">
                    Salvar aptos
                  </button>
                </p>
              </div>
            )}
            <div class="tabela-rolagem">
              <table class="tabela tabela-inscritos">
                <thead>
                  <tr>
                    <th>Nº</th>
                    <th>Nome</th>
                    <th>CPF</th>
                    <th>Escola · Função</th>
                    <th>Contato</th>
                    <th>Inscrição</th>
                    {marcarAptos && <th class="centro">Apto ao certificado</th>}
                    <th>Certificado</th>
                  </tr>
                </thead>
                <tbody>
                  {inscricoes.map((i) => {
                    const s = situacoes.get(i.id);
                    return (
                      <tr>
                        <td class="numero">{String(ordem.get(i.id) ?? "").padStart(3, "0")}</td>
                        <td>
                          <strong>{i.nome}</strong>
                        </td>
                        <td class="cpf">{formatarCpf(i.cpf)}</td>
                        {i.origem === "importada" ? (
                          <td colspan={2} class="suave">
                            Importado da lista do curso (só nome e CPF)
                          </td>
                        ) : contatoApagado(i) ? (
                          <td colspan={2} class="suave">
                            Dados de contato apagados (fim do prazo de guarda)
                          </td>
                        ) : (
                          <>
                            <td>
                              {i.escola}
                              <small>{i.funcao}</small>
                            </td>
                            <td>
                              {i.email}
                              <small>{formatarTelefone(i.whatsapp ?? "")}</small>
                            </td>
                          </>
                        )}
                        <td class="sem-quebra">{diaHora(i.criado_em)}</td>
                        {marcarAptos && (
                          <td class="centro">
                            <input type="hidden" name="ids" value={String(i.id)} />
                            <input
                              type="checkbox"
                              name="apto"
                              value={String(i.id)}
                              checked={s?.concluinte === 1}
                              aria-label={`${i.nome} está apto ao certificado`}
                            />
                          </td>
                        )}
                        <td class="sem-quebra">
                          {s?.codigo_validacao ? (
                            <a href={`/validar/${formatarCodigo(s.codigo_validacao)}`} target="_blank" rel="noopener">
                              <code>{formatarCodigo(s.codigo_validacao)}</code>
                            </a>
                          ) : s?.elegivel && curso.questionario && !s.respondeu ? (
                            <span class="suave">Aguarda questionário</span>
                          ) : s?.elegivel && !liberados ? (
                            <span class="suave">Emitido ao liberar</span>
                          ) : (
                            <span class="suave">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </form>
        )}
        <p class="cartao-rodape">
          Mostrando {inscricoes.length} de {plural(curso.total_inscritos, "inscrito", "inscritos")}
        </p>
      </section>

      <div class="lado-a-lado">
        <SecaoRelacoes curso={curso} relacoes={relacoes} estado={estado} />
        <SecaoCertificados curso={curso} situacoes={situacoes} pendencias={pendencias} />
      </div>
    </Layout>
  );
}
