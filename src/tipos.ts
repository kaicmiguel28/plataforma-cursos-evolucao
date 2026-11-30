export type Bindings = {
  DB: D1Database;
  /** "desenvolvimento" libera o /admin sem Cloudflare Access. Qualquer outro valor = produção. */
  AMBIENTE?: string;
  /** Cloudflare Access: https://<equipe>.cloudflareaccess.com */
  ACCESS_TEAM_DOMAIN?: string;
  /** Cloudflare Access: Application Audience (AUD) Tag do /admin. */
  ACCESS_AUD?: string;
  /** Limitador de requisições dos formulários públicos (ver lib/limite.ts). */
  LIMITE_PUBLICO?: RateLimit;
};

export type AppEnv = { Bindings: Bindings };

export const REGRAS_CERTIFICADO = ["todos_inscritos", "avaliacao_respondida", "concluinte_marcado"] as const;
export type RegraCertificado = (typeof REGRAS_CERTIFICADO)[number];

export const ROTULOS_REGRA: Record<RegraCertificado, string> = {
  todos_inscritos: "Todos os inscritos",
  avaliacao_respondida: "Quem respondeu a avaliação",
  concluinte_marcado: "Quem for marcado como concluinte",
};

export const TIPOS_AVALIACAO = ["online", "papel"] as const;
export type TipoAvaliacao = (typeof TIPOS_AVALIACAO)[number];

export type Curso = {
  id: number;
  slug: string;
  titulo: string;
  descricao: string;
  programacao: string;
  carga_horaria: number;
  municipio: string;
  inicio_inscricoes: string;
  fim_inscricoes: string;
  data_inicio_curso: string | null;
  data_fim_curso: string | null;
  vagas: number | null;
  regra_certificado: RegraCertificado;
  tipo_avaliacao: TipoAvaliacao | null;
  modelo_certificado: string | null;
  ativo: number;
  criado_em: string;
  atualizado_em: string;
  /** NULL = certificados ainda não liberados pelo admin. */
  certificados_liberados_em: string | null;
};

export type Certificado = {
  id: number;
  inscricao_id: number;
  codigo_validacao: string;
  emitido_em: string;
  nome: string;
  cpf: string;
  curso_titulo: string;
  carga_horaria: number;
  municipio: string;
  data_inicio_curso: string | null;
  data_fim_curso: string | null;
};

export type Inscricao = {
  id: number;
  curso_id: number;
  nome: string;
  cpf: string;
  email: string;
  whatsapp: string;
  escola: string;
  funcao: string;
  aceite_lgpd_em: string;
  criado_em: string;
};

/** Situação das inscrições de um curso num dado momento. */
export type EstadoInscricoes = "em_breve" | "abertas" | "encerradas" | "esgotadas";
