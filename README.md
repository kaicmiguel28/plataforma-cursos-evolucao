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

Não há script de deploy de propósito: nada é publicado até o cliente autorizar.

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

## Publicação (somente quando o cliente autorizar)

Tudo fica na conta Cloudflare **do cliente**, com o desenvolvedor como administrador.

### Antes de começar

- [ ] Autorização do cliente para publicar
- [ ] Domínio registrado (registro.br) e com os nameservers apontando para a Cloudflare
- [ ] Textos em `src/config.ts` preenchidos (responsável pela Evolução, dados da política de
      privacidade) e `PRIVACIDADE.provisoria` trocado para `false`
- [ ] Assinatura da Evolução enviada em `/admin/evolucao` (depois de publicar)
- [ ] Cada município com logo da prefeitura, nome e assinatura do(a) secretário(a) em
      `/admin/municipios` (o painel avisa o que falta antes de liberar os certificados)
- [ ] `npm test` e `npm run typecheck` passando

### 1. Banco de dados

```sh
npx wrangler login                          # entrar na conta do cliente
npx wrangler d1 create plataforma-cursos    # copie o database_id para o wrangler.jsonc
npx wrangler d1 migrations apply DB --remote
```

Não rode o `seeds/dev.sql` em produção: os cursos reais são cadastrados pelo painel.

### 2. Domínio

No `wrangler.jsonc`, adicione a rota do domínio:

```jsonc
"routes": [{ "pattern": "seudominio.com.br", "custom_domain": true }]
```

`workers_dev` e `preview_urls` continuam `false`, para que o site só exista no domínio (onde o
Access protege o painel).

### 3. Cloudflare Access no /admin

1. Painel Cloudflare → **Zero Trust** → escolha o nome da equipe (ex.: `minhaequipe`).
2. **Access → Applications → Add an application → Self-hosted**:
   - domínio `seudominio.com.br`, caminho `admin` (cobre `/admin` e tudo abaixo);
   - política **Allow** com o e-mail do desenvolvedor (login por código enviado ao e-mail).
3. Copie a **Application Audience (AUD) Tag** da aplicação.
4. Preencha no `wrangler.jsonc`:
   - `ACCESS_TEAM_DOMAIN`: `https://minhaequipe.cloudflareaccess.com`
   - `ACCESS_AUD`: a AUD Tag copiada

Sem esses dois valores o painel responde 403 para todos (falha segura).

### 4. Publicar

```sh
npm run types && npm run typecheck && npm test
npx wrangler deploy
```

### 5. Conferir depois de publicar

- [ ] `https://seudominio.com.br/admin` pede login do Access; depois do login, o painel abre
- [ ] Sem login (aba anônima), `/admin` não mostra nada
- [ ] Página de um curso abre no celular e a inscrição funciona
- [ ] Certificado de teste gerado e baixado no celular (Android e iPhone)
- [ ] Link de um curso colado no WhatsApp mostra título e imagem
- [ ] `/privacidade` sem o aviso de texto provisório
- [ ] Curso de Sumé com "Contar o prazo de guarda a partir de" = 10/12/2026
- [ ] Tarefa diária ativa (painel Cloudflare → Worker → Settings → Trigger events)
- [ ] `https://seudominio.com.br/robots.txt` bloqueia `/admin` e `/validar`

### Backup

O D1 guarda o histórico recente (Time Travel) e permite restaurar a um ponto anterior. Para uma
cópia completa em arquivo:

```sh
npx wrangler d1 export DB --remote --output backup-AAAA-MM-DD.sql
```

Faça uma cópia ao fim de cada período de inscrições e depois de gerar cada relação oficial.
