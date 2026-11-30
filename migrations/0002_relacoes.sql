-- Fase 2: relação oficial de inscritos (base de pagamento pelo município).
--
-- Cada relação é um retrato congelado: o snapshot guarda os dados do curso e
-- dos inscritos no momento da geração. Editar o curso ou receber novas
-- inscrições depois NÃO altera relações já geradas. Os triggers abaixo
-- impedem UPDATE e DELETE no próprio banco.

CREATE TABLE relacoes (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  curso_id        INTEGER NOT NULL REFERENCES cursos (id) ON DELETE RESTRICT,
  numero          INTEGER NOT NULL CHECK (numero > 0),   -- sequencial por curso
  gerada_em       TEXT    NOT NULL,                       -- ISO 8601 UTC
  total_inscritos INTEGER NOT NULL CHECK (total_inscritos >= 0),
  snapshot        TEXT    NOT NULL CHECK (json_valid(snapshot)),
  hash_sha256     TEXT    NOT NULL CHECK (length(hash_sha256) = 64), -- do snapshot, para conferência
  UNIQUE (curso_id, numero)
);

CREATE TRIGGER relacoes_sem_update
BEFORE UPDATE ON relacoes
BEGIN
  SELECT RAISE(ABORT, 'relação congelada não pode ser alterada');
END;

CREATE TRIGGER relacoes_sem_delete
BEFORE DELETE ON relacoes
BEGIN
  SELECT RAISE(ABORT, 'relação congelada não pode ser excluída');
END;
