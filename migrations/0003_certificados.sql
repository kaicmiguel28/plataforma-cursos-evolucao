-- Fase 3: certificados.

-- Certificados só ficam disponíveis depois que o admin libera o curso.
-- NULL = não liberado.
ALTER TABLE cursos ADD COLUMN certificados_liberados_em TEXT;

-- Regra "concluinte_marcado": o admin marca quem concluiu.
CREATE TABLE conclusoes (
  inscricao_id INTEGER PRIMARY KEY REFERENCES inscricoes (id) ON DELETE CASCADE,
  concluinte   INTEGER NOT NULL CHECK (concluinte IN (0, 1)),
  marcado_em   TEXT    NOT NULL
);

-- Regra "avaliacao_respondida". A interface de avaliação (online ou
-- lançamento de notas em papel) vem na Fase 4; a tabela já existe para a
-- regra funcionar. A nota NUNCA aparece no certificado.
CREATE TABLE avaliacoes (
  inscricao_id  INTEGER PRIMARY KEY REFERENCES inscricoes (id) ON DELETE CASCADE,
  nota          REAL    CHECK (nota IS NULL OR nota >= 0),
  respondida_em TEXT,
  respostas     TEXT    CHECK (respostas IS NULL OR json_valid(respostas))
);

-- Um certificado por inscrição. Os dados impressos ficam congelados no
-- momento da emissão: o PDF e a página de validação mostram sempre o mesmo,
-- mesmo que o curso seja editado depois.
CREATE TABLE certificados (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  inscricao_id      INTEGER NOT NULL UNIQUE REFERENCES inscricoes (id) ON DELETE RESTRICT,
  -- 12 caracteres do alfabeto Crockford base32 (60 bits aleatórios),
  -- guardado sem hífens; exibido como XXXX-XXXX-XXXX.
  codigo_validacao  TEXT    NOT NULL UNIQUE
                      CHECK (length(codigo_validacao) = 12 AND codigo_validacao NOT GLOB '*[^0-9A-HJKMNP-TV-Z]*'),
  emitido_em        TEXT    NOT NULL,
  nome              TEXT    NOT NULL,
  cpf               TEXT    NOT NULL,
  curso_titulo      TEXT    NOT NULL,
  carga_horaria     INTEGER NOT NULL,
  municipio         TEXT    NOT NULL,
  data_inicio_curso TEXT,
  data_fim_curso    TEXT
);
