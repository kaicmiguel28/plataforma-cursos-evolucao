import type { SituacaoCertificado } from "../../db/certificados";
import type { CursoComTotal } from "../../db/cursos";
import { estadoInscricoes } from "../../db/cursos";
import type { RelacaoResumo } from "../../db/relacoes";
import { formatarCodigo } from "../../lib/codigo";
import { formatarCpf } from "../../lib/cpf";
import { formatarDataHora } from "../../lib/datas";
import { ROTULOS_REGRA, type Inscricao } from "../../tipos";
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

function SecaoCertificados({ curso, situacoes }: { curso: CursoComTotal; situacoes: Map<number, SituacaoCertificado> }) {
  const todas = [...situacoes.values()];
  const elegiveis = todas.filter((s) => s.elegivel).length;
  const emitidos = todas.filter((s) => s.codigo_validacao).length;
  const base = `/admin/cursos/${curso.id}/certificados`;

  return (
    <section id="certificados" class="cartao">
      <h2>Certificados</h2>
      <p>
        Regra deste curso: <strong>{ROTULOS_REGRA[curso.regra_certificado]}</strong> (altere em{" "}
        <a href={`/admin/cursos/${curso.id}/editar`}>Editar curso</a>).
        <br />
        {elegiveis} {elegiveis === 1 ? "inscrito cumpre" : "inscritos cumprem"} a regra · {emitidos}{" "}
        {emitidos === 1 ? "certificado emitido" : "certificados emitidos"}.
      </p>
      {curso.regra_certificado === "avaliacao_respondida" && (
        <p class="alerta">
          A avaliação ainda não está disponível no sistema (Fase 4). Até lá, nenhum inscrito cumpre esta regra.
        </p>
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
            Ao liberar, o sistema emite os certificados de quem cumpre a regra e o download passa a aparecer na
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
  const marcarConcluintes = curso.regra_certificado === "concluinte_marcado";

  return (
    <Layout titulo={`Inscritos — ${curso.titulo}`} admin>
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

        {inscricoes.length === 0 ? (
          <p>{busca ? "Nenhum inscrito encontrado." : "Nenhuma inscrição ainda."}</p>
        ) : (
          <form method="post" action={`${base}/conclusoes`}>
            {/* Só as inscrições visíveis são atualizadas (a busca não desmarca as demais). */}
            <input type="hidden" name="busca" value={busca} />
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
                    {marcarConcluintes && <th>Concluinte</th>}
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
                        {marcarConcluintes && (
                          <td class="centro">
                            <input type="hidden" name="ids" value={String(i.id)} />
                            <input
                              type="checkbox"
                              name="concluinte"
                              value={String(i.id)}
                              checked={s?.concluinte === 1}
                              aria-label={`${i.nome} concluiu o curso`}
                            />
                          </td>
                        )}
                        <td class="sem-quebra">
                          {s?.codigo_validacao ? (
                            <a href={`/validar/${formatarCodigo(s.codigo_validacao)}`} target="_blank" rel="noopener">
                              <code>{formatarCodigo(s.codigo_validacao)}</code>
                            </a>
                          ) : s?.elegivel ? (
                            <small>Cumpre a regra</small>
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
            {marcarConcluintes && (
              <p>
                <button type="submit" class="botao">
                  Salvar concluintes
                </button>
              </p>
            )}
          </form>
        )}
      </section>
    </Layout>
  );
}
