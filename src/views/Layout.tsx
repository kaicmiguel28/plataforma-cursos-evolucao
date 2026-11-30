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
        <header class="topo">
          <div class="container">
            <a href={admin ? "/admin" : "/"} class="marca">
              {admin ? `${NOME_SITE} · Painel` : NOME_SITE}
            </a>
          </div>
        </header>
        <main class="container">{children}</main>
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
