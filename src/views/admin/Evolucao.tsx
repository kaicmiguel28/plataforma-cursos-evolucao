import { EVOLUCAO } from "../../config";
import { Layout } from "../Layout";

type Props = {
  assinaturaChave: string | null;
  erro?: string;
  aviso?: string;
};

/** Dados da Evolução usados no certificado (assinatura enviada pelo painel). */
export function PaginaEvolucao({ assinaturaChave, erro, aviso }: Props) {
  return (
    <Layout titulo="Evolução" secao="evolucao">
      <div class="cabecalho-acoes">
        <div>
          <h1>Evolução</h1>
          <p class="subtitulo">Dados da empresa que aparecem em todos os certificados.</p>
        </div>
      </div>

      {aviso && (
        <p class="alerta alerta-ok" role="status">
          {aviso}
        </p>
      )}

      <section class="cartao">
        <h2>Dados impressos no certificado</h2>
        <dl class="mini-resumo">
          <div>
            <dt>Empresa</dt>
            <dd class="texto-normal">{EVOLUCAO.nome}</dd>
          </div>
          <div>
            <dt>CNPJ</dt>
            <dd class="texto-normal">{EVOLUCAO.cnpj}</dd>
          </div>
          <div>
            <dt>Endereço</dt>
            <dd class="texto-normal">{EVOLUCAO.endereco}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd class="texto-normal">{EVOLUCAO.email}</dd>
          </div>
        </dl>
        <p class="dica">Para alterar esses dados, fale com o desenvolvedor (ficam no código, em src/config.ts).</p>
      </section>

      <form method="post" action="/admin/evolucao" enctype="multipart/form-data" class="formulario formulario-largo" novalidate>
        <fieldset>
          <legend>Assinatura da Evolução</legend>
          <p class="dica">
            Aparece acima do nome da empresa, à direita do certificado. Não fica visível no site, só no PDF. Trocar a
            assinatura não altera certificados já emitidos.
          </p>
          <div class={erro ? "campo com-erro" : "campo"}>
            <label for="assinatura">Assinatura digitalizada</label>
            {assinaturaChave && (
              <div class="previa-arquivo">
                <img src={`/admin/arquivos/${assinaturaChave}`} alt="Assinatura atual" />
                <label class="campo-check">
                  <input type="checkbox" name="remover_assinatura" value="1" /> Remover
                </label>
              </div>
            )}
            <input id="assinatura" name="assinatura" type="file" accept="image/png,image/jpeg" />
            <small class="dica">
              {assinaturaChave ? "Envie um arquivo só se quiser trocar. " : "Ainda não enviada. "}
              Fundo branco ou transparente. PNG ou JPEG, de preferência até 300 KB (máximo 1 MB).
            </small>
            {erro && <small class="erro">{erro}</small>}
          </div>
        </fieldset>
        <button type="submit" class="botao">
          Salvar
        </button>
      </form>
    </Layout>
  );
}
