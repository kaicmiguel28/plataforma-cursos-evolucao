import type { CursoComTotal } from "../../db/cursos";
import { estadoInscricoes } from "../../db/cursos";
import type { RelacaoResumo } from "../../db/relacoes";
import { formatarCpf } from "../../lib/cpf";
import { formatarDataHora } from "../../lib/datas";
import type { Inscricao } from "../../tipos";
import { Layout } from "../Layout";

type Props = {
  curso: CursoComTotal;
  inscricoes: Inscricao[];
  /** Posição de cada inscrição na ordem de chegada (1, 2, 3...). */
  ordem: Map<number, number>;
  busca: string;
  relacoes: RelacaoResumo[];
  agora: string;
  aviso?: string;
};

function formatarTelefone(d: string): string {
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

export function PaginaInscritos({ curso, inscricoes, ordem, busca, relacoes, agora, aviso }: Props) {
  const estado = estadoInscricoes(curso, agora);
  const base = `/admin/cursos/${curso.id}`;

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

      <section id="relacoes" class="cartao">
        <h2>Relação oficial</h2>
        <p class="dica">
          A relação congela a lista de inscritos no momento da geração (com data, hora e total). Depois de gerada,
          ela não muda, mesmo que o curso seja editado ou cheguem novas inscrições.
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

        <form method="post" action={`${base}/relacoes`} class="gerar-relacao">
          {(estado === "abertas" || estado === "em_breve") && (
            <p class="alerta">
              Atenção: as inscrições ainda não terminaram. Uma relação gerada agora não incluirá quem se inscrever
              depois.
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

      <section class="cartao">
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
                </tr>
              </thead>
              <tbody>
                {inscricoes.map((i) => (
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </Layout>
  );
}
