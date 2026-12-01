-- Dados de exemplo para desenvolvimento local (NÃO usar em produção).
-- Datas relativas a "agora" para que sempre haja um curso de cada estado.

DELETE FROM inscricoes;
DELETE FROM cursos;
DELETE FROM sqlite_sequence WHERE name IN ('cursos', 'inscricoes');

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
   40, 'Município Exemplo',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'),
   date('now', '+35 days'), date('now', '+65 days'),
   NULL, 'concluinte_marcado', NULL, 1),

  ('gestao-escolar',
   'Gestão Escolar Democrática',
   'Formação para gestores escolares.',
   'Módulo 1 — Projeto político-pedagógico' || char(10) || 'Módulo 2 — Conselho escolar',
   20, 'Outro Município',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+10 days'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+40 days'),
   NULL, NULL,
   50, 'concluinte_marcado', NULL, 1),

  ('educacao-inclusiva',
   'Educação Inclusiva',
   'Inscrições já encerradas (exemplo).',
   '',
   30, 'Município Exemplo',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-40 days'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-10 days'),
   date('now', '-5 days'), date('now', '+20 days'),
   -- Regra antiga de propósito: exercita o aviso de "regra antiga" no painel.
   NULL, 'todos_inscritos', NULL, 1),

  ('turma-lotada',
   'Turma com 2 vagas (teste de lotação)',
   'Curso de teste com limite de 2 vagas.',
   '',
   8, 'Município Exemplo',
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 day'),
   strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '+30 days'),
   NULL, NULL,
   2, 'concluinte_marcado', NULL, 1);

-- Observação: relações oficiais (tabela relacoes) não podem ser apagadas
-- (trigger de imutabilidade). Se já existir alguma relação, este seed falha
-- ao apagar os cursos; use "npm run db:resetar" para recriar o banco do zero.
