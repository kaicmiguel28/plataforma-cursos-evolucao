-- Dados de exemplo para desenvolvimento local (NÃO usar em produção).
-- Datas relativas a "agora" para que sempre haja um curso de cada estado.

DELETE FROM certificados;
DELETE FROM conclusoes;
DELETE FROM avaliacoes;
DELETE FROM inscricoes;
DELETE FROM modulos;
DELETE FROM cursos;
DELETE FROM municipios;
DELETE FROM configuracoes;
DELETE FROM sqlite_sequence WHERE name IN ('cursos', 'inscricoes', 'municipios', 'certificados');

INSERT INTO municipios (slug, nome, uf, secretario_nome) VALUES
  ('gurjao', 'Gurjão', 'PB', 'Maria Exemplo da Silva'),
  ('mae-dagua', 'Mãe d''Água', 'PB', NULL);

INSERT INTO cursos (slug, titulo, descricao, programacao, carga_horaria, municipio,
                    inicio_inscricoes, fim_inscricoes, data_inicio_curso, data_fim_curso,
                    vagas, regra_certificado, tipo_avaliacao, ativo)
VALUES
  ('formacao-alfabetizacao',
   'Formação em Alfabetização e Letramento',
   'Curso de formação continuada para professores e coordenadores da educação infantil e dos anos iniciais.' || char(10) ||
   'Ao final, os cursistas que cumprirem os requisitos recebem certificado com código de validação.',
   'Módulo 1 — Fundamentos da alfabetização' || char(10) ||
   'Módulo 2 — Consciência fonológica na prática' || char(10) ||
   'Módulo 3 — Leitura e produção de textos' || char(10) ||
   'Módulo 4 — Avaliação da aprendizagem',
   40, 'Gurjão',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'),
   date('now', '+35 days'), date('now', '+65 days'),
   NULL, 'concluinte_marcado', NULL, 1),

  ('gestao-escolar',
   'Gestão Escolar Democrática',
   'Formação para gestores escolares.',
   'Módulo 1 — Projeto político-pedagógico' || char(10) || 'Módulo 2 — Conselho escolar',
   20, 'Mãe d''Água',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+10 days'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+40 days'),
   NULL, NULL,
   50, 'concluinte_marcado', NULL, 1),

  ('educacao-inclusiva',
   'Educação Inclusiva',
   'Inscrições já encerradas (exemplo).',
   '',
   30, 'Gurjão',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-40 days'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 days'),
   date('now', '-5 days'), date('now', '+20 days'),
   -- Regra antiga de propósito: exercita o aviso de "regra antiga" no painel.
   NULL, 'todos_inscritos', NULL, 1),

  ('turma-lotada',
   'Turma com 2 vagas (teste de lotação)',
   'Curso de teste com limite de 2 vagas.',
   '',
   8, 'Gurjão',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'),
   NULL, NULL,
   2, 'concluinte_marcado', NULL, 1);

-- Observação: relações oficiais (tabela relacoes) não podem ser apagadas
-- (trigger de imutabilidade). Se já existir alguma relação, este seed falha
-- ao apagar os cursos; use "npm run db:resetar" para recriar o banco do zero.

-- Liga os cursos aos municípios pelo nome.
UPDATE cursos SET municipio_id = (SELECT id FROM municipios WHERE nome = cursos.municipio);

-- Conteúdo programático em módulos (a soma bate com a carga horária).
-- (Um INSERT por curso: o D1 limita o tamanho de consultas compostas.)
INSERT INTO modulos (curso_id, ordem, tema, carga_horaria) VALUES
  ((SELECT id FROM cursos WHERE slug = 'formacao-alfabetizacao'), 1, 'Fundamentos da alfabetização', 8),
  ((SELECT id FROM cursos WHERE slug = 'formacao-alfabetizacao'), 2, 'Consciência fonológica na prática', 12),
  ((SELECT id FROM cursos WHERE slug = 'formacao-alfabetizacao'), 3, 'Leitura e produção de textos', 12),
  ((SELECT id FROM cursos WHERE slug = 'formacao-alfabetizacao'), 4, 'Avaliação da aprendizagem', 8);

INSERT INTO modulos (curso_id, ordem, tema, carga_horaria) VALUES
  ((SELECT id FROM cursos WHERE slug = 'gestao-escolar'), 1, 'Projeto político-pedagógico', 10),
  ((SELECT id FROM cursos WHERE slug = 'gestao-escolar'), 2, 'Conselho escolar', 10);

INSERT INTO modulos (curso_id, ordem, tema, carga_horaria) VALUES
  ((SELECT id FROM cursos WHERE slug = 'educacao-inclusiva'), 1, 'Fundamentos da educação inclusiva', 10),
  ((SELECT id FROM cursos WHERE slug = 'educacao-inclusiva'), 2, 'Adaptação curricular', 10),
  ((SELECT id FROM cursos WHERE slug = 'educacao-inclusiva'), 3, 'Tecnologias assistivas', 10);

INSERT INTO modulos (curso_id, ordem, tema, carga_horaria) VALUES
  ((SELECT id FROM cursos WHERE slug = 'turma-lotada'), 1, 'Oficina prática', 8);

UPDATE cursos SET texto_certificado =
  'Curso realizado na modalidade presencial, em parceria com a Secretaria Municipal de Educação.'
WHERE slug = 'formacao-alfabetizacao';
