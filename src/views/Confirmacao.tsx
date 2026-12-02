import type { CursoComTotal } from "../db/cursos";
import { mascararCpf } from "../lib/cpf";
import { formatarDataHora } from "../lib/datas";
import { LayoutSite } from "./site/LayoutSite";

type Props = {
  curso: CursoComTotal;
  nome: string;
  cpf: string;
  criadoEm: string;
  numero: number;
};

export function Confirmacao({ curso, nome, cpf, criadoEm, numero }: Props) {
  const municipio = curso.municipio_uf ? `${curso.municipio}-${curso.municipio_uf}` : curso.municipio;
  return (
    <LayoutSite titulo="Inscrição confirmada" semIndexacao>
      <section class="ct pagina-simples">
        <div class="cartao-mensagem sucesso" role="status">
          <span class="selo-autentico">✔ Inscrição confirmada</span>
          <h1>Tudo certo, {nome.split(" ")[0]}!</h1>
          <p class="texto-apoio">
            Sua inscrição no curso <strong>{curso.titulo}</strong> foi registrada.
          </p>
          <div class="protocolo-grande">
            <small>Protocolo</small>
            <strong>{String(numero).padStart(6, "0")}</strong>
          </div>
          <dl class="ficha-site">
            <div>
              <dt>Nome</dt>
              <dd>{nome}</dd>
            </div>
            <div>
              <dt>CPF</dt>
              <dd>{mascararCpf(cpf)}</dd>
            </div>
            <div>
              <dt>Data e hora</dt>
              <dd>{formatarDataHora(criadoEm)}</dd>
            </div>
            <div>
              <dt>Município</dt>
              <dd>{municipio}</dd>
            </div>
          </dl>
          <p class="texto-apoio">
            Guarde esta página ou anote o protocolo. Ao fim do curso, o certificado poderá ser baixado na página do
            curso ou na página inicial, informando o seu CPF.
          </p>
          <div class="acoes">
            <a href={`/curso/${curso.slug}`} class="btn btn-contorno">
              Voltar para o curso
            </a>
            <a href="/" class="btn btn-destaque">
              Ver outros cursos
            </a>
          </div>
        </div>
      </section>
    </LayoutSite>
  );
}
