/** Textos institucionais. */
export const NOME_SITE = "Cursos de Formação";

/**
 * Dados fixos da Evolução (emissora dos certificados). Fonte: handoff de
 * dez/2026. Os valores entre colchetes ainda dependem do cliente.
 */
export const EVOLUCAO = {
  nome: "Evolução Consultoria & Assessoria Educacional",
  cnpj: "47.918.549/0001-23",
  endereco: "Rua Professora Genuína Pessoa, 519, Gurjão-PB",
  email: "evolucao.consultoria.net@gmail.com",
  /** Arquivo estático público (já existe). */
  logo: "/img/marca/logo-evolucao.png",
  /** Quem assina pela Evolução no certificado. */
  assinatura: {
    nome: "[Nome do responsável pela Evolução]",
    cargo: "[Cargo]",
    /**
     * Assinatura digitalizada (ainda não recebida). Fica em src/assets/, FORA
     * de public/, para não ser baixável pelo site: será embutida no PDF do
     * certificado (Etapa 6), como as assinaturas dos secretários.
     */
    arquivo: "src/assets/assinatura-evolucao.png",
  },
};

/** Textos da home (visual imersivo). Itens marcados dependem do cliente. */
export const HOME = {
  /** PENDENTE: confirmar com o cliente. `false` esconde a frase. */
  mostrarSemCusto: true,
  /** PENDENTE: texto definitivo "A Evolução", enviado pelo cliente. */
  sobreTitulo: "Consultoria e assessoria educacional para redes municipais",
  sobreTexto: "[Texto curto sobre a Evolução: quem é, há quanto tempo atua e com quais redes trabalha. A ser enviado pelo cliente.]",
};

/**
 * Política de privacidade. Os valores entre colchetes dependem do cliente e
 * devem ser preenchidos (e o texto revisado por ele) antes de publicar.
 */
export const PRIVACIDADE = {
  controlador: EVOLUCAO.nome,
  cnpj: EVOLUCAO.cnpj,
  encarregado: "[Nome do encarregado pelo tratamento de dados]",
  contato: EVOLUCAO.email,
  prazoRetencao: "[prazo definido pelo cliente, ex.: 5 anos após o fim do curso]",
  atualizadaEm: "[data da versão final]",
  /** Enquanto true, a página mostra o aviso de texto provisório. */
  provisoria: true,
};

/**
 * Certificado (modelo provisório até a Etapa 6, quando entram as
 * assinaturas do secretário do município e da Evolução).
 */
export const EMISSOR_CERTIFICADO = EVOLUCAO.nome;
export const ASSINATURAS_CERTIFICADO: { nome: string; cargo: string }[] = [
  { nome: "[Secretário(a) de Educação do município]", cargo: "Secretário(a) Municipal de Educação" },
  { nome: EVOLUCAO.assinatura.nome, cargo: EVOLUCAO.nome },
];
