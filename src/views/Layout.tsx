import type { Child } from "hono/jsx";
import { NOME_SITE } from "../config";

type Props = {
  titulo: string;
  children: Child;
  descricao?: string;
  /** Painel admin: sem indexação e com cabeçalho próprio. */
  admin?: boolean;
  /** Página com dados pessoais (ex.: validação): não indexar em buscadores. */
  semIndexacao?: boolean;
  scripts?: string[];
};

export function Layout({ titulo, children, descricao, admin, semIndexacao, scripts }: Props) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{titulo === NOME_SITE ? titulo : `${titulo} — ${NOME_SITE}`}</title>
        {descricao && <meta name="description" content={descricao} />}
        {(admin || semIndexacao) && <meta name="robots" content="noindex, nofollow" />}
        <link rel="stylesheet" href="/css/estilo.css" />
        {scripts?.map((src) => <script src={src} defer></script>)}
      </head>
      <body class={admin ? "admin" : undefined}>
        <a href="#conteudo" class="pular">
          Pular para o conteúdo
        </a>
        <header class="topo">
          <div class="container topo-conteudo">
            <a href={admin ? "/admin" : "/"} class="marca">
              {admin ? `${NOME_SITE} · Painel` : NOME_SITE}
            </a>
            {admin && (
              <nav class="menu-painel" aria-label="Painel">
                <a href="/admin">Cursos</a>
                <a href="/admin/municipios">Municípios</a>
              </nav>
            )}
          </div>
        </header>
        <main id="conteudo" class="container" tabindex={-1}>
          {children}
        </main>
        <footer class="rodape">
          <div class="container">
            <a href="/privacidade">Política de privacidade</a>
          </div>
        </footer>
      </body>
    </html>
  );
}

/** Texto com quebras de linha → parágrafos (sem interpretar HTML). */
export function Paragrafos({ texto }: { texto: string }) {
  if (!texto) return null;
  return (
    <>
      {texto.split(/\n{2,}|\n/).map((p) => (p ? <p>{p}</p> : null))}
    </>
  );
}
