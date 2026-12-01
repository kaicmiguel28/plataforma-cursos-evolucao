-- Etapa 2 (ajustes dez/2026): municípios como cadastro próprio e arquivos
-- (logo da prefeitura, assinatura do secretário). Só acréscimos.

-- Arquivos guardados no próprio D1 (ver src/lib/arquivos.ts para o porquê).
-- A chave é o SHA-256 do conteúdo + extensão: o mesmo arquivo enviado duas
-- vezes vira uma linha só. Arquivos nunca mudam nem são apagados, porque
-- certificados já emitidos podem apontar para eles.
CREATE TABLE arquivos (
  chave     TEXT    PRIMARY KEY
              CHECK (length(chave) BETWEEN 68 AND 69 AND chave GLOB '[0-9a-f]*.[a-z]*'),
  tipo      TEXT    NOT NULL CHECK (tipo IN ('image/png', 'image/jpeg')),
  tamanho   INTEGER NOT NULL CHECK (tamanho > 0 AND tamanho <= 1048576),
  dados     BLOB    NOT NULL,
  criado_em TEXT    NOT NULL
);

CREATE TRIGGER arquivos_sem_update
BEFORE UPDATE ON arquivos
BEGIN
  SELECT RAISE(ABORT, 'arquivo não pode ser alterado');
END;

CREATE TRIGGER arquivos_sem_delete
BEFORE DELETE ON arquivos
BEGIN
  SELECT RAISE(ABORT, 'arquivo não pode ser excluído');
END;

CREATE TABLE municipios (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  slug             TEXT    NOT NULL UNIQUE
                     CHECK (slug GLOB '[a-z0-9]*' AND slug NOT GLOB '*[^a-z0-9-]*'),
  nome             TEXT    NOT NULL,
  uf               TEXT    NOT NULL DEFAULT 'PB' CHECK (uf GLOB '[A-Z][A-Z]' AND length(uf) = 2),
  secretario_nome  TEXT,
  secretario_cargo TEXT    NOT NULL DEFAULT 'Secretário(a) Municipal de Educação',
  logo_chave       TEXT    REFERENCES arquivos (chave),
  assinatura_chave TEXT    REFERENCES arquivos (chave),
  criado_em        TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (nome, uf)
);

-- A coluna de texto cursos.municipio continua existindo (e é mantida em dia
-- pelo app) até tudo migrar; o nome exibido vem de municipios.
ALTER TABLE cursos ADD COLUMN municipio_id INTEGER REFERENCES municipios (id);

-- Migração dos dados: um município para cada texto distinto em cursos.
INSERT INTO municipios (slug, nome)
SELECT 'migracao-' || ROW_NUMBER() OVER (ORDER BY nome), nome
FROM (SELECT DISTINCT trim(municipio) AS nome FROM cursos WHERE trim(municipio) != '');

-- Slug a partir do nome, sem acentos nem pontuação ("Mãe d'Água" → mae-dagua).
-- Se sobrar algum caractere inesperado, usa municipio-<id>; se dois nomes
-- gerarem o mesmo slug, acrescenta -<id>.
CREATE TABLE _migracao_slugs (id INTEGER PRIMARY KEY, base TEXT NOT NULL);
INSERT INTO _migracao_slugs (id, base)
SELECT id, trim(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(trim(nome)), 'á', 'a'), 'à', 'a'), 'â', 'a'), 'ã', 'a'), 'ä', 'a'), 'Á', 'a'), 'À', 'a'), 'Â', 'a'), 'Ã', 'a'), 'Ä', 'a'), 'é', 'e'), 'è', 'e'), 'ê', 'e'), 'ë', 'e'), 'É', 'e'), 'È', 'e'), 'Ê', 'e'), 'Ë', 'e'), 'í', 'i'), 'ì', 'i'), 'î', 'i'), 'ï', 'i'), 'Í', 'i'), 'Ì', 'i'), 'Î', 'i'), 'Ï', 'i'), 'ó', 'o'), 'ò', 'o'), 'ô', 'o'), 'õ', 'o'), 'ö', 'o'), 'Ó', 'o'), 'Ò', 'o'), 'Ô', 'o'), 'Õ', 'o'), 'Ö', 'o'), 'ú', 'u'), 'ù', 'u'), 'û', 'u'), 'ü', 'u'), 'Ú', 'u'), 'Ù', 'u'), 'Û', 'u'), 'Ü', 'u'), 'ç', 'c'), 'Ç', 'c'), 'ñ', 'n'), 'Ñ', 'n'), '''', ''), '’', ''), '.', ''), ',', ''), '(', ''), ')', ''), ' ', '-'), '--', '-'), '--', '-'), '-') FROM municipios;
UPDATE _migracao_slugs SET base = 'municipio-' || id
WHERE base = '' OR base GLOB '*[^a-z0-9-]*' OR base NOT GLOB '[a-z0-9]*';
UPDATE municipios SET slug = (
  SELECT CASE WHEN (SELECT COUNT(*) FROM _migracao_slugs s2 WHERE s2.base = s.base) > 1
              THEN s.base || '-' || s.id ELSE s.base END
  FROM _migracao_slugs s WHERE s.id = municipios.id
);
DROP TABLE _migracao_slugs;

UPDATE cursos SET municipio_id = (SELECT m.id FROM municipios m WHERE m.nome = trim(cursos.municipio));
