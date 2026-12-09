/** Textos institucionais. */
export const NOME_SITE = "Cursos de Formação";

/**
 * Dados fixos da Evolução (emissora dos certificados). Fonte: handoff de
 * dez/2026. Os valores entre colchetes ainda dependem do cliente.
 */
export const EVOLUCAO = {
  nome: "Evolução Consultoria & Assessoria Educacional",
  cnpj: "47.918.549/0001-23",
  endereco: "Rua João Machado, 267, Campina Grande-PB, CEP 58400-510",
  email: "evolucao.consultoria.net@gmail.com",
  /** Telefone/WhatsApp (documento "Quem Somos", dez/2026). */
  whatsapp: "(83) 98739-1777",
  /** Link que abre a conversa no WhatsApp (DDI 55 + DDD + número). */
  whatsappLink: "https://wa.me/5583987391777",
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
  /** Seção "A Evolução" (resumo do documento "Quem Somos" enviado pelo cliente, dez/2026). */
  sobreTitulo: "Estratégia e inovação para a educação municipal",
  sobreTexto:
    "A Evolução Consultoria & Assessoria Educacional é especializada em gestão pública educacional, planejamento estratégico e suporte técnico contínuo às Prefeituras e Secretarias Municipais de Educação. Acompanha prefeitos, dirigentes e equipes técnicas na gestão dos programas federais e no planejamento das políticas educacionais, transformando recursos em benefícios reais para as escolas.",
  sobreAreas: [
    "Gestão completa dos programas federais",
    "Suporte à gestão e às políticas educacionais",
    "Planejamento estratégico e conformidade legal",
    "Desenvolvimento profissional e resultados",
  ],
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
