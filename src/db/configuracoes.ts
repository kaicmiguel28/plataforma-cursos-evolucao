/** Chaves de configuração conhecidas (tabela configuracoes). */
export type ChaveConfig = "evolucao_assinatura_chave";

export async function lerConfig(db: D1Database, chave: ChaveConfig): Promise<string | null> {
  const r = await db.prepare("SELECT valor FROM configuracoes WHERE chave = ?").bind(chave).first<{ valor: string | null }>();
  return r?.valor ?? null;
}

export async function definirConfig(db: D1Database, chave: ChaveConfig, valor: string | null): Promise<void> {
  await db
    .prepare(
      `INSERT INTO configuracoes (chave, valor, atualizado_em) VALUES (?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizado_em = excluded.atualizado_em`,
    )
    .bind(chave, valor)
    .run();
}
