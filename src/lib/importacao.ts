import { cpfValido, normalizarCpf } from "./cpf";

/**
 * Lista de cursistas colada no painel (curso já realizado, lista enviada pelo
 * cliente). Aceita colunas copiadas do Excel (separadas por tabulação) ou
 * texto com ";" / ",": em cada linha procura um CPF e usa como nome a coluna
 * com mais letras. Linhas sem CPF (cabeçalhos, títulos) são ignoradas.
 */

export type CursistaLido = { linha: number; nome: string; cpf: string };
export type LinhaRecusada = { linha: number; texto: string; motivo: string };
export type ListaLida = { validos: CursistaLido[]; recusadas: LinhaRecusada[]; ignoradas: number };

export const LIMITE_LINHAS_IMPORTACAO = 1000;

const RE_CPF = /(?<!\d)(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?!\d)/;

const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e", "di", "du", "del"]);

/** "PESSOA FICTICIA DA SILVA" → "Pessoa Ficticia da Silva". */
export function nomeProprio(nome: string): string {
  return nome
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase("pt-BR")
    .split(" ")
    .map((palavra, i) =>
      i > 0 && PARTICULAS.has(palavra)
        ? palavra
        : palavra.replace(/(^|[-'’])(\p{L})/gu, (_, sep: string, letra: string) => sep + letra.toLocaleUpperCase("pt-BR")),
    )
    .join(" ");
}

const letras = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

export function lerListaCursistas(texto: string, opcoes: { corrigirMaiusculas: boolean }): ListaLida {
  const validos: CursistaLido[] = [];
  const recusadas: LinhaRecusada[] = [];
  let ignoradas = 0;
  const vistos = new Map<string, number>();

  texto.split(/\r?\n/).forEach((bruta, indice) => {
    const linha = indice + 1;
    const conteudo = bruta.trim();
    if (!conteudo) return;
    const achado = conteudo.match(RE_CPF);
    if (!achado) {
      ignoradas++;
      return;
    }
    const cpf = normalizarCpf(achado[1]!);
    // Tabulação (Excel) ou ";"; vírgula só quando a linha não tem nenhum dos dois.
    const separador = /[\t;]/.test(conteudo) ? /[\t;]/ : /[\t;,]/;
    const colunas = conteudo
      .replace(achado[1]!, "\t")
      .split(separador)
      .map((c) => c.trim())
      .filter((c) => letras(c) > 0);
    // Nome: de preferência a coluna com duas ou mais palavras ("APROVADO" tem uma); depois, a com mais letras.
    const peso = (c: string) => (c.split(/\s+/).length >= 2 ? 1000 : 0) + letras(c);
    const nomeBruto = colunas.sort((a, b) => peso(b) - peso(a))[0] ?? "";
    const recusar = (motivo: string) => recusadas.push({ linha, texto: conteudo.slice(0, 200), motivo });

    if (!cpfValido(cpf)) return recusar("CPF inválido (dígitos verificadores não conferem).");
    if (letras(nomeBruto) < 3) return recusar("Nome não encontrado na linha.");
    if (nomeBruto.length > 150) return recusar("Nome com mais de 150 caracteres.");
    const repetido = vistos.get(cpf);
    if (repetido !== undefined) return recusar(`CPF repetido (já aparece na linha ${repetido}).`);
    vistos.set(cpf, linha);
    validos.push({ linha, cpf, nome: opcoes.corrigirMaiusculas ? nomeProprio(nomeBruto) : nomeBruto.replace(/\s+/g, " ") });
  });

  return { validos, recusadas, ignoradas };
}
