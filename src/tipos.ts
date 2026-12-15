export type Bindings = {
  DB: D1Database;
  /** "desenvolvimento" libera o /admin sem Cloudflare Access. Qualquer outro valor = produção. */
  AMBIENTE?: string;
  /** Cloudflare Access: https://<equipe>.cloudflareaccess.com */
  ACCESS_TEAM_DOMAIN?: string;
  /** Cloudflare Access: Application Audience (AUD) Tag do /admin. */
  ACCESS_AUD?: string;
  /** Senha provisória do painel (segredo), enquanto o Access não for configurado. */
  ADMIN_SENHA?: string;
  /** Limitador de requisições dos formulários públicos (ver lib/limite.ts). */
  LIMITE_PUBLICO?: RateLimit;
};

export type AppEnv = { Bindings: Bindings };

export const REGRAS_CERTIFICADO = ["todos_inscritos", "avaliacao_respondida", "concluinte_marcado"] as const;
export type RegraCertificado = (typeof REGRAS_CERTIFICADO)[number];

/**
 * Só "concluinte_marcado" (apto marcado pelo admin) é usada em cursos novos:
 * o certificado diz "concluiu com aproveitamento". As outras continuam
 * aceitas no banco para não quebrar cursos antigos até serem editados.
 */
export const REGRA_PADRAO: RegraCertificado = "concluinte_marcado";

export const ROTULOS_REGRA: Record<RegraCertificado, string> = {
  todos_inscritos: "Todos os inscritos",
  avaliacao_respondida: "Quem respondeu a avaliação",
  concluinte_marcado: "Quem o admin marcar como apto",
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
  /** Texto antigo; o nome atual vem de municipios (ver db/cursos.ts). */
  municipio: string;
  municipio_id: number | null;
  inicio_inscricoes: string;
  fim_inscricoes: string;
  data_inicio_curso: string | null;
  data_fim_curso: string | null;
  /** Conta o prazo de guarda a partir desta data, e não do fim do curso (exceção). */
  guarda_desde: string | null;
  vagas: number | null;
  regra_certificado: RegraCertificado;
  tipo_avaliacao: TipoAvaliacao | null;
  modelo_certificado: string | null;
  /** 2º parágrafo do certificado (opcional). */
  texto_certificado: string | null;
  /** Imagem de capa (tabela arquivos); NULL = foto padrão. */
  capa_chave: string | null;
  ativo: number;
  criado_em: string;
  atualizado_em: string;
  /** NULL = certificados ainda não liberados pelo admin. */
  certificados_liberados_em: string | null;
  /** Id do questionário obrigatório antes do certificado (src/questionarios.ts); NULL = sem questionário. */
  questionario: string | null;
};

export type Municipio = {
  id: number;
  slug: string;
  nome: string;
  uf: string;
  secretario_nome: string | null;
  secretario_cargo: string;
  logo_chave: string | null;
  assinatura_chave: string | null;
  criado_em: string;
  atualizado_em: string;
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
  // Congelados na emissão (Etapa 3). NULL em certificados emitidos antes.
  /** JSON: [{ ordem, tema, carga_horaria }] */
  modulos: string | null;
  texto_complementar: string | null;
  municipio_uf: string | null;
  secretario_nome: string | null;
  secretario_cargo: string | null;
  logo_municipio_chave: string | null;
  assinatura_secretario_chave: string | null;
  evolucao_assinante_nome: string | null;
  evolucao_assinante_cargo: string | null;
  evolucao_assinatura_chave: string | null;
};

export type Inscricao = {
  id: number;
  curso_id: number;
  nome: string;
  cpf: string;
  // NULL só em inscrições importadas (origem "importada"): a planilha traz só nome e CPF.
  email: string | null;
  whatsapp: string | null;
  escola: string | null;
  funcao: string | null;
  /** Importados: preenchido quando aceitam a política, ao responder o questionário. */
  aceite_lgpd_em: string | null;
  criado_em: string;
  origem: OrigemInscricao;
};

/** "site" = formulário de inscrição; "importada" = lista enviada pelo cliente (curso já realizado). */
export type OrigemInscricao = "site" | "importada";

/** Situação das inscrições de um curso num dado momento. */
export type EstadoInscricoes = "em_breve" | "abertas" | "encerradas" | "esgotadas";

// ---------------------------------------------------------------------------
// Relação oficial de inscritos (snapshot congelado)
// ---------------------------------------------------------------------------

/** Dados do curso como estavam no momento da geração. */
export type CursoSnapshot = Pick<
  Curso,
  | "id"
  | "slug"
  | "titulo"
  | "municipio"
  | "carga_horaria"
  | "inicio_inscricoes"
  | "fim_inscricoes"
  | "data_inicio_curso"
  | "data_fim_curso"
  | "vagas"
>;

export type InscritoSnapshot = {
  ordem: number;
  inscricao_id: number;
  nome: string;
  cpf: string;
  /** Sempre "" nas relações novas: não saem no documento e têm prazo de guarda. */
  email: string;
  whatsapp: string;
  escola: string;
  funcao: string;
  inscrito_em: string;
};

export type Snapshot = {
  versao: 1;
  curso: CursoSnapshot;
  inscritos: InscritoSnapshot[];
};

export type RelacaoResumo = {
  id: number;
  curso_id: number;
  numero: number;
  gerada_em: string;
  total_inscritos: number;
  hash_sha256: string;
};

export type Relacao = RelacaoResumo & { snapshot: Snapshot };
