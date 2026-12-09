/**
 * Questionários que o cursista responde antes de baixar o certificado.
 *
 * Ficam no código (não no banco) porque só o desenvolvedor os cadastra; o
 * curso guarda apenas o id (cursos.questionario). Para mudar um questionário
 * que já tem respostas, crie outro id em vez de editar as opções: as
 * respostas guardadas apontam para os ids de pergunta e de opção.
 */

export type Opcao = { id: string; texto: string };
export type Pergunta = { id: string; titulo: string; enunciado: string; opcoes: Opcao[] };
export type Questionario = { id: string; titulo: string; introducao: string; perguntas: Pergunta[] };

const ESCALA: Opcao[] = [
  { id: "excelente", texto: "Excelente" },
  { id: "bom", texto: "Bom" },
  { id: "regular", texto: "Regular" },
  { id: "insatisfatorio", texto: "Insatisfatório" },
];

/** Avaliação de satisfação do curso de apoio escolar (Sumé-PB, dez/2026). */
const SATISFACAO_APOIO_ESCOLAR: Questionario = {
  id: "satisfacao-apoio-escolar",
  titulo: "Avaliação qualitativa de satisfação e qualidade do curso",
  introducao:
    "Antes de baixar o certificado, responda às 6 perguntas abaixo. Leva menos de 2 minutos e nos ajuda a melhorar as próximas formações.",
  perguntas: [
    {
      id: "organizacao",
      titulo: "Organização e cronograma",
      enunciado:
        "Como você avalia o cumprimento dos prazos, a comunicação prévia sobre as aulas (presenciais e online) e a organização geral da equipe da Evolução Consultoria?",
      opcoes: ESCALA,
    },
    {
      id: "espaco",
      titulo: "Espaço físico e recursos didáticos",
      enunciado:
        "As salas utilizadas nos encontros presenciais, os kits entregues e os materiais didáticos (apostilas impressas e digitais) atenderam adequadamente às atividades?",
      opcoes: ESCALA,
    },
    {
      id: "metodologia",
      titulo: "Metodologia de ensino",
      enunciado:
        "A combinação entre aulas teóricas, oficinas práticas (locomoção, primeiros socorros, adaptações) e mentoria em serviço facilitou o seu aprendizado?",
      opcoes: ESCALA,
    },
    {
      id: "formadores",
      titulo: "Desempenho dos formadores e suporte técnico",
      enunciado:
        "Como você avalia o domínio técnico dos palestrantes/tutores e o suporte pedagógico oferecido durante a formação?",
      opcoes: ESCALA,
    },
    {
      id: "resultados",
      titulo: "Resultados na prática profissional",
      enunciado:
        "Qual foi o principal impacto da formação na sua atuação diária junto aos estudantes da Educação Especial na escola?",
      opcoes: [
        { id: "aumentou", texto: "Aumentou significativamente minha segurança técnica e autonomia no atendimento inclusivo." },
        {
          id: "parcial",
          texto: "Contribuiu parcialmente, mas ainda necessito de acompanhamento prático em casos específicos.",
        },
        { id: "sem_mudanca", texto: "Não trouxe mudanças relevantes para a minha rotina de trabalho." },
      ],
    },
    {
      id: "geral",
      titulo: "Avaliação geral e recomendação da empresa",
      enunciado:
        "Considerando a qualidade pedagógica, o espaço e o suporte da Evolução Consultoria, como você avalia o curso como um todo?",
      opcoes: [
        { id: "superou", texto: "Superou minhas expectativas; recomendo para outras redes de ensino." },
        { id: "atendeu", texto: "Atendeu às expectativas de forma satisfatória." },
        { id: "abaixo", texto: "Ficou abaixo do esperado e precisa de melhorias estruturais." },
      ],
    },
  ],
};

export const QUESTIONARIOS: Record<string, Questionario> = {
  [SATISFACAO_APOIO_ESCOLAR.id]: SATISFACAO_APOIO_ESCOLAR,
};

export function buscarQuestionario(id: string | null | undefined): Questionario | null {
  return (id && Object.hasOwn(QUESTIONARIOS, id) && QUESTIONARIOS[id]) || null;
}

/** Respostas como ficam guardadas (avaliacoes.respostas). */
export type RespostasGuardadas = { questionario: string; respostas: Record<string, string> };

/**
 * Lê as respostas do formulário (campo "p_<pergunta>"). Toda pergunta é
 * obrigatória e só aceita uma das opções definidas.
 */
export function validarRespostas(
  q: Questionario,
  form: Record<string, unknown>,
): { ok: true; respostas: Record<string, string> } | { ok: false; faltando: string[] } {
  const respostas: Record<string, string> = {};
  const faltando: string[] = [];
  for (const p of q.perguntas) {
    const valor = form[`p_${p.id}`];
    if (typeof valor === "string" && p.opcoes.some((o) => o.id === valor)) respostas[p.id] = valor;
    else faltando.push(p.id);
  }
  return faltando.length ? { ok: false, faltando } : { ok: true, respostas };
}

export type ResumoPergunta = {
  pergunta: Pergunta;
  opcoes: { opcao: Opcao; total: number; percentual: number }[];
  respondidas: number;
};

/** Contagem por opção de cada pergunta (só respostas deste questionário). */
export function resumirRespostas(q: Questionario, todas: RespostasGuardadas[]): { total: number; perguntas: ResumoPergunta[] } {
  const doQuestionario = todas.filter((r) => r.questionario === q.id);
  return {
    total: doQuestionario.length,
    perguntas: q.perguntas.map((pergunta) => {
      const valores = doQuestionario.map((r) => r.respostas[pergunta.id]);
      const respondidas = valores.filter((v) => v !== undefined).length;
      return {
        pergunta,
        respondidas,
        opcoes: pergunta.opcoes.map((opcao) => {
          const total = valores.filter((v) => v === opcao.id).length;
          return { opcao, total, percentual: respondidas ? Math.round((total / respondidas) * 1000) / 10 : 0 };
        }),
      };
    }),
  };
}
