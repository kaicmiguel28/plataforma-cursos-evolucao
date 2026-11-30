/** Textos institucionais. Trocar quando o cliente enviar nome/logo definitivos. */
export const NOME_SITE = "Cursos de Formação";
export const CONTATO_PRIVACIDADE = "[e-mail de contato do cliente]";

/**
 * Certificado (modelo provisório). Quando o cliente enviar o modelo com
 * logo e assinaturas, este bloco e src/lib/certificado-pdf.ts mudam.
 */
export const EMISSOR_CERTIFICADO = "[Nome da instituição do cliente]";
export const ASSINATURAS_CERTIFICADO: { nome: string; cargo: string }[] = [
  { nome: "[Nome do responsável]", cargo: "[Cargo]" },
  { nome: "[Nome do coordenador]", cargo: "Coordenação do curso" },
];
