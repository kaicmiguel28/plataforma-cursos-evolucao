-- Fase 1: cursos e inscrições.
-- As tabelas avaliacoes, conclusoes, certificados e relacoes entram em
-- migrations próprias nas fases 2 a 4.
--
-- Convenções:
--   * Data/hora (instantes) em ISO 8601 UTC com milissegundos, ex.:
--     2027-01-10T03:00:00.000Z. O formato fixo permite comparar como texto.
--   * Datas do calendário (início/fim do curso) em YYYY-MM-DD, horário local.
--   * CPF e WhatsApp guardados só com dígitos.

CREATE TABLE cursos (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  slug               TEXT    NOT NULL UNIQUE
                       CHECK (slug GLOB '[a-z0-9]*' AND slug NOT GLOB '*[^a-z0-9-]*'),
  titulo             TEXT    NOT NULL,
  descricao          TEXT    NOT NULL DEFAULT '',
  programacao        TEXT    NOT NULL DEFAULT '',  -- um item por linha
  carga_horaria      INTEGER NOT NULL CHECK (carga_horaria > 0),
  municipio          TEXT    NOT NULL,
  inicio_inscricoes  TEXT    NOT NULL,
  fim_inscricoes     TEXT    NOT NULL,
  data_inicio_curso  TEXT,
  data_fim_curso     TEXT,
  vagas              INTEGER CHECK (vagas IS NULL OR vagas > 0),
  regra_certificado  TEXT    NOT NULL DEFAULT 'todos_inscritos'
                       CHECK (regra_certificado IN ('todos_inscritos', 'avaliacao_respondida', 'concluinte_marcado')),
  tipo_avaliacao     TEXT    CHECK (tipo_avaliacao IS NULL OR tipo_avaliacao IN ('online', 'papel')),
  modelo_certificado TEXT,
  ativo              INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  criado_em          TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  CHECK (fim_inscricoes > inicio_inscricoes),
  CHECK (data_inicio_curso IS NULL OR data_fim_curso IS NULL OR data_fim_curso >= data_inicio_curso)
);

CREATE TABLE inscricoes (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  curso_id       INTEGER NOT NULL REFERENCES cursos (id) ON DELETE RESTRICT,
  nome           TEXT    NOT NULL,
  cpf            TEXT    NOT NULL CHECK (length(cpf) = 11 AND cpf NOT GLOB '*[^0-9]*'),
  email          TEXT    NOT NULL,
  whatsapp       TEXT    NOT NULL CHECK (length(whatsapp) BETWEEN 10 AND 11 AND whatsapp NOT GLOB '*[^0-9]*'),
  escola         TEXT    NOT NULL,
  funcao         TEXT    NOT NULL,
  aceite_lgpd_em TEXT    NOT NULL,
  criado_em      TEXT    NOT NULL,
  -- Regra de negócio: um CPF só se inscreve uma vez por curso.
  UNIQUE (curso_id, cpf)
);
