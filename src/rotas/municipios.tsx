import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import {
  atualizarMunicipio,
  buscarMunicipio,
  conflitosMunicipio,
  criarMunicipio,
  listarMunicipios,
} from "../db/municipios";
import { salvarImagem, validarImagem, type ImagemValida } from "../lib/arquivos";
import { agoraIso } from "../lib/datas";
import { texto, validarMunicipio, type CampoMunicipio, type Erros } from "../lib/validacao";
import type { AppEnv, Municipio } from "../tipos";
import { FormMunicipio, ListaMunicipios } from "../views/admin/Municipios";
import { PaginaErro } from "../views/Paginas";

/** Rotas de /admin/municipios (montadas dentro do admin, já protegido). */
export const municipiosAdmin = new Hono<AppEnv>();

const AVISOS: Record<string, string> = {
  criado: "Município cadastrado.",
  salvo: "Alterações salvas.",
};

const CAMPOS_TEXTO = ["nome", "uf", "slug", "secretario_nome", "secretario_cargo"];
const ARQUIVOS = ["logo", "assinatura"] as const;

// Dois arquivos de até 1 MB + campos de texto.
const limiteEnvio = bodyLimit({
  maxSize: 3 * 1024 * 1024,
  onError: (c) =>
    c.html(
      <PaginaErro titulo="Arquivo grande demais" mensagem="Cada imagem pode ter no máximo 1 MB. Reduza e envie de novo." />,
      413,
    ),
});

function valoresDoMunicipio(m: Municipio): Record<string, string> {
  return {
    nome: m.nome,
    uf: m.uf,
    slug: m.slug,
    secretario_nome: m.secretario_nome ?? "",
    secretario_cargo: m.secretario_cargo,
  };
}

municipiosAdmin.get("/", async (c) =>
  c.html(<ListaMunicipios municipios={await listarMunicipios(c.env.DB)} aviso={AVISOS[c.req.query("ok") ?? ""]} />),
);

municipiosAdmin.get("/novo", (c) =>
  c.html(<FormMunicipio titulo="Novo município" acao="/admin/municipios" valores={{ uf: "PB" }} />),
);

async function salvarMunicipioDoForm(c: Context<AppEnv>, existente?: Municipio) {
  const db = c.env.DB;
  const form = await c.req.parseBody();
  const r = validarMunicipio(form);
  const erros: Erros<CampoMunicipio> = r.ok ? {} : { ...r.erros };

  const imagens: Partial<Record<(typeof ARQUIVOS)[number], ImagemValida>> = {};
  for (const campo of ARQUIVOS) {
    const arquivo = form[campo];
    if (arquivo instanceof File && arquivo.size > 0) {
      const v = await validarImagem(arquivo);
      if (v.ok) imagens[campo] = v.imagem;
      else erros[campo] = v.erro;
    }
  }

  if (r.ok) {
    const conflito = await conflitosMunicipio(db, r.dados, existente?.id);
    if (conflito.slug) erros.slug = "Já existe um município com este endereço.";
    if (conflito.nome) erros.nome = `Já existe “${r.dados.nome} – ${r.dados.uf}”.`;
  }

  if (!r.ok || Object.keys(erros).length > 0) {
    const valores = Object.fromEntries(CAMPOS_TEXTO.map((campo) => [campo, texto(form, campo)]));
    return c.html(
      <FormMunicipio
        titulo={existente ? "Editar município" : "Novo município"}
        acao={existente ? `/admin/municipios/${existente.id}` : "/admin/municipios"}
        valores={valores}
        erros={erros}
        logoChave={existente?.logo_chave}
        assinaturaChave={existente?.assinatura_chave}
      />,
      422,
    );
  }

  // Arquivo novo substitui o atual; "Remover" sem arquivo novo apaga a
  // referência (o arquivo continua guardado: certificados podem usá-lo).
  const agora = agoraIso();
  const chave = async (campo: (typeof ARQUIVOS)[number], atual: string | null | undefined) => {
    const nova = imagens[campo];
    if (nova) return salvarImagem(db, nova, agora);
    if (texto(form, `remover_${campo}`) === "1") return null;
    return atual ?? null;
  };
  const dados = {
    ...r.dados,
    logo_chave: await chave("logo", existente?.logo_chave),
    assinatura_chave: await chave("assinatura", existente?.assinatura_chave),
  };

  if (existente) {
    await atualizarMunicipio(db, existente.id, dados);
    return c.redirect("/admin/municipios?ok=salvo", 303);
  }
  await criarMunicipio(db, dados);
  return c.redirect("/admin/municipios?ok=criado", 303);
}

municipiosAdmin.post("/", limiteEnvio, (c) => salvarMunicipioDoForm(c));

municipiosAdmin.get("/:id{[0-9]+}/editar", async (c) => {
  const m = await buscarMunicipio(c.env.DB, Number(c.req.param("id")));
  if (!m) return c.notFound();
  return c.html(
    <FormMunicipio
      titulo="Editar município"
      acao={`/admin/municipios/${m.id}`}
      valores={valoresDoMunicipio(m)}
      logoChave={m.logo_chave}
      assinaturaChave={m.assinatura_chave}
    />,
  );
});

municipiosAdmin.post("/:id{[0-9]+}", limiteEnvio, async (c) => {
  const m = await buscarMunicipio(c.env.DB, Number(c.req.param("id")));
  if (!m) return c.notFound();
  return salvarMunicipioDoForm(c, m);
});
