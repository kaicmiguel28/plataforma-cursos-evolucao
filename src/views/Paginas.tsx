import { CONTATO_PRIVACIDADE, NOME_SITE } from "../config";
import { estadoInscricoes, type CursoComTotal } from "../db/cursos";
import { formatarDataHora } from "../lib/datas";
import { Layout } from "./Layout";

const ROTULO_ESTADO = {
  abertas: "Inscrições abertas",
  em_breve: "Em breve",
  encerradas: "Inscrições encerradas",
  esgotadas: "Vagas esgotadas",
} as const;

export function PaginaInicial({ cursos, agora }: { cursos: CursoComTotal[]; agora: string }) {
  return (
    <Layout titulo={NOME_SITE}>
      <h1>Cursos</h1>
      {cursos.length === 0 && <p>Nenhum curso disponível no momento.</p>}
      <ul class="lista-cursos">
        {cursos.map((curso) => {
          const estado = estadoInscricoes(curso, agora);
          return (
            <li>
              <a href={`/curso/${curso.slug}`}>
                <strong>{curso.titulo}</strong>
                <span>
                  {curso.municipio} · {curso.carga_horaria} horas
                </span>
                <span class={`selo selo-${estado}`}>{ROTULO_ESTADO[estado]}</span>
                {estado === "em_breve" && <span>Abertura: {formatarDataHora(curso.inicio_inscricoes)}</span>}
              </a>
            </li>
          );
        })}
      </ul>
    </Layout>
  );
}

export function PaginaPrivacidade() {
  return (
    <Layout titulo="Política de privacidade">
      <article class="texto">
        <h1>Política de privacidade</h1>
        <p class="alerta">
          Texto provisório. A versão definitiva será revisada com o responsável pelos cursos antes da publicação.
        </p>

        <h2>Quais dados coletamos</h2>
        <p>
          Na inscrição coletamos: nome completo, CPF, e-mail, WhatsApp, escola e função. Também registramos a data e a
          hora da inscrição e do aceite desta política.
        </p>

        <h2>Para que usamos</h2>
        <ul>
          <li>Identificar você e confirmar sua inscrição no curso;</li>
          <li>Emitir a relação oficial de inscritos apresentada ao município responsável pelo curso;</li>
          <li>Registrar sua avaliação e emitir seu certificado;</li>
          <li>Entrar em contato sobre o curso (por e-mail ou WhatsApp).</li>
        </ul>

        <h2>Com quem compartilhamos</h2>
        <p>
          A relação de inscritos é compartilhada com o município que contratou o curso. Não vendemos nem cedemos seus
          dados para outros fins.
        </p>

        <h2>Validação de certificados</h2>
        <p>
          A página pública de validação de certificados mostra o nome, o curso e o CPF parcialmente oculto (ex.:
          ***.456.789-**).
        </p>

        <h2>Seus direitos</h2>
        <p>
          Você pode pedir acesso, correção ou exclusão dos seus dados, conforme a Lei Geral de Proteção de Dados (Lei nº
          13.709/2018), pelo contato: {CONTATO_PRIVACIDADE}.
        </p>
      </article>
    </Layout>
  );
}

export function PaginaErro({ titulo, mensagem }: { titulo: string; mensagem: string }) {
  return (
    <Layout titulo={titulo}>
      <h1>{titulo}</h1>
      <p>{mensagem}</p>
      <p>
        <a href="/">Ir para a página inicial</a>
      </p>
    </Layout>
  );
}
