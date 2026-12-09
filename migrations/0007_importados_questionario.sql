-- Fase 6 (dez/2026): cursistas importados de planilha e questionário
-- obrigatório antes do certificado.
--
-- EXCEÇÃO à regra "só acréscimos", autorizada antes da primeira publicação:
-- quem vem de planilha (curso já realizado) tem só nome e CPF, e a tabela
-- inscricoes exigia e-mail, WhatsApp, escola, função e aceite da política.
-- O SQLite não altera NOT NULL/CHECK de uma coluna, então a tabela é
-- recriada com as mesmas colunas + "origem". Inscrições feitas pelo site
-- continuam obrigadas a ter todos os campos (CHECK no fim da tabela).
--
-- Apagar a tabela antiga dispararia o ON DELETE CASCADE de conclusoes e
-- avaliacoes e o RESTRICT de certificados; por isso as três são guardadas
-- antes e devolvidas depois, com os mesmos ids.

PRAGMA defer_foreign_keys = on;

CREATE TABLE _guarda_conclusoes AS SELECT * FROM conclusoes;
CREATE TABLE _guarda_avaliacoes AS SELECT * FROM avaliacoes;
CREATE TABLE _guarda_certificados AS SELECT * FROM certificados;
DELETE FROM certificados;
DELETE FROM conclusoes;
DELETE FROM avaliacoes;

CREATE TABLE inscricoes_nova (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  curso_id       INTEGER NOT NULL REFERENCES cursos (id) ON DELETE RESTRICT,
  nome           TEXT    NOT NULL,
  cpf            TEXT    NOT NULL CHECK (length(cpf) = 11 AND cpf NOT GLOB '*[^0-9]*'),
  email          TEXT,
  whatsapp       TEXT    CHECK (whatsapp IS NULL OR (length(whatsapp) BETWEEN 10 AND 11 AND whatsapp NOT GLOB '*[^0-9]*')),
  escola         TEXT,
  funcao         TEXT,
  -- Importados aceitam a política ao responder o questionário.
  aceite_lgpd_em TEXT,
  criado_em      TEXT    NOT NULL,
  -- 'site' = inscrição pelo formulário; 'importada' = lista enviada pelo cliente.
  origem         TEXT    NOT NULL DEFAULT 'site' CHECK (origem IN ('site', 'importada')),
  CHECK (origem = 'importada' OR (email IS NOT NULL AND whatsapp IS NOT NULL AND escola IS NOT NULL
                                  AND funcao IS NOT NULL AND aceite_lgpd_em IS NOT NULL)),
  -- Regra de negócio: um CPF só se inscreve uma vez por curso.
  UNIQUE (curso_id, cpf)
);

INSERT INTO inscricoes_nova (id, curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em, origem)
SELECT id, curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em, 'site' FROM inscricoes;

DROP TABLE inscricoes;
ALTER TABLE inscricoes_nova RENAME TO inscricoes;

INSERT INTO conclusoes SELECT * FROM _guarda_conclusoes;
INSERT INTO avaliacoes SELECT * FROM _guarda_avaliacoes;
INSERT INTO certificados SELECT * FROM _guarda_certificados;
DROP TABLE _guarda_conclusoes;
DROP TABLE _guarda_avaliacoes;
DROP TABLE _guarda_certificados;

-- Questionário que o cursista responde antes de baixar o certificado.
-- O conteúdo fica no código (src/questionarios.ts); aqui só o id.
-- NULL = curso sem questionário.
ALTER TABLE cursos ADD COLUMN questionario TEXT;
