-- Etapa 3 (ajustes dez/2026): dados do curso para o certificado. Só acréscimos.

-- Programação em módulos (antes: texto livre, um item por linha).
-- carga_horaria NULL só existe em módulos migrados: o formulário exige
-- preencher ao editar o curso.
CREATE TABLE modulos (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  curso_id      INTEGER NOT NULL REFERENCES cursos (id) ON DELETE CASCADE,
  ordem         INTEGER NOT NULL CHECK (ordem > 0),
  tema          TEXT    NOT NULL CHECK (length(trim(tema)) > 0),
  carga_horaria INTEGER CHECK (carga_horaria IS NULL OR carga_horaria > 0),
  UNIQUE (curso_id, ordem)
);

-- 2º parágrafo do certificado (modalidade, base legal etc.), até ~500 caracteres.
ALTER TABLE cursos ADD COLUMN texto_certificado TEXT;

-- Capa do curso (tabela arquivos, Etapa 2). NULL = foto padrão.
ALTER TABLE cursos ADD COLUMN capa_chave TEXT REFERENCES arquivos (chave);

-- Cópia congelada, na emissão, de tudo o que o certificado imprime além do
-- que já era guardado. Certificados emitidos antes ficam com NULL.
ALTER TABLE certificados ADD COLUMN modulos TEXT CHECK (modulos IS NULL OR json_valid(modulos));
ALTER TABLE certificados ADD COLUMN texto_complementar TEXT;
ALTER TABLE certificados ADD COLUMN municipio_uf TEXT;
ALTER TABLE certificados ADD COLUMN secretario_nome TEXT;
ALTER TABLE certificados ADD COLUMN secretario_cargo TEXT;
ALTER TABLE certificados ADD COLUMN logo_municipio_chave TEXT;
ALTER TABLE certificados ADD COLUMN assinatura_secretario_chave TEXT;
ALTER TABLE certificados ADD COLUMN evolucao_assinante_nome TEXT;
ALTER TABLE certificados ADD COLUMN evolucao_assinante_cargo TEXT;

-- Migração: cada linha não vazia da programação antiga vira um módulo,
-- na mesma ordem, sem carga horária. A coluna programacao continua no banco.
INSERT INTO modulos (curso_id, ordem, tema)
WITH RECURSIVE partes (curso_id, n, linha, resto) AS (
  SELECT id, 0, '', replace(programacao, char(13), '') || char(10)
  FROM cursos WHERE trim(programacao) != ''
  UNION ALL
  SELECT curso_id, n + 1,
         substr(resto, 1, instr(resto, char(10)) - 1),
         substr(resto, instr(resto, char(10)) + 1)
  FROM partes WHERE resto != ''
)
SELECT curso_id, ROW_NUMBER() OVER (PARTITION BY curso_id ORDER BY n), trim(linha)
FROM partes
WHERE n > 0 AND trim(linha) != '';
