# Plataforma de inscrições e certificados — [NOME DO CLIENTE]

Projeto desenvolvido pela KM Info Soluções para um cliente que oferece cursos de formação
contratados por municípios. Projeto exclusivo deste cliente.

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
4. **Avaliação final com nota**: a nota fica registrada, mas **não aparece no certificado**.
   Ainda não definido se será online (no site) ou em papel (admin lança as notas).
5. **Certificado automático**: PDF com nome, CPF, curso, carga horária, período, código de
   validação único e assinaturas/modelo fornecidos pelo cliente.
6. **Página pública de validação**: `/validar/<codigo>` confirma se o certificado é autêntico.
7. **Painel administrativo** usado só pelo desenvolvedor (não pelo cliente): cadastrar cursos,
   ver inscritos, gerar a relação, lançar notas/conclusão e liberar certificados.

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
- **Regra do certificado configurável por curso** (o cliente ainda não definiu):
  - `todos_inscritos` — todo inscrito recebe;
  - `avaliacao_respondida` — recebe quem respondeu a avaliação;
  - `concluinte_marcado` — recebe quem o admin marcar como concluinte.
- Não há frequência mínima por enquanto. Formato do curso (presencial/online) ainda indefinido.

## Privacidade (LGPD)

- Política de privacidade em página própria, com aceite obrigatório no formulário.
- Na página de validação, mostrar o CPF mascarado (ex.: `***.456.789-**`).
- Painel admin protegido; nunca expor lista de inscritos em rota pública.

## Stack

- **Cloudflare Workers** com static assets (hospedagem) + **D1** (banco SQLite).
- **Hono** para as rotas do Worker. Páginas renderizadas no servidor, HTML/CSS simples,
  JavaScript só onde for necessário. Layout responsivo (muitos cursistas usam celular).
- **pdf-lib** para gerar certificados e a relação em PDF no próprio Worker.
- **Resend** para e-mail de confirmação (opcional). Atenção: o plano grátis tem limite de
  100 e-mails/dia — o site deve funcionar sem depender do e-mail (confirmação na tela e
  certificado baixado pela página do curso informando CPF).
- **Proteção do painel**: Cloudflare Access na rota `/admin` (sem implementar login próprio).
- Desenvolvimento local com `wrangler dev` e D1 local. **Não publicar nada** até o cliente
  autorizar.

## Contas e custos

- Domínio, conta Cloudflare e conta Resend ficam **no nome do cliente**; o desenvolvedor
  tem acesso de administrador.
- Custo fixo esperado do cliente: domínio .com.br (~R$ 40/ano). Hospedagem e e-mail nos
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

1. **Base**: estrutura do projeto, banco, cadastro de curso (via admin ou seed),
   landing page do curso, formulário com validação de CPF, duplicidade e prazo.
2. **Painel e relação**: lista de inscritos, busca, exportação PDF + planilha, congelamento.
3. **Certificados**: modelo em PDF, código de validação, página `/validar`, emissão
   conforme a regra do curso, download pelo cursista informando o CPF.
4. **Avaliação**: online ou lançamento manual de notas (depende da resposta do cliente).
5. **Acabamento**: política de privacidade, testes, e publicação quando o cliente autorizar.

## Pendências com o cliente

- Curso presencial ou online?
- Quem recebe o certificado (regra acima)?
- Avaliação online ou em papel? Formato das questões? (Fase 4 aguarda essa resposta.
  Já decidido: nota inteira de 0 a 100.)
- Datas do primeiro curso (inscrições não abrem antes de janeiro/2027).
- Logo, cores, modelo de certificado e assinaturas (o cliente já tem).
- Domínio (ainda não registrado).
