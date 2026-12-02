-- Etapa 6 (certificado final). Só acréscimos.

-- Configurações gerais editáveis pelo painel (chave → valor).
-- Hoje: evolucao_assinatura_chave (assinatura digitalizada da Evolução,
-- arquivo na tabela arquivos).
CREATE TABLE configuracoes (
  chave         TEXT PRIMARY KEY CHECK (chave GLOB '[a-z_]*'),
  valor         TEXT,
  atualizado_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- A assinatura da Evolução também fica congelada na emissão.
ALTER TABLE certificados ADD COLUMN evolucao_assinatura_chave TEXT;
