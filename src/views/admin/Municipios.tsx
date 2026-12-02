import type { MunicipioComTotais } from "../../db/municipios";
import type { CampoMunicipio, Erros } from "../../lib/validacao";
import { CARGO_SECRETARIO_PADRAO } from "../../lib/validacao";
import { Layout } from "../Layout";

const urlArquivo = (chave: string) => `/admin/arquivos/${chave}`;

export function ListaMunicipios({ municipios, aviso }: { municipios: MunicipioComTotais[]; aviso?: string }) {
  return (
    <Layout titulo="Municípios" secao="municipios">
      <div class="cabecalho-acoes">
        <h1>Municípios</h1>
        <a href="/admin/municipios/novo" class="botao">
          Novo município
        </a>
      </div>
      {aviso && (
        <p class="alerta alerta-ok" role="status">
          {aviso}
        </p>
      )}
      <p class="dica">
        Logo da prefeitura e assinatura do(a) secretário(a) de Educação aparecem no certificado dos cursos do
        município.
      </p>
      {municipios.length === 0 ? (
        <p>Nenhum município cadastrado.</p>
      ) : (
        <section class="cartao cartao-tabela">
          <div class="tabela-rolagem">
            <table class="tabela">
              <thead>
                <tr>
                  <th>Logo</th>
                  <th>Município</th>
                  <th>Secretário(a) de Educação</th>
                  <th>Cursos</th>
                  <th>Pendências</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {municipios.map((m) => {
                  const pendencias = [
                    !m.logo_chave && "falta logo",
                    !m.secretario_nome && "falta secretário(a)",
                    !m.assinatura_chave && "falta assinatura",
                  ].filter(Boolean);
                  return (
                    <tr>
                      <td>
                        {m.logo_chave ? (
                          <img src={urlArquivo(m.logo_chave)} alt="" class="miniatura" width={48} height={48} />
                        ) : (
                          <span class="suave">—</span>
                        )}
                      </td>
                      <td>
                        <strong>
                          {m.nome} – {m.uf}
                        </strong>
                        <br />
                        <small>{m.slug}</small>
                      </td>
                      <td>
                        {m.secretario_nome ?? <span class="suave">—</span>}
                        <br />
                        <small>{m.secretario_cargo}</small>
                      </td>
                      <td>
                        {m.total_cursos}
                        {m.cursos_ativos !== m.total_cursos && <small> ({m.cursos_ativos} ativos)</small>}
                      </td>
                      <td>
                        {pendencias.length ? (
                          <small class="pendencia">{pendencias.join(" · ")}</small>
                        ) : (
                          <small class="ok">completo</small>
                        )}
                      </td>
                      <td class="acoes">
                        <a href={`/admin/municipios/${m.id}/editar`}>Editar</a>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </Layout>
  );
}

type FormProps = {
  titulo: string;
  acao: string;
  valores: Record<string, string>;
  erros?: Erros<CampoMunicipio>;
  /** Arquivos já gravados (edição). */
  logoChave?: string | null;
  assinaturaChave?: string | null;
};

function CampoArquivo({
  campo,
  rotulo,
  chave,
  dica,
  erro,
}: {
  campo: "logo" | "assinatura";
  rotulo: string;
  chave?: string | null;
  dica: string;
  erro?: string;
}) {
  return (
    <div class={erro ? "campo com-erro" : "campo"}>
      <label for={campo}>{rotulo}</label>
      {chave && (
        <div class="previa-arquivo">
          <img src={urlArquivo(chave)} alt={`${rotulo} atual`} />
          <label class="campo-check">
            <input type="checkbox" name={`remover_${campo}`} value="1" /> Remover
          </label>
        </div>
      )}
      <input id={campo} name={campo} type="file" accept="image/png,image/jpeg" />
      <small class="dica">
        {chave ? "Envie um arquivo só se quiser trocar. " : ""}
        {dica} PNG ou JPEG, de preferência até 300 KB (máximo 1 MB).
      </small>
      {erro && <small class="erro">{erro}</small>}
    </div>
  );
}

export function FormMunicipio({ titulo, acao, valores, erros = {}, logoChave, assinaturaChave }: FormProps) {
  const v = (campo: string) => valores[campo] ?? "";
  const cls = (campo: CampoMunicipio) => (erros[campo] ? "campo com-erro" : "campo");
  const Erro = ({ campo }: { campo: CampoMunicipio }) =>
    erros[campo] ? <small class="erro">{erros[campo]}</small> : null;
  const temErroArquivo = !!(erros.logo || erros.assinatura);

  return (
    <Layout titulo={titulo} secao="municipios">
      <a href="/admin/municipios" class="voltar">
        <span aria-hidden="true">←</span> Municípios
      </a>
      <h1>{titulo}</h1>
      {Object.keys(erros).length > 0 && (
        <p class="alerta alerta-erro" role="alert">
          Corrija os campos destacados.
          {!temErroArquivo && " Se você tinha escolhido arquivos, selecione-os de novo."}
        </p>
      )}
      <form method="post" action={acao} enctype="multipart/form-data" class="formulario formulario-largo" novalidate>
        <fieldset>
          <legend>Município</legend>
          <div class="linha">
            <div class={cls("nome")}>
              <label for="nome">Nome</label>
              <input id="nome" name="nome" value={v("nome")} required maxlength={120} />
              <Erro campo="nome" />
            </div>
            <div class={cls("uf")}>
              <label for="uf">UF</label>
              <input id="uf" name="uf" value={v("uf") || "PB"} required maxlength={2} class="campo-uf" />
              <Erro campo="uf" />
            </div>
          </div>
          <div class={cls("slug")}>
            <label for="slug">Endereço (usado no filtro do site)</label>
            <div class="prefixo">
              <span>?municipio=</span>
              <input id="slug" name="slug" value={v("slug")} maxlength={80} pattern="[a-z0-9]+(-[a-z0-9]+)*" />
            </div>
            <small class="dica">Em branco: gerado a partir do nome (ex.: “Mãe d’Água” → mae-dagua).</small>
            <Erro campo="slug" />
          </div>
          <CampoArquivo
            campo="logo"
            rotulo="Logo da prefeitura"
            chave={logoChave}
            dica="De preferência com fundo transparente."
            erro={erros.logo}
          />
        </fieldset>

        <fieldset>
          <legend>Secretaria de Educação (assina o certificado)</legend>
          <div class="linha">
            <div class={cls("secretario_nome")}>
              <label for="secretario_nome">Nome do(a) secretário(a)</label>
              <input id="secretario_nome" name="secretario_nome" value={v("secretario_nome")} maxlength={150} />
              <Erro campo="secretario_nome" />
            </div>
            <div class={cls("secretario_cargo")}>
              <label for="secretario_cargo">Cargo</label>
              <input
                id="secretario_cargo"
                name="secretario_cargo"
                value={v("secretario_cargo")}
                placeholder={CARGO_SECRETARIO_PADRAO}
                maxlength={150}
              />
              <small class="dica">Em branco: “{CARGO_SECRETARIO_PADRAO}”.</small>
              <Erro campo="secretario_cargo" />
            </div>
          </div>
          <CampoArquivo
            campo="assinatura"
            rotulo="Assinatura digitalizada"
            chave={assinaturaChave}
            dica="Fundo branco ou transparente. Não fica visível no site, só no certificado."
            erro={erros.assinatura}
          />
          <p class="dica">
            Trocar o(a) secretário(a) não altera certificados já emitidos: eles guardam os dados do momento da
            emissão.
          </p>
        </fieldset>

        <button type="submit" class="botao">
          Salvar
        </button>
      </form>
    </Layout>
  );
}
