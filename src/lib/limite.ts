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

// HTML simples (sem o layout completo) para a resposta 429 ser leve.
const PAGINA_LIMITE = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Muitas tentativas — Evolução</title><link rel="stylesheet" href="/css/site.css"></head>
<body><main><section class="ct pagina-simples"><div class="cartao-mensagem">
<h1>Muitas tentativas</h1>
<p class="texto-apoio">Recebemos muitas tentativas seguidas da sua conexão. Aguarde um minuto e tente novamente.</p>
<div class="acoes"><a class="btn btn-destaque" href="/">Ir para a página inicial</a></div>
</div></section></main></body></html>`;
