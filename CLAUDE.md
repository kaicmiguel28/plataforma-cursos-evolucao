# Plataforma de inscrições e certificados — Evolução Consultoria & Assessoria Educacional

Projeto desenvolvido pela KosMik Sistemas Educacionais para a Evolução Consultoria & Assessoria Educacional
(CNPJ 47.918.549/0001-23), que oferece cursos de formação contratados por municípios.
Projeto exclusivo deste cliente.

> **No ar desde 11/12/2026** em https://evolucaoconsultoria.abc.br (conta Cloudflare do
> cliente). Estado da produção, como publicar atualizações e proteção do painel: seção
> **Produção** do `README.md`. Decisões de dez/2026 (aptidão manual, municípios, módulos,
> visual imersivo, certificado): `docs/HANDOFF-visual-e-ajustes.md`; referências em `docs/design/`.

Toda a interface, mensagens de erro e textos do site são em **português do Brasil**.

## O que o sistema faz

1. **Landing page do curso**: apresentação, programação, carga horária, período de inscrição
   e botão de inscrição. Cada curso tem sua própria página (ex.: `/curso/<slug>`).
2. **Formulário de inscrição**: nome completo, CPF, e-mail, WhatsApp, escola, função.
   O município é fixo por curso (definido no cadastro do curso), não é campo do formulário.
   Inclui aceite da política de privacidade (LGPD).
3. **Relação de inscritos**: ao fim do período, gera a lista oficial em PDF (numerada, com
   data/hora de geração) e em planilha (CSV/XLSX). O cliente apresenta essa relação ao
   município como comprovante para receber o pagamento por cursista.
4. **Aptidão ao certificado**: avaliação e requisitos são feitos **fora do site**; o admin
   marca manualmente, por curso, quem está apto. Para curso já realizado, o painel importa a
   lista de **todos os inscritos** colada da planilha (só nome e CPF, `origem = importada`);
   depois o admin marca os aptos na lista de inscritos.
   Opcionalmente o curso exige um **questionário de satisfação** (definido em
   `src/questionarios.ts`) que só o apto vê e responde antes de baixar o certificado.
5. **Certificado automático**: PDF com nome, CPF, curso, carga horária, período, código de
   validação único e assinaturas/modelo fornecidos pelo cliente.
6. **Página pública de validação**: `/validar/<codigo>` confirma se o certificado é autêntico.
7. **Painel administrativo** usado só pelo desenvolvedor (não pelo cliente): cadastrar cursos,
   ver inscritos, gerar a relação, marcar quem está apto ao certificado e liberar certificados.

## Fora do escopo

- **O site NÃO processa pagamentos.** O município paga o cliente diretamente.
  Não integrar gateway de pagamento.
- O cliente não acessa o painel.

## Regras de negócio (importantes — a relação é base de pagamento)

- **CPF**: validar dígitos verificadores; armazenar só números; exibir formatado.
- **Sem duplicidade**: um CPF só pode se inscrever uma vez por curso (constraint no banco).
- **Prazo**: inscrições abrem e fecham automaticamente nas datas do curso
  (fuso America/Fortaleza). Fora do prazo, o formulário fica indisponível.
- **Vagas**: limite opcional de vagas por curso.
- **Congelamento**: ao gerar a relação oficial, registrar data/hora e o total de inscritos;
  a relação congelada não muda mesmo se o admin editar algo depois (guardar snapshot).
- **Regra do certificado**: só recebe quem o admin marcar como **apto** (`concluinte_marcado`),
  pois o certificado diz "concluiu com aproveitamento". As regras `todos_inscritos` e
  `avaliacao_respondida` existem no banco por compatibilidade, mas saem do formulário.
- **Questionário**: com `cursos.questionario` preenchido, o certificado só é emitido depois
  da resposta (tabela `avaliacoes`); as respostas não identificam o cursista no painel/CSV.
- Não há frequência mínima por enquanto. Formato do curso (presencial/online) ainda indefinido.

## Privacidade (LGPD)

- Política de privacidade em página própria, com aceite obrigatório no formulário.
- Na página de validação, mostrar o CPF mascarado (ex.: `***.456.789-**`).
- **Prazo de guarda**: 30 dias após o fim do curso (ou após `cursos.guarda_desde`; Sumé conta de 10/12/2026),
  uma tarefa diária (`src/db/guarda.ts`) apaga e-mail, WhatsApp, escola e função. Nome, CPF, certificado,
  respostas e relação oficial ficam; a relação é congelada antes, se faltar.
- Painel admin protegido; nunca expor lista de inscritos em rota pública.

## Stack

- **Cloudflare Workers** com static assets (hospedagem) + **D1** (banco SQLite).
- **Hono** para as rotas do Worker. Páginas renderizadas no servidor, HTML/CSS simples,
  JavaScript só onde for necessário. Layout responsivo (muitos cursistas usam celular).
- **pdf-lib** para os PDFs, **gerados no navegador** (`src/cliente/`, empacotado em `public/js/`)
  porque passam do limite de 10 ms de CPU do plano gratuito: o certificado (cursista) e a
  relação oficial (painel). O Worker entrega os dados congelados; XLSX e CSV seguem no Worker.
- **Resend** para e-mail de confirmação (opcional). Atenção: o plano grátis tem limite de
  100 e-mails/dia — o site deve funcionar sem depender do e-mail (confirmação na tela e
  certificado baixado pela página do curso informando CPF).
- **Proteção do painel**: Cloudflare Access na rota `/admin` (sem implementar login próprio).
  Enquanto o Access não for configurado (o Zero Trust exige cartão do cliente), vale uma
  **senha provisória** (segredo `ADMIN_SENHA`, HTTP Basic); com o Access configurado, ela deixa
  de valer.
- Desenvolvimento local com `wrangler dev` e D1 local. O site está publicado (cliente
  autorizou em dez/2026); atualizações vão ao ar com `npx wrangler deploy` depois dos testes.

## Contas e custos

- Domínio, conta Cloudflare e conta Resend ficam **no nome do cliente**; o desenvolvedor
  tem acesso de administrador.
- Custo fixo esperado do cliente: domínio .abc.br (~R$ 40/ano). Hospedagem e e-mail nos
  planos gratuitos.

## Modelo de dados (ponto de partida)

- `cursos`: id, slug, titulo, descricao, programacao, carga_horaria, municipio,
  inicio_inscricoes, fim_inscricoes, data_inicio_curso, data_fim_curso, vagas,
  regra_certificado, tipo_avaliacao (online|papel), modelo_certificado, ativo.
- `inscricoes`: id, curso_id, nome, cpf, email, whatsapp, escola, funcao,
  aceite_lgpd_em, criado_em. UNIQUE(curso_id, cpf).
- `avaliacoes`: inscricao_id, nota, respondida_em, respostas (JSON, se online).
- `conclusoes`: inscricao_id, concluinte (bool), marcado_em.
- `certificados`: id, inscricao_id, codigo_validacao (único, difícil de adivinhar), emitido_em.
- `relacoes`: id, curso_id, gerada_em, total_inscritos, snapshot (JSON).

## Fases

1. **Base** — feito.
2. **Painel e relação** — feito.
3. **Certificados** (modelo provisório) — feito.
4. ~~Avaliação online~~ — **removida** do escopo (requisitos são controlados fora do site).
5. **Ajustes de dez/2026** — feito (Etapas 1 a 6 de `docs/HANDOFF-visual-e-ajustes.md`).
6. **Acabamento** — feito: certificado e relação em PDF gerados no navegador, política de privacidade,
   ícone e prévia de compartilhamento.
7. **Publicação** — feito em 11/12/2026: domínio `evolucaoconsultoria.abc.br`, banco D1 com o
   curso de Sumé, tarefa diária de limpeza. Falta trocar a senha provisória do painel pelo
   Cloudflare Access.

## Pendências com o cliente

- Nome e cargo do responsável pela Evolução que assina o certificado.
- Logo da Evolução em alta resolução e assinatura digitalizada do responsável.
- Por município: logo da prefeitura, nome e assinatura do(a) secretário(a) de Educação.
- Confirmar "Sem custo para o cursista" na home; texto "A Evolução"; fotos reais.
- Formato (presencial/online/híbrido) por curso.
- Datas do próximo curso com inscrições pelo site.
- Cartão no Cloudflare Zero Trust (plano Free, sem custo) para trocar a senha provisória do
  painel pelo Access.
