import type { SituacaoCertificado } from "../../db/certificados";
import type { CursoComTotal } from "../../db/cursos";
import { estadoInscricoes } from "../../db/cursos";
import type { RelacaoResumo } from "../../db/relacoes";
import { formatarCodigo } from "../../lib/codigo";
import { formatarCpf } from "../../lib/cpf";
import { formatarDataHora } from "../../lib/datas";
import { REGRA_PADRAO, ROTULOS_REGRA, type Inscricao } from "../../tipos";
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
};

function formatarTelefone(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

function SecaoRelacoes({ curso, relacoes, estado }: { curso: CursoComTotal; relacoes: RelacaoResumo[]; estado: string }) {
  return (
    <section id="relacoes" class="cartao">
      <h2>Relação oficial</h2>
      <p class="dica">
        A relação congela a lista de inscritos no momento da geração (com data, hora e total). Depois de gerada, ela
        não muda, mesmo que o curso seja editado ou cheguem novas inscrições.
      </p>

      {relacoes.length > 0 && (
        <div class="tabela-rolagem">
          <table class="tabela">
            <thead>
              <tr>
                <th>Nº</th>
                <th>Gerada em</th>
                <th>Inscritos</th>
                <th>Código de conferência</th>
                <th>Arquivos</th>
              </tr>
            </thead>
            <tbody>
              {relacoes.map((r) => (
                <tr>
                  <td>{r.numero}</td>
                  <td>{formatarDataHora(r.gerada_em)}</td>
                  <td>{r.total_inscritos}</td>
                  <td>
                    <code>{r.hash_sha256.slice(0, 16).toUpperCase()}</code>
                  </td>
                  <td class="acoes">
                    <a href={`/admin/relacoes/${r.id}/pdf`}>PDF</a>
                    <a href={`/admin/relacoes/${r.id}/xlsx`}>Planilha (XLSX)</a>
                    <a href={`/admin/relacoes/${r.id}/csv`}>CSV</a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <form method="post" action={`/admin/cursos/${curso.id}/relacoes`} class="acao-confirmada">
        {(estado === "abertas" || estado === "em_breve") && (
          <p class="alerta">
            Atenção: as inscrições ainda não terminaram. Uma relação gerada agora não incluirá quem se inscrever depois.
          </p>
        )}
        <label class="campo-check">
          <input type="checkbox" name="confirmar" value="sim" required /> Confirmo a geração da relação nº{" "}
          {(relacoes[0]?.numero ?? 0) + 1} com {curso.total_inscritos}{" "}
          {curso.total_inscritos === 1 ? "inscrito" : "inscritos"}.
        </label>
        <button type="submit" class="botao">
          Gerar relação oficial
        </button>
      </form>
    </section>
  );
}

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

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** "32 inscritos · 25 aptos · 3 certificados emitidos" */
export function textoContador(t: ReturnType<typeof contarCertificados>, regraAptos: boolean): string {
  const partes = [plural(t.inscritos, "inscrito", "inscritos")];
  if (regraAptos) partes.push(plural(t.aptos, "apto", "aptos"));
  partes.push(plural(t.emitidos, "certificado emitido", "certificados emitidos"));
  return partes.join(" · ");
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

function SecaoCertificados({ curso, situacoes }: { curso: CursoComTotal; situacoes: Map<number, SituacaoCertificado> }) {
  const t = contarCertificados(situacoes);
  const regraAptos = curso.regra_certificado === REGRA_PADRAO;
  const base = `/admin/cursos/${curso.id}/certificados`;

  return (
    <section id="certificados" class="cartao">
      <h2>Certificados</h2>
      {regraAptos ? (
        <p>
          Recebe certificado quem for marcado como <strong>apto</strong> na lista de inscritos abaixo.
          <br />
          {plural(t.aptos, "apto", "aptos")} ·{" "}
          {plural(t.emitidos, "certificado emitido", "certificados emitidos")}.
        </p>
      ) : (
        <>
          <p>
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
            certificado na página do curso informando o CPF.
          </p>
          <form method="post" action={`${base}/suspender`} class="acao-confirmada">
            <label class="campo-check">
              <input type="checkbox" name="confirmar" value="sim" required /> Suspender os downloads (os
              certificados já emitidos continuam válidos na página de validação).
            </label>
            <button type="submit" class="botao botao-secundario">
              Suspender downloads
            </button>
          </form>
        </>
      ) : (
        <form method="post" action={`${base}/liberar`} class="acao-confirmada">
          <p class="dica">
            Ao liberar, o sistema emite os certificados de quem está apto e o download passa a aparecer na
            página pública do curso. Os dados impressos (nome, curso, carga horária, período) ficam congelados na
            emissão — confira-os antes.
          </p>
          <label class="campo-check">
            <input type="checkbox" name="confirmar" value="sim" required /> Confirmo a liberação dos certificados.
          </label>
          <button type="submit" class="botao">
            Liberar certificados
          </button>
        </form>
      )}
    </section>
  );
}

export function PaginaInscritos({ curso, inscricoes, ordem, busca, relacoes, situacoes, agora, aviso }: Props) {
  const estado = estadoInscricoes(curso, agora);
  const base = `/admin/cursos/${curso.id}`;
  const marcarAptos = curso.regra_certificado === REGRA_PADRAO;
  const totais = contarCertificados(situacoes);
  const liberados = curso.certificados_liberados_em !== null;

  return (
    <Layout titulo={`Inscritos — ${curso.titulo}`} admin scripts={marcarAptos ? ["/js/aptos.js"] : undefined}>
      <p>
        <a href="/admin">← Voltar para cursos</a>
      </p>
      <h1>{curso.titulo}</h1>
      <p class="subtitulo">
        {curso.municipio} · {curso.total_inscritos} {curso.total_inscritos === 1 ? "inscrito" : "inscritos"}
        {curso.vagas !== null && ` de ${curso.vagas} vagas`} · inscrições{" "}
        {estado === "abertas" || estado === "esgotadas"
          ? `até ${formatarDataHora(curso.fim_inscricoes)}`
          : estado === "em_breve"
            ? `a partir de ${formatarDataHora(curso.inicio_inscricoes)}`
            : `encerradas em ${formatarDataHora(curso.fim_inscricoes)}`}
      </p>

      {aviso && (
        <p class="alerta alerta-ok" role="status">
          {aviso}
        </p>
      )}

      <SecaoRelacoes curso={curso} relacoes={relacoes} estado={estado} />
      <SecaoCertificados curso={curso} situacoes={situacoes} />

      <section id="inscritos" class="cartao">
        <h2>Inscritos</h2>
        <p class="contador" id="contador">
          {textoContador(totais, marcarAptos)}
        </p>
        <form method="get" action={`${base}/inscritos`} class="busca" role="search">
          <label for="q" class="visualmente-oculto">
            Buscar inscrito
          </label>
          <input id="q" name="q" type="search" value={busca} placeholder="Nome, CPF, escola, e-mail..." />
          <button type="submit" class="botao botao-secundario">
            Buscar
          </button>
          {busca && <a href={`${base}/inscritos`}>Limpar</a>}
        </form>

        {busca && (
          <p>
            {inscricoes.length} {inscricoes.length === 1 ? "resultado" : "resultados"} para “{busca}”.
          </p>
        )}

        {!marcarAptos && <AvisoRegraAntiga curso={curso} />}

        {inscricoes.length === 0 ? (
          <p>{busca ? "Nenhum inscrito encontrado." : "Nenhuma inscrição ainda."}</p>
        ) : (
          <form method="post" action={`${base}/aptos`} class="form-aptos">
            {/* Só as inscrições visíveis são atualizadas (a busca não desmarca as demais). */}
            <input type="hidden" name="busca" value={busca} />
            {marcarAptos && (
              // Botões de marcar/desmarcar dependem de JS (public/js/aptos.js), que os revela.
              <div class="acoes-aptos" hidden>
                <button type="button" class="botao botao-secundario" data-aptos="marcar">
                  Marcar todos
                </button>
                <button type="button" class="botao botao-secundario" data-aptos="desmarcar">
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
            )}
            <div class="tabela-rolagem">
              <table class="tabela">
                <thead>
                  <tr>
                    <th>Nº</th>
                    <th>Nome</th>
                    <th>CPF</th>
                    <th>Contato</th>
                    <th>Escola</th>
                    <th>Função</th>
                    <th>Inscrição</th>
                    {marcarAptos && <th>Apto ao certificado</th>}
                    <th>Certificado</th>
                  </tr>
                </thead>
                <tbody>
                  {inscricoes.map((i) => {
                    const s = situacoes.get(i.id);
                    return (
                      <tr>
                        <td>{ordem.get(i.id)}</td>
                        <td>{i.nome}</td>
                        <td class="sem-quebra">{formatarCpf(i.cpf)}</td>
                        <td>
                          <small>
                            {i.email}
                            <br />
                            {formatarTelefone(i.whatsapp)}
                          </small>
                        </td>
                        <td>{i.escola}</td>
                        <td>{i.funcao}</td>
                        <td>
                          <small>{formatarDataHora(i.criado_em)}</small>
                        </td>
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
                          ) : s?.elegivel && !liberados ? (
                            <small>Emitido ao liberar</small>
                          ) : (
                            <small class="suave">—</small>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {marcarAptos && (
              <p class="salvar-aptos">
                <button type="submit" class="botao">
                  Salvar aptos
                </button>
                <span class="nao-salvo" role="status" aria-live="polite"></span>
              </p>
            )}
          </form>
        )}
      </section>
    </Layout>
  );
}
