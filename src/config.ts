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
    // A assinatura digitalizada é enviada pelo painel (/admin/evolucao) e
    // guardada no D1, fora do site público (só aparece no PDF).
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
