import { estadoInscricoes, type CursoComTotal } from "../../db/cursos";
import { dataLocal, formatarData, formatarDiaMes } from "../../lib/datas";
import { removerAcentos } from "../../lib/texto";
import type { Municipio } from "../../tipos";
import { Layout } from "../Layout";

export type CursoPainel = CursoComTotal & { total_relacoes: number };

/** Situação do curso como o painel mostra (inclui "relação pendente"). */
export type SituacaoPainel = "abertas" | "esgotadas" | "em_breve" | "encerradas" | "pendente" | "inativo";

export function situacaoPainel(c: CursoPainel, agora: string): SituacaoPainel {
  if (!c.ativo) return "inativo";
  const e = estadoInscricoes(c, agora);
  if (e === "encerradas") return c.total_relacoes === 0 ? "pendente" : "encerradas";
  return e;
}

const ROTULO: Record<SituacaoPainel, string> = {
  abertas: "Abertas",
  esgotadas: "Esgotadas",
  em_breve: "Em breve",
  encerradas: "Encerradas",
  pendente: "Encerradas · gerar relação",
  inativo: "Inativo",
};

/** Filtros da lista (vêm da URL: ?q=&municipio=&situacao=). */
export type Filtros = { q: string; municipio: string; situacao: string };

export const SITUACOES_FILTRO = [
  { valor: "", rotulo: "Todos" },
  { valor: "abertas", rotulo: "Abertas" },
  { valor: "em_breve", rotulo: "Em breve" },
  { valor: "encerradas", rotulo: "Encerradas" },
  { valor: "inativos", rotulo: "Inativos" },
] as const;

/**
 * Aplica busca, município e situação (filtro em memória: poucos cursos).
 * A busca ignora acentos e exige cada palavra digitada, em qualquer ordem.
 */
export function filtrarCursos(cursos: CursoPainel[], f: Filtros, agora: string): CursoPainel[] {
  const palavras = removerAcentos(f.q).toLowerCase().split(/\s+/).filter(Boolean);
  return cursos.filter((c) => {
    const alvo = removerAcentos(`${c.titulo} ${c.slug}`).toLowerCase();
    if (!palavras.every((p) => alvo.includes(p))) return false;
    if (f.municipio && c.municipio_slug !== f.municipio) return false;
    const s = situacaoPainel(c, agora);
    switch (f.situacao) {
      case "abertas":
        return s === "abertas" || s === "esgotadas";
      case "em_breve":
        return s === "em_breve";
      case "encerradas":
        return s === "encerradas" || s === "pendente";
      case "inativos":
        return s === "inativo";
      default:
        return true;
    }
  });
}

/** Números do topo (sempre sobre todos os cursos, sem filtro). */
export function resumoCursos(cursos: CursoPainel[], agora: string) {
  const abertos = cursos.filter((c) => ["abertas", "esgotadas"].includes(situacaoPainel(c, agora)));
  return {
    abertos: abertos.length,
    inscritosAbertos: abertos.reduce((t, c) => t + c.total_inscritos, 0),
    relacaoPendente: cursos.filter((c) => situacaoPainel(c, agora) === "pendente").length,
  };
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Monta a URL da lista preservando os outros filtros. */
function urlFiltros(f: Filtros, mudanca: Partial<Filtros>): string {
  const p = new URLSearchParams();
  const final = { ...f, ...mudanca };
  if (final.q) p.set("q", final.q);
  if (final.municipio) p.set("municipio", final.municipio);
  if (final.situacao) p.set("situacao", final.situacao);
  const qs = p.toString();
  return qs ? `/admin?${qs}` : "/admin";
}

function PeriodoInscricoes({ c, s }: { c: CursoPainel; s: SituacaoPainel }) {
  if (s === "em_breve") {
    return (
      <>
        abre em <strong>{formatarData(dataLocal(c.inicio_inscricoes))}</strong>
      </>
    );
  }
  if (s === "encerradas" || s === "pendente") {
    return (
      <>
        encerrou em <strong>{formatarData(dataLocal(c.fim_inscricoes))}</strong>
      </>
    );
  }
  return (
    <>
      {formatarDiaMes(c.inicio_inscricoes)} a <strong>{formatarData(dataLocal(c.fim_inscricoes))}</strong>
    </>
  );
}

function Inscritos({ c }: { c: CursoPainel }) {
  if (c.vagas === null) return <strong>{c.total_inscritos}</strong>;
  const lotado = c.total_inscritos >= c.vagas;
  return (
    <div class="vagas">
      <strong>{c.total_inscritos}</strong>{" "}
      <span class="suave">
        / {c.vagas}
        {lotado && " · lotado"}
      </span>
      <meter min={0} max={c.vagas} value={c.total_inscritos} aria-label={`${c.total_inscritos} de ${c.vagas} vagas`}>
        {c.total_inscritos} de {c.vagas}
      </meter>
    </div>
  );
}

type Props = {
  cursos: CursoPainel[];
  resumo: ReturnType<typeof resumoCursos>;
  municipios: Municipio[];
  filtros: Filtros;
  /** Total de cursos cadastrados (para "Mostrando X de N"). */
  total: number;
  agora: string;
  aviso?: string;
};

export function ListaCursos({ cursos, resumo, municipios, filtros, total, agora, aviso }: Props) {
  const filtrando = !!(filtros.q || filtros.municipio || filtros.situacao);
  return (
    <Layout titulo="Cursos" secao="cursos">
      <div class="cabecalho-acoes">
        <h1>Cursos</h1>
        <a href="/admin/cursos/novo" class="botao">
          <span aria-hidden="true">+</span> Novo curso
        </a>
      </div>

      {aviso && (
        <p class="alerta alerta-ok" role="status">
          {aviso}
        </p>
      )}

      <dl class="resumo">
        <div>
          <dt>Inscrições abertas</dt>
          <dd class="verde">{plural(resumo.abertos, "curso", "cursos")}</dd>
        </div>
        <div>
          <dt>Inscritos nos cursos abertos</dt>
          <dd>{resumo.inscritosAbertos}</dd>
        </div>
        <div>
          <dt>Relação pendente</dt>
          <dd class={resumo.relacaoPendente ? "laranja" : undefined}>
            {plural(resumo.relacaoPendente, "curso", "cursos")}
          </dd>
        </div>
      </dl>

      <section class="cartao cartao-tabela" aria-label="Lista de cursos">
        <div class="cartao-cabeca">
          <form method="get" action="/admin" class="filtros" role="search">
            <label class="campo-busca">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
              <span class="visualmente-oculto">Buscar curso</span>
              <input type="search" name="q" value={filtros.q} placeholder="Buscar curso" />
            </label>
            <label class="filtro-select">
              <span>Município</span>
              <select name="municipio">
                <option value="" selected={!filtros.municipio}>
                  Todos
                </option>
                {municipios.map((m) => (
                  <option value={m.slug} selected={filtros.municipio === m.slug}>
                    {m.nome}
                  </option>
                ))}
              </select>
            </label>
            {filtros.situacao && <input type="hidden" name="situacao" value={filtros.situacao} />}
            <button type="submit" class="botao botao-secundario">
              Filtrar
            </button>
          </form>
          <nav class="chips" aria-label="Situação">
            {SITUACOES_FILTRO.map((s) => (
              <a
                href={urlFiltros(filtros, { situacao: s.valor })}
                class="chip"
                aria-current={filtros.situacao === s.valor ? "true" : undefined}
              >
                {s.rotulo}
              </a>
            ))}
          </nav>
        </div>

        {cursos.length === 0 ? (
          <p class="vazio">
            {filtrando ? "Nenhum curso com esses filtros. " : "Nenhum curso cadastrado. "}
            {filtrando && <a href="/admin">Limpar filtros</a>}
          </p>
        ) : (
          <div class="tabela-rolagem">
            <table class="tabela tabela-cursos">
              <thead>
                <tr>
                  <th>Curso</th>
                  <th>Município</th>
                  <th>Inscrições</th>
                  <th>Situação</th>
                  <th>Inscritos</th>
                  <th>
                    <span class="visualmente-oculto">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {cursos.map((c) => {
                  const s = situacaoPainel(c, agora);
                  return (
                    <tr>
                      <td>
                        <strong>{c.titulo}</strong>
                        <small>/curso/{c.slug}</small>
                      </td>
                      <td>{c.municipio}</td>
                      <td>
                        <PeriodoInscricoes c={c} s={s} />
                      </td>
                      <td>
                        <span class={`pilula situacao-${s}`}>{ROTULO[s]}</span>
                      </td>
                      <td>
                        <Inscritos c={c} />
                      </td>
                      <td class="acoes">
                        <a href={`/admin/cursos/${c.id}/inscritos`} class="botao botao-secundario botao-pequeno">
                          Inscritos
                        </a>
                        <a href={`/admin/cursos/${c.id}/editar`}>Editar</a>
                        {c.ativo ? (
                          <a href={`/curso/${c.slug}`} target="_blank" rel="noopener" class="link-externo">
                            Ver página
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p class="cartao-rodape">
          Mostrando {cursos.length} de {plural(total, "curso", "cursos")}
          {filtrando && (
            <>
              {" "}
              · <a href="/admin">limpar filtros</a>
            </>
          )}
        </p>
      </section>
    </Layout>
  );
}
