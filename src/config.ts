/** Textos institucionais. Trocar quando o cliente enviar nome/logo definitivos. */
export const NOME_SITE = "Cursos de Formação";

/**
 * Política de privacidade. Os valores entre colchetes dependem do cliente e
 * devem ser preenchidos (e o texto revisado por ele) antes de publicar.
 */
export const PRIVACIDADE = {
  controlador: "[Razão social do cliente]",
  cnpj: "[CNPJ]",
  encarregado: "[Nome do encarregado pelo tratamento de dados]",
  contato: "[e-mail para assuntos de privacidade]",
  prazoRetencao: "[prazo definido pelo cliente, ex.: 5 anos após o fim do curso]",
  atualizadaEm: "[data da versão final]",
  /** Enquanto true, a página mostra o aviso de texto provisório. */
  provisoria: true,
};

/**
 * Certificado (modelo provisório). Quando o cliente enviar o modelo com
 * logo e assinaturas, este bloco e src/lib/certificado-pdf.ts mudam.
 */
export const EMISSOR_CERTIFICADO = "[Nome da instituição do cliente]";
export const ASSINATURAS_CERTIFICADO: { nome: string; cargo: string }[] = [
  { nome: "[Nome do responsável]", cargo: "[Cargo]" },
  { nome: "[Nome do coordenador]", cargo: "Coordenação do curso" },
];
