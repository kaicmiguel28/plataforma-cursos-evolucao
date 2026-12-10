import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { apagarContatosVencidos } from "./db/guarda";
import { agoraIso } from "./lib/datas";
import { admin } from "./rotas/admin";
import { publico } from "./rotas/publico";
import type { AppEnv, Bindings } from "./tipos";
import { PaginaErro } from "./views/Paginas";

const app = new Hono<AppEnv>();

app.use(
  "*",
  secureHeaders({
    contentSecurityPolicy: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'"],
      imgSrc: ["'self'", "data:"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      objectSrc: ["'none'"],
    },
  }),
);
// Recusa POST de formulário vindo de outro site.
app.use("*", csrf());

app.route("/admin", admin);
app.route("/", publico);

app.notFound((c) =>
  c.html(<PaginaErro titulo="Página não encontrada" mensagem="O endereço acessado não existe ou não está mais disponível." />, 404),
);

app.onError((err, c) => {
  // Erros esperados (ex.: CSRF recusado → 403) mantêm o status original.
  if (err instanceof HTTPException) {
    const status = err.status;
    const titulo = status === 403 ? "Acesso negado" : "Requisição inválida";
    const mensagem =
      status === 403
        ? "Não foi possível processar o envio. Recarregue a página e tente novamente."
        : "Não foi possível processar a requisição.";
    return c.html(<PaginaErro titulo={titulo} mensagem={mensagem} />, status);
  }
  console.error(err);
  return c.html(
    <PaginaErro titulo="Algo deu errado" mensagem="Ocorreu um erro inesperado. Tente novamente em alguns instantes." />,
    500,
  );
});

/** Tarefa diária (triggers.crons em wrangler.jsonc): prazo de guarda dos dados de contato. */
async function scheduled(_evento: ScheduledController, env: Bindings): Promise<void> {
  const n = await apagarContatosVencidos(env.DB, agoraIso());
  if (n > 0) console.log(`Prazo de guarda: dados de contato apagados em ${n} inscrições.`);
}

export default Object.assign(app, { scheduled });
