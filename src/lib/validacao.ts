import { buscarQuestionario } from "../questionarios";
import { cpfValido, normalizarCpf } from "./cpf";
import { dataValida, localParaUtcIso } from "./datas";
import { gerarSlug } from "./texto";
import { REGRA_PADRAO, type RegraCertificado } from "../tipos";

export type Erros<C extends string> = Partial<Record<C, string>>;

export type Resultado<T, C extends string> =
  | { ok: true; dados: T }
  | { ok: false; erros: Erros<C> };

type Form = Record<string, string | File | (string | File)[]>;

/** Lê um campo de formulário como texto, com espaços normalizados. */
export function texto(form: Form, campo: string): string {
  const v = form[campo];
  const s = typeof v === "string" ? v : Array.isArray(v) && typeof v[0] === "string" ? v[0] : "";
  return s.replace(/\s+/g, " ").trim();
}

/** Igual a texto(), mas preserva quebras de linha (textarea). */
export function textoLongo(form: Form, campo: string): string {
  const v = form[campo];
  const s = typeof v === "string" ? v : "";
  return s
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((linha) => linha.replace(/[ \t]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

// ---------------------------------------------------------------------------
// Inscrição
// ---------------------------------------------------------------------------

export type CampoInscricao = "nome" | "cpf" | "email" | "whatsapp" | "escola" | "funcao" | "aceite_lgpd";

export type DadosInscricao = {
  nome: string;
  cpf: string;
  email: string;
  whatsapp: string;
  escola: string;
  funcao: string;
};

const RE_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizarWhatsapp(valor: string): string {
  let d = valor.replace(/\D/g, "");
  // Aceita quem digita com o código do país (+55).
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  return d;
}

export function validarInscricao(form: Form): Resultado<DadosInscricao, CampoInscricao> {
  const erros: Erros<CampoInscricao> = {};

  const nome = texto(form, "nome");
  if (!nome) erros.nome = "Informe seu nome completo.";
  else if (nome.length > 150) erros.nome = "O nome deve ter no máximo 150 caracteres.";
  else if (nome.split(" ").length < 2) erros.nome = "Informe nome e sobrenome.";

  const cpfDigitado = texto(form, "cpf");
  const cpf = normalizarCpf(cpfDigitado);
  if (!cpfDigitado) erros.cpf = "Informe seu CPF.";
  else if (!cpfValido(cpf)) erros.cpf = "CPF inválido. Confira os números digitados.";

  const email = texto(form, "email").toLowerCase();
  if (!email) erros.email = "Informe seu e-mail.";
  else if (email.length > 254 || !RE_EMAIL.test(email)) erros.email = "E-mail inválido.";

  const whatsappDigitado = texto(form, "whatsapp");
  const whatsapp = normalizarWhatsapp(whatsappDigitado);
  if (!whatsappDigitado) erros.whatsapp = "Informe seu WhatsApp.";
  else if (whatsapp.length < 10 || whatsapp.length > 11 || whatsapp.startsWith("0"))
    erros.whatsapp = "WhatsApp inválido. Use DDD + número, ex.: (85) 98765-4321.";

  const escola = texto(form, "escola");
  if (!escola) erros.escola = "Informe a escola onde você trabalha.";
  else if (escola.length > 150) erros.escola = "O nome da escola deve ter no máximo 150 caracteres.";

  const funcao = texto(form, "funcao");
  if (!funcao) erros.funcao = "Informe sua função.";
  else if (funcao.length > 100) erros.funcao = "A função deve ter no máximo 100 caracteres.";

  if (texto(form, "aceite_lgpd") !== "sim")
    erros.aceite_lgpd = "É necessário aceitar a política de privacidade para se inscrever.";

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return { ok: true, dados: { nome, cpf, email, whatsapp, escola, funcao } };
}

// ---------------------------------------------------------------------------
// Cadastro de curso (admin)
// ---------------------------------------------------------------------------

export type CampoCurso =
  | "slug"
  | "titulo"
  | "descricao"
  | "carga_horaria"
  | "municipio_id"
  | "inicio_inscricoes"
  | "fim_inscricoes"
  | "data_inicio_curso"
  | "data_fim_curso"
  | "guarda_desde"
  | "vagas"
  | "texto_certificado"
  | "questionario"
  | "modulos"
  | "capa";

export type DadosCurso = {
  slug: string;
  titulo: string;
  descricao: string;
  /** Coluna antiga: temas dos módulos, um por linha (mantida em dia pela rota). */
  programacao: string;
  carga_horaria: number;
  municipio_id: number;
  /** Nome do município, copiado para a coluna antiga cursos.municipio. */
  municipio: string;
  inicio_inscricoes: string;
  fim_inscricoes: string;
  data_inicio_curso: string | null;
  data_fim_curso: string | null;
  guarda_desde: string | null;
  vagas: number | null;
  /** Sempre REGRA_PADRAO: o formulário não oferece outra regra. */
  regra_certificado: RegraCertificado;
  texto_certificado: string | null;
  /** Id de src/questionarios.ts ou null (sem questionário). */
  questionario: string | null;
  /** Preenchido pela rota (upload). */
  capa_chave: string | null;
  ativo: number;
};

const RE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function inteiroPositivo(valor: string): number | null {
  if (!/^\d+$/.test(valor)) return null;
  const n = Number(valor);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Dados do formulário; o nome do município é preenchido pela rota. */
export type DadosCursoForm = Omit<DadosCurso, "municipio" | "programacao" | "capa_chave">;

export const LIMITE_TEXTO_CERTIFICADO = 500;

export function validarCurso(form: Form): Resultado<DadosCursoForm, CampoCurso> {
  const erros: Erros<CampoCurso> = {};

  const slug = texto(form, "slug").toLowerCase();
  if (!slug) erros.slug = "Informe o endereço (slug) do curso.";
  else if (slug.length > 80 || !RE_SLUG.test(slug))
    erros.slug = "Use só letras minúsculas sem acento, números e hífens (ex.: formacao-alfabetizacao).";

  const titulo = texto(form, "titulo");
  if (!titulo) erros.titulo = "Informe o título.";
  else if (titulo.length > 200) erros.titulo = "Máximo de 200 caracteres.";

  const descricao = textoLongo(form, "descricao");
  if (descricao.length > 10000) erros.descricao = "Máximo de 10.000 caracteres.";


  const carga = inteiroPositivo(texto(form, "carga_horaria"));
  if (carga === null || carga > 10000) erros.carga_horaria = "Informe a carga horária em horas (número inteiro).";

  const municipioId = inteiroPositivo(texto(form, "municipio_id"));
  if (municipioId === null) erros.municipio_id = "Escolha o município.";

  const inicio = localParaUtcIso(texto(form, "inicio_inscricoes"));
  if (!inicio) erros.inicio_inscricoes = "Informe data e hora de abertura.";
  const fim = localParaUtcIso(texto(form, "fim_inscricoes"));
  if (!fim) erros.fim_inscricoes = "Informe data e hora de encerramento.";
  else if (inicio && fim <= inicio) erros.fim_inscricoes = "O encerramento deve ser depois da abertura.";

  const dataInicio = texto(form, "data_inicio_curso") || null;
  if (dataInicio && !dataValida(dataInicio)) erros.data_inicio_curso = "Data inválida.";
  const dataFim = texto(form, "data_fim_curso") || null;
  if (dataFim && !dataValida(dataFim)) erros.data_fim_curso = "Data inválida.";
  else if (dataInicio && dataFim && dataFim < dataInicio)
    erros.data_fim_curso = "O fim do curso deve ser igual ou posterior ao início.";

  const guardaDesde = texto(form, "guarda_desde") || null;
  if (guardaDesde && !dataValida(guardaDesde)) erros.guarda_desde = "Data inválida.";
  else if (guardaDesde && dataFim && guardaDesde < dataFim)
    erros.guarda_desde = "Use uma data igual ou posterior ao fim do curso, ou deixe em branco.";

  const vagasTexto = texto(form, "vagas");
  const vagas = vagasTexto ? inteiroPositivo(vagasTexto) : null;
  if (vagasTexto && vagas === null) erros.vagas = "Informe um número inteiro maior que zero, ou deixe em branco.";

  const textoCertificado = texto(form, "texto_certificado") || null;
  if (textoCertificado && textoCertificado.length > LIMITE_TEXTO_CERTIFICADO)
    erros.texto_certificado = `Máximo de ${LIMITE_TEXTO_CERTIFICADO} caracteres (hoje: ${textoCertificado.length}).`;

  const questionario = texto(form, "questionario") || null;
  if (questionario && !buscarQuestionario(questionario)) erros.questionario = "Questionário desconhecido.";

  const ativo = texto(form, "ativo") === "1" ? 1 : 0;

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return {
    ok: true,
    dados: {
      slug,
      titulo,
      descricao,
      carga_horaria: carga!,
      municipio_id: municipioId!,
      inicio_inscricoes: inicio!,
      fim_inscricoes: fim!,
      data_inicio_curso: dataInicio,
      data_fim_curso: dataFim,
      guarda_desde: guardaDesde,
      vagas,
      // Ignora qualquer regra enviada: cursos novos e editados usam "apto".
      regra_certificado: REGRA_PADRAO,
      texto_certificado: textoCertificado,
      questionario,
      ativo,
    },
  };
}

// ---------------------------------------------------------------------------
// Módulos do curso (conteúdo programático)
// ---------------------------------------------------------------------------

/** Módulo como veio do formulário (horas em texto, para re-exibir). */
export type LinhaModulo = { tema: string; horas: string };
export type ModuloForm = { tema: string; carga_horaria: number };

/** Lista de valores de um campo repetido, na ordem do formulário. */
function lista(form: Form, campo: string): string[] {
  const v = form[campo];
  const valores = Array.isArray(v) ? v : v === undefined ? [] : [v];
  return valores.map((x) => (typeof x === "string" ? x : ""));
}

/** Linhas do formulário (modulo_tema / modulo_horas), sem as totalmente vazias. */
export function linhasModulos(form: Form): LinhaModulo[] {
  const temas = lista(form, "modulo_tema");
  const horas = lista(form, "modulo_horas");
  return Array.from({ length: Math.max(temas.length, horas.length) }, (_, i) => ({
    tema: (temas[i] ?? "").replace(/\s+/g, " ").trim(),
    horas: (horas[i] ?? "").trim(),
  })).filter((l) => l.tema || l.horas);
}

/**
 * Exige ao menos um módulo, cada um com tema e horas, e a soma das horas
 * igual à carga horária do curso (quando ela é conhecida).
 */
export function validarModulos(
  linhas: LinhaModulo[],
  cargaCurso: number | null,
): { ok: true; modulos: ModuloForm[] } | { ok: false; erro: string } {
  if (linhas.length === 0) return { ok: false, erro: "Cadastre ao menos um módulo do conteúdo programático." };

  const problemas: string[] = [];
  const modulos: ModuloForm[] = [];
  linhas.forEach((l, i) => {
    const horas = inteiroPositivo(l.horas);
    if (!l.tema) problemas.push(`módulo ${i + 1}: informe o tema`);
    else if (l.tema.length > 200) problemas.push(`módulo ${i + 1}: tema com mais de 200 caracteres`);
    if (horas === null) problemas.push(`módulo ${i + 1}: informe as horas (número inteiro)`);
    if (l.tema && horas !== null) modulos.push({ tema: l.tema, carga_horaria: horas });
  });
  if (problemas.length > 0) return { ok: false, erro: `Corrija: ${problemas.join("; ")}.` };

  const soma = modulos.reduce((t, m) => t + m.carga_horaria, 0);
  if (cargaCurso !== null && soma !== cargaCurso) {
    return {
      ok: false,
      erro: `A soma das horas dos módulos (${soma} h) é diferente da carga horária do curso (${cargaCurso} h).`,
    };
  }
  return { ok: true, modulos };
}

// ---------------------------------------------------------------------------
// Cadastro de município (admin)
// ---------------------------------------------------------------------------

export type CampoMunicipio =
  | "nome"
  | "uf"
  | "slug"
  | "secretario_nome"
  | "secretario_cargo"
  | "logo"
  | "assinatura";

export type DadosMunicipioForm = {
  slug: string;
  nome: string;
  uf: string;
  secretario_nome: string | null;
  secretario_cargo: string;
};

export const CARGO_SECRETARIO_PADRAO = "Secretário(a) Municipal de Educação";

/** Valida os campos de texto (os arquivos são validados à parte). */
export function validarMunicipio(form: Form): Resultado<DadosMunicipioForm, CampoMunicipio> {
  const erros: Erros<CampoMunicipio> = {};

  const nome = texto(form, "nome");
  if (!nome) erros.nome = "Informe o nome do município.";
  else if (nome.length > 120) erros.nome = "Máximo de 120 caracteres.";

  const uf = (texto(form, "uf") || "PB").toUpperCase();
  if (!/^[A-Z]{2}$/.test(uf)) erros.uf = "Use a sigla do estado com 2 letras (ex.: PB).";

  // Endereço em branco: gerado a partir do nome.
  const slug = (texto(form, "slug") || gerarSlug(nome)).toLowerCase();
  if (!slug) erros.slug = "Informe o endereço (slug).";
  else if (slug.length > 80 || !RE_SLUG.test(slug))
    erros.slug = "Use só letras minúsculas sem acento, números e hífens (ex.: mae-dagua).";

  const secretarioNome = texto(form, "secretario_nome") || null;
  if (secretarioNome && secretarioNome.length > 150) erros.secretario_nome = "Máximo de 150 caracteres.";

  const secretarioCargo = texto(form, "secretario_cargo") || CARGO_SECRETARIO_PADRAO;
  if (secretarioCargo.length > 150) erros.secretario_cargo = "Máximo de 150 caracteres.";

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return {
    ok: true,
    dados: { slug, nome, uf, secretario_nome: secretarioNome, secretario_cargo: secretarioCargo },
  };
}
