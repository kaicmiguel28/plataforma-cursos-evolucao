import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../tipos";

/**
 * Limita tentativas por IP e por tipo de ação (ex.: "certificado"), usando o
 * Rate Limiting do Workers (binding LIMITE_PUBLICO, 30 por minuto).
 *
 * Objetivo: dificultar que alguém teste CPFs ou códigos em massa. O limite é
 * folgado de propósito, porque vários professores de uma mesma escola podem
 * sair pelo mesmo IP.
 *
 * Sem o binding ou sem o IP (só acontece fora da Cloudflare, ex.: testes),
 * a requisição passa.
 */
export function limitarTentativas(acao: string) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const limitador = c.env.LIMITE_PUBLICO;
    const ip = c.req.header("CF-Connecting-IP");
    if (limitador && ip) {
      const { success } = await limitador.limit({ key: `${acao}:${ip}` });
      if (!success) {
        c.header("Retry-After", "60");
        return c.html(PAGINA_LIMITE, 429);
      }
    }
    await next();
  });
}

// HTML simples (sem o layout) para a resposta 429 ser leve.
const PAGINA_LIMITE = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Muitas tentativas</title><link rel="stylesheet" href="/css/estilo.css"></head>
<body><main class="container"><h1>Muitas tentativas</h1>
<p>Recebemos muitas tentativas seguidas da sua conexão. Aguarde um minuto e tente novamente.</p>
<p><a href="/">Ir para a página inicial</a></p></main></body></html>`;
