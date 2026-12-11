import type { Child } from "hono/jsx";
import { DESENVOLVEDOR, EVOLUCAO, NOME_SITE } from "../../config";

type Props = {
  titulo: string;
  children: Child;
  descricao?: string;
  /** Página com dados pessoais (ex.: validação): não indexar. */
  semIndexacao?: boolean;
  /** Cabeçalho por cima do topo escuro da página (home e curso). */
  cabecalhoSobreposto?: boolean;
  /** Página de fundo claro (ex.: privacidade): ajusta cores de links. */
  claro?: boolean;
  scripts?: string[];
  /** Botão do cabeçalho: "Inscrições abertas" só quando há curso aberto; senão, o certificado. */
  inscricoesAbertas?: boolean;
  /**
   * Prévia do link ao compartilhar (WhatsApp etc.). Os endereços precisam ser
   * absolutos, por isso a rota informa a origem do site.
   */
  compartilhar?: { origem: string; caminho: string; imagem?: string };
};

/** Imagem padrão da prévia (gerada por scripts/preparar-assets.mjs). */
export const IMAGEM_COMPARTILHAR = "/img/compartilhar.jpg";

const LOGO = "/img/marca/logo-evolucao-160.png";

/** Ícone de menu (três linhas). */
function IconeMenu() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function Links() {
  return (
    <>
      <a href="/#cursos">Cursos</a>
      <a href="/#sobre">Quem somos</a>
      <a href="/#como">Como funciona</a>
      <a href="/#certificados">Certificados</a>
    </>
  );
}

/** Layout do site público (visual imersivo). O painel usa views/Layout.tsx. */
export function LayoutSite({
  titulo,
  children,
  descricao,
  semIndexacao,
  cabecalhoSobreposto,
  claro,
  scripts,
  inscricoesAbertas,
  compartilhar,
}: Props) {
  return (
    <html lang="pt-BR">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{titulo === NOME_SITE ? `${NOME_SITE} — Evolução` : `${titulo} — Evolução`}</title>
        {descricao && <meta name="description" content={descricao} />}
        {semIndexacao && <meta name="robots" content="noindex, nofollow" />}
        <meta name="theme-color" content="#07192A" />
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <link rel="icon" href="/favicon-48.png" type="image/png" sizes="48x48" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        {compartilhar && (
          <>
            <meta property="og:type" content="website" />
            <meta property="og:locale" content="pt_BR" />
            <meta property="og:site_name" content={EVOLUCAO.nome} />
            <meta property="og:title" content={titulo} />
            {descricao && <meta property="og:description" content={descricao} />}
            <meta property="og:url" content={compartilhar.origem + compartilhar.caminho} />
            <meta property="og:image" content={compartilhar.origem + (compartilhar.imagem ?? IMAGEM_COMPARTILHAR)} />
            <meta name="twitter:card" content="summary_large_image" />
            <link rel="canonical" href={compartilhar.origem + compartilhar.caminho} />
          </>
        )}
        <link rel="preload" href="/fonts/sora-latin-800-normal.woff2" as="font" type="font/woff2" crossorigin="" />
        <link
          rel="preload"
          href="/fonts/atkinson-hyperlegible-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossorigin=""
        />
        <link rel="stylesheet" href="/css/fontes.css" />
        <link rel="stylesheet" href="/css/site.css" />
        {scripts?.map((src) => <script src={src} defer></script>)}
      </head>
      <body class={claro ? "claro" : undefined}>
        <a href="#conteudo" class="pular">
          Pular para o conteúdo
        </a>
        <header class={cabecalhoSobreposto ? "cabecalho cabecalho--sobreposto" : "cabecalho"}>
          <div class="ct cabecalho-conteudo">
            <a href="/" class="selo-logo">
              <img src={LOGO} alt={`${EVOLUCAO.nome} — página inicial`} width={75} height={56} />
            </a>
            <nav class="nav-desktop" aria-label="Principal">
              <Links />
              {inscricoesAbertas ? (
                <a href="/#cursos" class="btn btn-destaque">
                  Inscrições abertas
                </a>
              ) : (
                <a href="/#certificados" class="btn btn-destaque">
                  Baixar certificado
                </a>
              )}
            </nav>
            <details class="nav-movel">
              <summary aria-label="Menu">
                <IconeMenu />
              </summary>
              <nav aria-label="Principal">
                <Links />
                <a href="/validar">Validar certificado</a>
              </nav>
            </details>
          </div>
        </header>
        <main id="conteudo" tabindex={-1}>
          {children}
        </main>
        <footer class="rodape-site">
          <div class="ct">
            <div class="marca">
              <span class="selo-logo">
                <img src={LOGO} alt="Evolução" width={59} height={44} loading="lazy" />
              </span>
              <span>
                Contato: <a href={`mailto:${EVOLUCAO.email}`}>{EVOLUCAO.email}</a>
              </span>
              <span>
                WhatsApp:{" "}
                <a href={EVOLUCAO.whatsappLink} target="_blank" rel="noopener">
                  {EVOLUCAO.whatsapp}
                </a>
              </span>
            </div>
            <nav aria-label="Rodapé">
              <a href="/validar">Validar certificado</a>
              <a href="/privacidade">Política de privacidade</a>
              <span>Desenvolvido por {DESENVOLVEDOR.nome}</span>
            </nav>
          </div>
        </footer>
      </body>
    </html>
  );
}
