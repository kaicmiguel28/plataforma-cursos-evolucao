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
| `npm run typecheck`  | Verificação de tipos (Worker e código do navegador) |
| `npm run build:cliente` | Empacota os geradores de PDF do navegador em `public/js/certificado.js` e `public/js/relacao.js` (roda sozinho antes do `wrangler dev` e do deploy) |
| `npm run types`      | Regenera `worker-configuration.d.ts` após mudar o `wrangler.jsonc` |
| `npm run assets`     | Copia as fontes (Sora, Atkinson Hyperlegible) para `public/fonts/` e gera as versões das fotos, da logo, os ícones do site e a imagem de compartilhamento (rodar após trocar fotos ou logo) |

Não há script de deploy de propósito: a publicação é manual (ver **Produção**).

## Estrutura

```
migrations/      SQL do D1 (uma migration por fase)
seeds/dev.sql    dados de exemplo para desenvolvimento
public/          CSS (fontes.css; site.css: site público; painel.css: painel), JS, fontes e imagens
src/index.tsx    app Hono, middlewares de segurança, páginas de erro
src/rotas/       rotas públicas e do /admin
src/views/       páginas em JSX renderizadas no servidor
src/lib/         CPF, datas (fuso America/Fortaleza), validação, PDFs, Access, limite de tentativas
src/db/          consultas ao D1
src/cliente/     código que roda no navegador (gera os PDFs do certificado e da relação)
public/certificado/  fontes TTF e logo usadas no PDF do certificado
test/            testes unitários e de integração
```

## PDFs gerados no navegador

O PDF do certificado é montado **no navegador do cursista**, não no Worker. Embutir as fontes
custa ~100 ms de CPU, e o plano gratuito do Workers permite 10 ms por requisição. O Worker só
confere o CPF, emite o código e entrega os dados congelados (com logo e assinaturas em base64)
na página “Seu certificado”; `public/js/certificado.js` baixa as fontes de `public/certificado/`
e gera o PDF com o mesmo código dos testes (`src/lib/certificado-pdf.ts`).

O **PDF da relação de inscritos** (painel) segue o mesmo caminho: no Worker ele levava ~20 ms com
100 inscritos e ~50 ms com 300. A rota `/admin/relacoes/:id/pdf` devolve uma página com o snapshot
congelado e `public/js/relacao.js` gera o arquivo (`src/lib/exportar/pdf.ts`). O XLSX (~5 ms com
300 inscritos) e o CSV continuam sendo gerados no Worker.

## Produção

Publicado em **11/12/2026**, com autorização do cliente, em **https://evolucaoconsultoria.abc.br**
(o `www` também atende). Tudo fica na conta Cloudflare **do cliente** (conta da Evolução),
com o desenvolvedor como Super Administrator.

| Item | Valor |
|------|-------|
| Conta Cloudflare | `account_id` fixado no `wrangler.jsonc` (evita publicar em outra conta) |
| Worker | `plataforma-cursos` (sem URL `*.workers.dev` nem de preview) |
| Banco D1 | `plataforma-cursos`, região ENAM (`database_id` no `wrangler.jsonc`) |
| Domínio | `evolucaoconsultoria.abc.br`, registrado no registro.br, DNS na Cloudflare (plano Free) |
| Rotas | custom domain para a raiz e o `www`, com `zone_name` explícito (a Cloudflare não deduz a zona de um `.abc.br`) |
| Tarefa diária | `0 6 * * *` (3h de Fortaleza): limpeza dos contatos vencidos |
| Painel `/admin` | senha provisória (ver abaixo) |

Dados iniciais: o curso de Sumé (69 cursistas aptos, módulos, logos e assinaturas) foi enviado ao
banco de produção a partir do banco local, uma única vez.

### Publicar uma atualização

```sh
npm run typecheck && npm test
npx wrangler deploy
```

Para mudar dados em produção sem o painel, use `npx wrangler d1 execute plataforma-cursos --remote`
(com cuidado: não há desfazer além do Time Travel). Migrations novas:
`npx wrangler d1 migrations apply plataforma-cursos --remote`.

> O D1 local é guardado por `database_id`. Ao trocar o ID no `wrangler.jsonc` (como na
> publicação), o `wrangler dev` passa a abrir um banco vazio; copie o `.sqlite` antigo de
> `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/` para o nome novo.

### Proteção do painel

**Hoje: senha provisória.** O Cloudflare Zero Trust (Access) exige um cartão de crédito do cliente,
mesmo no plano gratuito, e isso ainda não foi combinado. Enquanto `ACCESS_TEAM_DOMAIN` e
`ACCESS_AUD` estiverem vazios, o `/admin` pede usuário `admin` e a senha guardada no segredo
`ADMIN_SENHA` (HTTP Basic, só por HTTPS, limite de tentativas erradas por IP). Para trocar a senha:

```sh
npx wrangler secret put ADMIN_SENHA    # mínimo de 20 caracteres
```

**Depois: Cloudflare Access.** Quando o cliente cadastrar o cartão no Zero Trust:

1. Zero Trust → escolha o nome da equipe (ex.: `evolucao`).
2. **Controles de acesso → Aplicativos → Adicionar → Auto-hospedado**:
   - `evolucaoconsultoria.abc.br` e `www.evolucaoconsultoria.abc.br`, caminho `admin`;
   - política **Permitir** com o e-mail do desenvolvedor (login por código enviado ao e-mail).
3. Preencha no `wrangler.jsonc` `ACCESS_TEAM_DOMAIN` (`https://<equipe>.cloudflareaccess.com`) e
   `ACCESS_AUD` (Application Audience Tag) e publique. A senha provisória deixa de valer sozinha;
   depois apague o segredo com `npx wrangler secret delete ADMIN_SENHA`.

### Conferido no ar (11/12/2026)

- [x] Home, página de Sumé, `/validar` e `/privacidade` respondem; `www` também
- [x] CPF fora da lista recebe a mensagem certa; código de validação inexistente dá 404
- [x] `/admin` sem senha ou com senha errada dá 401; `http://` redireciona para `https://`
- [x] HSTS e Content-Security-Policy ativos
- [x] Cursistas já baixando certificado e respondendo o questionário
- [x] "Always Use HTTPS" ligado na Cloudflare (SSL/TLS → Edge Certificates): `http://` redireciona com 301 para `https://` (conferido em 14/12/2026)
- [ ] Web Analytics desligado (o script injetado é bloqueado pela CSP e só gera aviso no console)

### Backup

O D1 guarda o histórico recente (Time Travel) e permite restaurar a um ponto anterior. Para uma
cópia completa em arquivo:

```sh
npx wrangler d1 export plataforma-cursos --remote --output backup-AAAA-MM-DD.sql
```

Faça uma cópia ao fim de cada período de inscrições e depois de gerar cada relação oficial. O
arquivo contém dados pessoais: guarde fora do repositório.