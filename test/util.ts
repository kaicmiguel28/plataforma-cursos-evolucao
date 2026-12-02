import { env } from "cloudflare:workers";

/**
 * Limpa o banco entre testes. As relações são protegidas por triggers contra
 * DELETE, então os triggers são removidos, a tabela é limpa e eles são
 * recriados com a mesma definição da migration 0002.
 */
export async function limparBanco(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare("DROP TRIGGER IF EXISTS relacoes_sem_delete"),
    env.DB.prepare("DELETE FROM relacoes"),
    env.DB.prepare("DELETE FROM certificados"),
    env.DB.prepare("DELETE FROM conclusoes"),
    env.DB.prepare("DELETE FROM avaliacoes"),
    env.DB.prepare("DELETE FROM inscricoes"),
    env.DB.prepare("DELETE FROM cursos"),
    env.DB.prepare("DELETE FROM municipios"),
    env.DB.prepare("DELETE FROM configuracoes"),
    env.DB.prepare(
      `CREATE TRIGGER relacoes_sem_delete BEFORE DELETE ON relacoes
       BEGIN SELECT RAISE(ABORT, 'relação congelada não pode ser excluída'); END`,
    ),
  ]);
}

const DIA = 24 * 60 * 60 * 1000;

export function isoEmDias(dias: number): string {
  return new Date(Date.now() + dias * DIA).toISOString();
}

/** Cria (se não existir) e devolve o id de um município de teste. */
export async function garantirMunicipio(nome = "Município Teste", slug = "municipio-teste"): Promise<number> {
  await env.DB.prepare("INSERT INTO municipios (slug, nome) VALUES (?, ?) ON CONFLICT (slug) DO NOTHING")
    .bind(slug, nome)
    .run();
  const r = await env.DB.prepare("SELECT id FROM municipios WHERE slug = ?").bind(slug).first<{ id: number }>();
  return r!.id;
}

export async function criarCurso(opcoes: {
  slug: string;
  inicio?: number;
  fim?: number;
  vagas?: number | null;
  ativo?: number;
}): Promise<number> {
  const r = await env.DB.prepare(
    `INSERT INTO cursos (slug, titulo, carga_horaria, municipio, municipio_id, inicio_inscricoes, fim_inscricoes, vagas, ativo)
     VALUES (?, ?, 40, 'Município Teste', ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      opcoes.slug,
      `Curso ${opcoes.slug}`,
      await garantirMunicipio(),
      isoEmDias(opcoes.inicio ?? -1),
      isoEmDias(opcoes.fim ?? 10),
      opcoes.vagas ?? null,
      opcoes.ativo ?? 1,
    )
    .first<{ id: number }>();
  return r!.id;
}

export async function inserirInscricao(
  cursoId: number,
  dados: { nome: string; cpf: string; escola?: string; funcao?: string; criadoEm?: string },
): Promise<number> {
  const quando = dados.criadoEm ?? new Date().toISOString();
  const r = await env.DB.prepare(
    `INSERT INTO inscricoes (curso_id, nome, cpf, email, whatsapp, escola, funcao, aceite_lgpd_em, criado_em)
     VALUES (?, ?, ?, 'pessoa@exemplo.com', '85987654321', ?, ?, ?, ?) RETURNING id`,
  )
    .bind(cursoId, dados.nome, dados.cpf, dados.escola ?? "EMEF Exemplo", dados.funcao ?? "Professora", quando, quando)
    .first<{ id: number }>();
  return r!.id;
}

/**
 * Repete a requisição até o limitador responder 429 (ou desistir).
 * O limitador conta em janelas de 1 minuto: se a virada do minuto cair no
 * meio do teste, a contagem recomeça. Por isso não dá para esperar o 429
 * exatamente na 31ª tentativa; basta que ele apareça e nunca antes da 31ª.
 */
export async function ateBloquear(
  fazer: () => Response | Promise<Response>,
  maximo = 100,
): Promise<{ tentativas: number; resposta: Response }> {
  let resposta = await fazer();
  let tentativas = 1;
  while (resposta.status !== 429 && tentativas < maximo) {
    resposta = await fazer();
    tentativas++;
  }
  return { tentativas, resposta };
}

/** Dados do bloco JSON da página "Seu certificado" (o navegador gera o PDF com eles). */
export function dadosDoCertificado(html: string): import("../src/lib/certificado-pdf").DadosCertificadoNavegador {
  const m = html.match(/<script type="application\/json" id="dados-certificado">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Página sem o bloco de dados do certificado.");
  return JSON.parse(m[1]!);
}

/** Dados do bloco JSON da página da relação em PDF (o navegador gera o PDF com eles). */
export function dadosDaRelacao(html: string): import("../src/lib/exportar/pdf").DadosRelacaoNavegador {
  const m = html.match(/<script type="application\/json" id="dados-relacao">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("Página sem o bloco de dados da relação.");
  return JSON.parse(m[1]!);
}
