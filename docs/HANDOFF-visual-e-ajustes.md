# Handoff — visual, municípios, aptidão e certificado

Documento escrito fora do Claude Code (design e decisões com o cliente, nov–dez/2026).
Leia junto com o `CLAUDE.md`. Ele descreve **o que mudar** no sistema que já existe; a base
(inscrição, relação congelada, certificados com código e QR, Access no `/admin`, testes) está
boa e **não deve ser refeita**.

## Como executar

- Faça **uma etapa por vez**, na ordem abaixo. Ao fim de cada etapa: `npm run typecheck` e
  `npm test` passando, testes novos para o que mudou, e um resumo do que foi feito.
- Antes de cada etapa, mostre o plano (arquivos, migrations, telas) e espere o ok.
- **Não publique nada.** Não rode `wrangler deploy`.
- Migrations novas são **aditivas** (nunca editar as antigas). Dados já existentes precisam
  continuar funcionando (inclusive relações e certificados já emitidos, que são congelados).
- Referências visuais ficam em `docs/design/*.html` (abra no navegador). São **referência**,
  não código para copiar: o site é renderizado no servidor com Hono/JSX e CSS em `public/`.

## Decisões já tomadas

| Tema | Decisão |
| --- | --- |
| Cliente | Evolução Consultoria & Assessoria Educacional — CNPJ 47.918.549/0001-23 — Rua Professora Genuína Pessoa, 519, Gurjão-PB — evolucao.consultoria.net@gmail.com |
| Escopo | Vários cursos, em vários municípios, num endereço geral. O cursista escolhe o município e o curso. |
| Pagamento | Fora do site (município paga o cliente). Nada muda aqui. |
| Avaliação e requisitos | Definidos **presencialmente**, fora do site. O admin marca à mão quem está apto. **Não haverá avaliação online** (a antiga Fase 4 sai do escopo). |
| Importação de planilha | **Não fazer** por enquanto (o cliente ainda não tem modelo padrão). |
| Texto do certificado | "concluiu com aproveitamento" → só recebe quem for marcado como apto. |
| Assinaturas | Secretário(a) de Educação **do município do curso** + Evolução. |
| Logos no certificado | Evolução + prefeitura do município do curso. |
| Verso do certificado | Sim: conteúdo programático por módulo, com carga horária. |
| Visual do site público | **Opção B — imersiva** (`docs/design/home-imersiva.html`). |
| Visual do painel | Claro (ferramenta de trabalho): `docs/design/painel-*.html`. |
| Layout do certificado | **Pendente** — o cliente escolhe entre as opções 1, 2 e 3 (`docs/design/certificado-opcao*.html`). Os dados e regras abaixo valem para qualquer uma. |

---

## Etapa 1 — Aptidão ao certificado (painel)

O sistema já tem a regra `concluinte_marcado` com checkbox na lista de inscritos. Ajustar:

1. Novos cursos nascem com `regra_certificado = 'concluinte_marcado'`. Remover
   `todos_inscritos` e `avaliacao_respondida` do **formulário** de curso (manter os valores no
   banco/CHECK para não quebrar dados antigos; cursos antigos com essas regras continuam
   funcionando até serem editados).
2. Na lista de inscritos do curso: coluna **"Apto ao certificado"**, botão **"Salvar aptos"**,
   botões **"Marcar todos"** e **"Desmarcar todos"** (podem ser JS simples em `public/js/`,
   respeitando a CSP: nada inline), e contador **"32 inscritos · 25 aptos"**.
3. Textos do painel e do site: trocar "concluinte" por "apto" onde aparecer ao usuário.
4. A tabela `avaliacoes` e o código ligado a ela podem ficar, sem interface. Atualizar o
   `CLAUDE.md` (Fase 4 removida).

## Etapa 2 — Municípios como cadastro próprio

Hoje `cursos.municipio` é texto. O certificado precisa de logo da prefeitura, nome/cargo do(a)
secretário(a) e a assinatura dele(a), e vários cursos podem ser do mesmo município.

- Nova tabela `municipios`: `id`, `slug` (único), `nome`, `uf` (padrão `PB`),
  `secretario_nome`, `secretario_cargo` (padrão "Secretário(a) Municipal de Educação"),
  `logo_chave`, `assinatura_chave` (arquivos, ver abaixo), `criado_em`, `atualizado_em`.
- `cursos.municipio_id` (FK). Migration que cria um município para cada texto distinto já
  existente em `cursos.municipio` e liga os cursos. Manter a coluna antiga até tudo migrar.
- Painel: menu **Municípios** (lista, novo, editar) e seleção do município no form do curso.
- **Arquivos (logo e assinatura):** recomendo **R2** (binding `ARQUIVOS`; plano gratuito cobre
  com folga). Upload pelo painel, só **PNG ou JPEG**, até 1 MB, validar o tipo pelos bytes (não
  pela extensão). **Não aceitar SVG** (risco de script). Servir por rota do Worker com
  `Cache-Control` longo e nome de arquivo com hash. Se preferir não usar R2 agora, a
  alternativa é guardar no D1 como BLOB (até ~1 MB) — explique a escolha antes de implementar.
- A assinatura da Evolução é fixa: nome, cargo e imagem em `src/config.ts` / arquivo em
  `public/img/marca/` (o arquivo ainda não existe; deixar o caminho preparado).
- Home e filtros passam a usar `municipios` (lista de municípios **com cursos ativos**).

## Etapa 3 — Dados do curso para o certificado

1. **Programação em módulos:** trocar o texto livre (um item por linha) por módulos com
   `ordem`, `tema` e `carga_horaria` (tabela `modulos` ou JSON validado — escolha e justifique).
   No form do curso: adicionar/remover/reordenar módulos. Validar que **a soma das cargas
   horárias = carga horária do curso**; avisar no form quando não bater.
   Migrar a programação antiga: cada linha vira um módulo sem carga horária (o form exige
   preencher ao editar).
2. **Texto complementar** do curso (opcional, até ~500 caracteres): o 2º parágrafo do
   certificado (modalidade, base legal etc.).
3. **Imagem de capa** do curso (opcional, mesmo esquema de arquivos da Etapa 2), usada nos
   cartões da home e no topo da página do curso. Sem capa → usar uma das fotos de
   `public/img/fotos/` (escolha estável por curso, ex.: `id % 5`).
4. **Formatação** (funções puras, com testes):
   - número por extenso até 999: `180` → "180 (cento e oitenta) horas"; `1` → "1 (uma) hora".
   - período por mês: mesmo mês → "em julho de 2026"; meses diferentes → "no período de
     julho a setembro de 2026"; anos diferentes → "de novembro de 2026 a fevereiro de 2027".
   - data por extenso (já existe): "10 de novembro de 2026".
5. **Congelamento:** ao emitir o certificado, guardar também (snapshot): módulos, texto
   complementar, nome e UF do município, nome e cargo do(a) secretário(a) e as chaves dos
   arquivos de logo/assinatura **daquele momento**. Trocar o secretário depois não altera
   certificados já emitidos.

## Etapa 4 — Visual do site público (Opção B — imersiva)

Referência: `docs/design/home-imersiva.html` (abra no navegador e redimensione: ela é
responsiva). Para a página do curso, use a **estrutura** de `docs/design/curso-estrutura.html`
com o **visual** da home imersiva (ver "Página do curso" abaixo).

### Sistema visual

- Cores: marinho `#07192A` (fundo escuro), `#0B2A3F` (marinho), `#0E2638` (cartões no escuro),
  `#0A6A9E` (azul de ação/links no claro), `#0B8BC8`, `#33B9EA` (destaque/botões no escuro),
  `#7FD0F5`, texto claro secundário `#C8DCE8`, fundo claro `#F3F8FB`, texto `#1C2126`,
  texto secundário `#4B5563`. Alerta de prazo: fundo `#FDBA74`, texto `#431407`.
- Fontes: **Sora** (títulos, 700–800) e **Atkinson Hyperlegible** (texto, 400/700).
  **Hospedar localmente** em `public/fonts/` (woff2, subsets latin + latin-ext) com
  `font-display: swap` — a CSP atual (`default-src 'self'`) bloqueia Google Fonts, e manter
  tudo próprio é melhor para privacidade.
- Público com ~50 anos: texto base **≥ 17–19px**, botões ≥ 44px de altura, contraste AA.
- Raios: cartões 28px, botões e chips 999px (pílula), campos 14px.
- Elemento gráfico da marca: os **arcos segmentados** da logo (SVG inline, ver referência).

### Home (`/`)

1. **Topo escuro** com o mosaico de 3 colunas de fotos levemente inclinado (−4°) à direita,
   degradê por cima para o texto ficar legível, logo da Evolução num "selo" branco, menu.
2. Título em caixa alta "Formação que **transforma** a sala de aula" (palavra em `#33B9EA`),
   barrinha de destaque, subtítulo e o **seletor de município** em pílula branca + "Ver cursos".
   Pode ser um `<form method="get">` com `<select name="municipio">` — funciona sem JS.
3. **Inscrições abertas:** chips de município (links `?municipio=slug`, o ativo em branco) e
   cartões com foto, município sobre a foto, título, carga horária/modalidade, "Inscrições
   até DD/MM" e botão "Inscrever-se →". Selo laranja **"Encerra em N dias"** quando faltarem
   ≤ 5 dias (calcular no servidor, fuso America/Fortaleza). Cursos "em breve" podem aparecer
   numa seção separada ou com selo "Abre em DD/MM". Encerrados não aparecem na home.
4. **Como funciona** (fundo claro): grade em blocos de tamanhos diferentes — foto grande
   (passo 1), bloco azul com exemplo de protocolo (passo 2), bloco branco (passo 3) e bloco
   marinho com mini certificado + QR ilustrativo (passo 4). No celular, tudo em 1 coluna.
5. **Certificados** (fundo escuro): dois formulários — baixar pelo CPF e validar pelo código.
   O download por CPF hoje é por curso (`/curso/:slug/certificado`); aqui crie uma rota geral
   que, para o CPF informado, **lista os cursos com certificado liberado** e oferece o download
   de cada um. Aplicar o mesmo limite de tentativas e **não revelar** se um CPF está inscrito
   em cursos sem certificado.
6. **A Evolução:** foto em largura total com degradê e texto à direita.
7. Rodapé escuro com logo, contato, "Validar certificado" e "Política de privacidade".

### Página do curso (`/curso/:slug`)

Mesma estrutura de hoje (e de `curso-estrutura.html`), no visual imersivo:
- Topo escuro com a capa do curso (ou foto padrão) com degradê; município e situação em
  chips; título; carga horária e período; à direita, **cartão do prazo** com a data grande,
  "às 23h59", barra de vagas restantes (se houver limite) e botão "Fazer minha inscrição".
  O prazo deve ter destaque equivalente ao título.
- "Sobre o curso" e "Conteúdo programático" (módulos numerados com carga horária).
- Formulário de inscrição em seção própria, centralizado, largura máx. ~720px; no PC, campos
  curtos lado a lado (CPF + WhatsApp, Escola + Função).
- Bloco de certificado só quando liberado (como hoje).
- Estados "em breve", "encerradas" e "esgotadas" com o mesmo cuidado visual.

### Demais páginas

Confirmação de inscrição (com protocolo em destaque), `/validar` e `/validar/:codigo`,
`/privacidade` e páginas de erro: mesmo cabeçalho/rodapé e tokens.

### Movimento (opcional, só CSS)

Transições de 150–300ms em hover/foco (botões escurecem levemente, cartões sobem 4–6px,
foto do cartão aproxima 5%), entrada suave do topo (~450ms) e barras de vagas enchendo.
Tudo desligado em `@media (prefers-reduced-motion: reduce)`. Sem bibliotecas de animação.

### Imagens

- `public/img/marca/logo-evolucao.png` — logo enviada pelo cliente (fundo transparente).
- `public/img/fotos/*.jpg` — fotos do Pexels (licença gratuita, uso comercial permitido,
  sem obrigação de crédito): `professora` (16160869), `biblioteca` (32218711, Glória do
  Goitá-PE), `menino` (32218635), `palestra` (29708279), `oficina` (29708257). São
  **provisórias**: o ideal é trocar por fotos reais de formações da Evolução. Em `oficina.jpg`
  aparecem caixas de tênis de marca na mesa — evitar recortes que as mostrem.
- Gerar versões redimensionadas (ex.: 800px e 1600px, WebP + JPEG) e usar `srcset`/`sizes`
  e `loading="lazy"` fora do topo.

## Etapa 5 — Visual do painel (claro)

Referências: `docs/design/painel-cursos.html` e `docs/design/painel-curso.html`.
- Cabeçalho marinho com logo e "Painel"; fundo `#F4F7FA`; cartões brancos com raio 20–24px.
- Lista de cursos: resumo no topo (cursos abertos, inscritos nos abertos, relações pendentes),
  busca, **filtro por município** e por situação, barra inscritos/vagas e o aviso
  **"Encerradas · gerar relação"** quando o curso encerrou sem relação gerada.
- Curso: resumo (inscritos, relações, certificados), lista de inscritos com busca e a coluna
  "Apto ao certificado" (Etapa 1), e lado a lado os blocos "Relação oficial" e "Certificados".

## Etapa 6 — Certificado (aguardando o cliente escolher o layout)

Fazer **depois** da escolha. Enquanto isso, as Etapas 2 e 3 já deixam os dados prontos.

- Referências: `certificado-opcao1-*` (limpa, faixa lateral), `certificado-opcao2-*` (moldura
  geométrica, cartão branco central) e `certificado-opcao3-*` (faixa superior com padrão de
  arcos). A4 paisagem, frente e verso.
- Frente: logos Evolução + prefeitura; "CERTIFICADO"; "Certificamos que"; **NOME** em destaque
  (diminuir a fonte automaticamente se não couber em uma linha); texto:
  > portador(a) do CPF nº 000.000.000-00, **concluiu com aproveitamento** o **{curso}**,
  > realizado {período por mês}, com carga horária total de **{N} ({por extenso}) horas**.

  depois o texto complementar do curso; local e data ("{Município}-PB, 10 de novembro de
  2026."); duas assinaturas (imagem + linha + nome + cargo): secretário(a) do município e
  Evolução (nome da empresa + CNPJ); **rodapé** separado por linha com dados da Evolução à
  esquerda e, à direita, código de validação + "Valide em {domínio}/validar" + QR code.
- Verso: nome do curso, "Conteúdo programático", total de horas em destaque, tabela de módulos
  (nº, tema, carga horária, total) e rodapé com nome do cursista + código.
- Fontes **Sora** e **Atkinson Hyperlegible** embutidas no PDF (`@pdf-lib/fontkit` + arquivos
  TTF importados no Worker); manter a acentuação correta (hoje usa WinAnsi).
- Desenhar fundos/formas com primitivas do pdf-lib (ou uma imagem de fundo por opção) —
  o PDF deve ficar leve (< 500 KB) e imprimir bem.
- A nota/aptidão nunca aparece no certificado.

## Pendências com o cliente

- Qual layout de certificado (1, 2 ou 3).
- Logo da Evolução em alta resolução (de preferência vetorial), assinatura digitalizada do
  responsável pela Evolução, nome e cargo.
- Por município: logo da prefeitura, nome do(a) secretário(a) e assinatura digitalizada.
- Confirmar a frase "Sem custo para o cursista" exibida na home.
- Texto "A Evolução" e fotos reais das formações.
- Formato presencial/online/híbrido por curso (pode virar um campo "modalidade").
- Domínio (ainda não registrado) e datas do primeiro curso (não antes de janeiro/2027).
