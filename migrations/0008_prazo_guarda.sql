-- Prazo de guarda dos dados de contato (ver src/db/guarda.ts): 30 dias a
-- partir do fim do curso. Esta data, quando preenchida, substitui o fim do
-- curso na contagem (ex.: curso realizado antes do lançamento do site).
ALTER TABLE cursos ADD COLUMN guarda_desde TEXT;
