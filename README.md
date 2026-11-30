# Plataforma de inscrições e certificados

Cloudflare Workers + D1 + Hono. Veja o [CLAUDE.md](CLAUDE.md) para escopo e regras de negócio.

## Rodar localmente

Requer Node.js 22+.

```sh
npm install
cp .dev.vars.example .dev.vars   # AMBIENTE=desenvolvimento (libera /admin localmente)
npm run db:resetar               # cria o D1 local, aplica migrations e carrega o seed
npm run dev                      # http://localhost:8787
```

- Página de curso: `/curso/formacao-alfabetizacao` (seed)
- Painel: `/admin`

## Scripts

| Comando              | O que faz                                          |
| -------------------- | -------------------------------------------------- |
| `npm run dev`        | `wrangler dev` com D1 local                        |
| `npm run db:migrar`  | Aplica migrations pendentes no D1 local            |
| `npm run db:seed`    | Recarrega os dados de exemplo (apaga os atuais; falha se já houver relação gerada — use `db:resetar`) |
| `npm run db:resetar` | Apaga o D1 local e recria do zero                  |
| `npm test`           | Testes (Vitest dentro do runtime do Workers)       |
| `npm run typecheck`  | Verificação de tipos                               |
| `npm run types`      | Regenera `worker-configuration.d.ts` após mudar o `wrangler.jsonc` |

Não há script de deploy de propósito: nada é publicado até o cliente autorizar.

## Estrutura

```
migrations/      SQL do D1 (uma migration por fase)
seeds/dev.sql    dados de exemplo para desenvolvimento
public/          CSS e JS estáticos
src/index.tsx    app Hono, middlewares de segurança, páginas de erro
src/rotas/       rotas públicas e do /admin
src/views/       páginas em JSX renderizadas no servidor
src/lib/         CPF, datas (fuso America/Fortaleza), validação
src/db/          consultas ao D1
test/            testes unitários e de integração
```
