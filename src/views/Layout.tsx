import type { Child } from "hono/jsx";

type Props = {
  titulo: string;
  children: Child;
  /** Compatibilidade: todo uso deste layout é no painel. */
  admin?: boolean;
  /** Item do menu marcado como página atual. */
  secao?: "cursos" | "municipios" | "evolucao";
  scripts?: string[];
};

/**
 * Layout do painel administrativo (tema claro, painel.css). O site público
 * usa views/site/LayoutSite.tsx.
 */
export function Layout({ titulo, children, secao = "cursos", scripts }: Props) {
  const atual = (s: Props["secao"]) => (secao === s ? "page" : undefined);
  return (
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{`${titulo} — Painel Evolução`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="stylesheet" href="/css/fontes.css" />
        <link rel="stylesheet" href="/css/painel.css" />
        {scripts?.map((src) => <script src={src} defer></script>)}
      </head>
      <body>
        <a href="#conteudo" class="pular">
          Pular para o conteúdo
        </a>
        <header class="topo">
          <div class="container topo-conteudo">
            <a href="/admin" class="marca">
              <span class="selo">
                <img src="/img/marca/logo-evolucao-160.png" alt="Evolução" width={53} height={40} />
              </span>
              Painel
            </a>
            <nav class="menu-painel" aria-label="Painel">
              <a href="/admin" aria-current={atual("cursos")}>
                Cursos
              </a>
              <a href="/admin/municipios" aria-current={atual("municipios")}>
                Municípios
              </a>
              <a href="/admin/evolucao" aria-current={atual("evolucao")}>
                Evolução
              </a>
              <a href="/" target="_blank" rel="noopener" class="link-externo">
                Ver site
              </a>
            </nav>
          </div>
        </header>
        <main id="conteudo" class="container" tabindex={-1}>
          {children}
        </main>
        <footer class="rodape">
          <div class="container">Painel administrativo · uso interno</div>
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
