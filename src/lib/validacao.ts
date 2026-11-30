import { cpfValido, normalizarCpf } from "./cpf";
import { dataValida, localParaUtcIso } from "./datas";
import { REGRAS_CERTIFICADO, TIPOS_AVALIACAO, type RegraCertificado, type TipoAvaliacao } from "../tipos";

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
  | "programacao"
  | "carga_horaria"
  | "municipio"
  | "inicio_inscricoes"
  | "fim_inscricoes"
  | "data_inicio_curso"
  | "data_fim_curso"
  | "vagas"
  | "regra_certificado"
  | "tipo_avaliacao";

export type DadosCurso = {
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
  ativo: number;
};

const RE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function inteiroPositivo(valor: string): number | null {
  if (!/^\d+$/.test(valor)) return null;
  const n = Number(valor);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function validarCurso(form: Form): Resultado<DadosCurso, CampoCurso> {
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

  const programacao = textoLongo(form, "programacao");
  if (programacao.length > 10000) erros.programacao = "Máximo de 10.000 caracteres.";

  const carga = inteiroPositivo(texto(form, "carga_horaria"));
  if (carga === null || carga > 10000) erros.carga_horaria = "Informe a carga horária em horas (número inteiro).";

  const municipio = texto(form, "municipio");
  if (!municipio) erros.municipio = "Informe o município.";
  else if (municipio.length > 120) erros.municipio = "Máximo de 120 caracteres.";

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

  const vagasTexto = texto(form, "vagas");
  const vagas = vagasTexto ? inteiroPositivo(vagasTexto) : null;
  if (vagasTexto && vagas === null) erros.vagas = "Informe um número inteiro maior que zero, ou deixe em branco.";

  const regra = texto(form, "regra_certificado") as RegraCertificado;
  if (!REGRAS_CERTIFICADO.includes(regra)) erros.regra_certificado = "Escolha uma regra.";

  const tipoTexto = texto(form, "tipo_avaliacao");
  const tipo = (tipoTexto || null) as TipoAvaliacao | null;
  if (tipo !== null && !TIPOS_AVALIACAO.includes(tipo)) erros.tipo_avaliacao = "Opção inválida.";

  const ativo = texto(form, "ativo") === "1" ? 1 : 0;

  if (Object.keys(erros).length > 0) return { ok: false, erros };
  return {
    ok: true,
    dados: {
      slug,
      titulo,
      descricao,
      programacao,
      carga_horaria: carga!,
      municipio,
      inicio_inscricoes: inicio!,
      fim_inscricoes: fim!,
      data_inicio_curso: dataInicio,
      data_fim_curso: dataFim,
      vagas,
      regra_certificado: regra,
      tipo_avaliacao: tipo,
      ativo,
    },
  };
}
