/**
 * Datas e horários no fuso America/Fortaleza.
 *
 * Fortaleza não tem horário de verão (UTC−3 fixo desde 2001), então a
 * conversão usa deslocamento fixo — simples, determinística e testável.
 * Se o Brasil voltar a adotar horário de verão no Ceará, este é o único
 * arquivo a mudar.
 *
 * No banco, instantes ficam em ISO 8601 UTC (Date#toISOString), e datas do
 * calendário em YYYY-MM-DD.
 */

export const FUSO = "America/Fortaleza";
const DESLOCAMENTO = "-03:00";
const DESLOCAMENTO_MS = -3 * 60 * 60 * 1000;

const RE_DATA_HORA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const RE_DATA = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Instante atual em ISO UTC. Centralizado para facilitar testes. */
export function agoraIso(): string {
  return new Date().toISOString();
}

/**
 * "2027-01-31T23:59" (valor de <input type="datetime-local">, horário de
 * Fortaleza) → "2027-02-01T02:59:00.000Z". Retorna null se inválido.
 */
export function localParaUtcIso(valor: string): string | null {
  const m = RE_DATA_HORA_LOCAL.exec(valor.trim());
  if (!m) return null;
  const [, ano, mes, dia, hora, minuto] = m;
  if (Number(hora) > 23 || Number(minuto) > 59) return null;
  if (!dataExiste(Number(ano), Number(mes), Number(dia))) return null;
  return new Date(`${ano}-${mes}-${dia}T${hora}:${minuto}:00${DESLOCAMENTO}`).toISOString();
}

/** Inverso de localParaUtcIso: ISO UTC → "YYYY-MM-DDTHH:MM" em Fortaleza. */
export function utcIsoParaLocal(iso: string): string {
  const local = new Date(new Date(iso).getTime() + DESLOCAMENTO_MS);
  return local.toISOString().slice(0, 16);
}

/** ISO UTC → "31/01/2027 às 23:59" (horário de Fortaleza). */
export function formatarDataHora(iso: string): string {
  const [data, hora] = utcIsoParaLocal(iso).split("T") as [string, string];
  return `${formatarData(data)} às ${hora}`;
}

/** "2027-01-31" → "31/01/2027". */
export function formatarData(data: string): string {
  const m = RE_DATA.exec(data);
  if (!m) return data;
  return `${m[3]}/${m[2]}/${m[1]}`;
}

/** Valida "YYYY-MM-DD" (data de calendário existente). */
export function dataValida(valor: string): boolean {
  const m = RE_DATA.exec(valor);
  return !!m && dataExiste(Number(m[1]), Number(m[2]), Number(m[3]));
}

function dataExiste(ano: number, mes: number, dia: number): boolean {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

/** ISO UTC → data do calendário em Fortaleza, "YYYY-MM-DD". */
export function dataLocal(iso: string): string {
  return utcIsoParaLocal(iso).slice(0, 10);
}

/** ISO UTC → "31/01" (dia/mês em Fortaleza). */
export function formatarDiaMes(iso: string): string {
  const [, mes, dia] = dataLocal(iso).split("-");
  return `${dia}/${mes}`;
}

/** ISO UTC → "23h59" (horário de Fortaleza). */
export function formatarHora(iso: string): string {
  return utcIsoParaLocal(iso).slice(11, 16).replace(":", "h");
}

/**
 * Dias de calendário (em Fortaleza) entre `agora` e o encerramento.
 * Um encerramento à meia-noite conta como o fim do dia anterior
 * (fecha "hoje à noite", não "amanhã").
 */
export function diasAteEncerrar(fimIso: string, agoraIso: string): number {
  const ultimoInstante = new Date(new Date(fimIso).getTime() - 1).toISOString();
  const dia = (iso: string) => Date.parse(`${dataLocal(iso)}T00:00:00Z`);
  return Math.round((dia(ultimoInstante) - dia(agoraIso)) / (24 * 60 * 60 * 1000));
}

/** Selo de prazo da home: só quando faltam 5 dias ou menos. */
export function textoPrazo(fimIso: string, agoraIso: string): string | null {
  const dias = diasAteEncerrar(fimIso, agoraIso);
  if (dias < 0 || dias > 5) return null;
  if (dias === 0) return "Encerra hoje";
  if (dias === 1) return "Encerra amanhã";
  return `Encerra em ${dias} dias`;
}
