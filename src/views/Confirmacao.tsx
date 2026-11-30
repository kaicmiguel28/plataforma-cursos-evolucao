import type { CursoComTotal } from "../db/cursos";
import { mascararCpf } from "../lib/cpf";
import { formatarDataHora } from "../lib/datas";
import { Layout } from "./Layout";

type Props = {
  curso: CursoComTotal;
  nome: string;
  cpf: string;
  criadoEm: string;
  numero: number;
};

export function Confirmacao({ curso, nome, cpf, criadoEm, numero }: Props) {
  return (
    <Layout titulo="Inscrição confirmada">
      <section class="confirmacao" role="status">
        <h1>Inscrição confirmada!</h1>
        <p>
          Olá, <strong>{nome}</strong>. Sua inscrição no curso <strong>{curso.titulo}</strong> foi registrada.
        </p>
        <dl class="ficha">
          <div>
            <dt>Protocolo</dt>
            <dd>{String(numero).padStart(6, "0")}</dd>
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
            <dd>{curso.municipio}</dd>
          </div>
        </dl>
        <p>
          Guarde esta página ou anote o protocolo. Ao fim do curso, o certificado poderá ser baixado na página do
          curso informando o seu CPF.
        </p>
        <p>
          <a href={`/curso/${curso.slug}`}>Voltar para a página do curso</a>
        </p>
      </section>
    </Layout>
  );
}
