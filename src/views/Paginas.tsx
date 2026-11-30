import { NOME_SITE, PRIVACIDADE } from "../config";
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
  const p = PRIVACIDADE;
  return (
    <Layout titulo="Política de privacidade">
      <article class="texto">
        <h1>Política de privacidade</h1>
        {p.provisoria && (
          <p class="alerta">
            Texto provisório. A versão definitiva será revisada pelo responsável pelos cursos antes da publicação.
          </p>
        )}
        <p>
          Esta política explica como tratamos os dados pessoais de quem se inscreve nos cursos de formação
          oferecidos neste site, de acordo com a Lei Geral de Proteção de Dados Pessoais (LGPD, Lei nº 13.709/2018).
        </p>

        <h2>Quem é o responsável pelos dados</h2>
        <p>
          O controlador dos dados é {p.controlador}, CNPJ {p.cnpj}. O encarregado pelo tratamento de dados é{" "}
          {p.encarregado}, que pode ser contatado pelo e-mail {p.contato}.
        </p>

        <h2>Quais dados coletamos</h2>
        <ul>
          <li>
            <strong>Na inscrição:</strong> nome completo, CPF, e-mail, WhatsApp, escola onde trabalha e função.
          </li>
          <li>
            <strong>Registros automáticos:</strong> data e hora da inscrição e do aceite desta política.
          </li>
          <li>
            <strong>Durante o curso:</strong> nota da avaliação final e, quando aplicável, a indicação de que você
            concluiu o curso.
          </li>
        </ul>
        <p>Não coletamos dados sensíveis (como saúde, religião ou origem racial).</p>

        <h2>Para que usamos e com qual base legal</h2>
        <ul>
          <li>
            Confirmar sua inscrição, organizar o curso e entrar em contato sobre ele (por e-mail ou WhatsApp) —
            execução do serviço que você solicitou ao se inscrever (art. 7º, V, da LGPD).
          </li>
          <li>
            Emitir a relação oficial de inscritos apresentada ao município responsável pelo curso, que comprova a
            prestação do serviço contratado — execução de contrato e exercício regular de direitos (art. 7º, V e VI).
          </li>
          <li>
            Registrar sua avaliação, emitir seu certificado e permitir que terceiros confirmem a autenticidade dele
            — execução do serviço solicitado (art. 7º, V).
          </li>
        </ul>
        <p>A nota da avaliação fica registrada, mas não aparece no certificado.</p>

        <h2>Com quem compartilhamos</h2>
        <ul>
          <li>
            <strong>Município responsável pelo curso:</strong> recebe a relação de inscritos com nome, CPF, escola,
            função e data da inscrição. Seu e-mail e WhatsApp não fazem parte dessa relação.
          </li>
          <li>
            <strong>Prestadores de serviço de tecnologia:</strong> o site e o banco de dados ficam hospedados na
            Cloudflare, e e-mails de confirmação podem ser enviados pela Resend. Essas empresas tratam os dados
            apenas para prestar o serviço e podem armazená-los em servidores fora do Brasil, com as salvaguardas
            previstas na LGPD.
          </li>
        </ul>
        <p>Não vendemos nem cedemos seus dados para outros fins.</p>

        <h2>Validação de certificados</h2>
        <p>
          Cada certificado tem um código de validação. Quem tiver esse código pode consultar, na página pública de
          validação, o nome, o curso, a carga horária, o período e o CPF parcialmente oculto (ex.:
          ***.456.789-**). Essa página não é indexada por buscadores.
        </p>

        <h2>Por quanto tempo guardamos</h2>
        <p>
          Os dados são mantidos por {p.prazoRetencao}, para comprovar a prestação do serviço ao município e
          permitir a validação dos certificados. Depois disso, são excluídos ou anonimizados, salvo obrigação legal
          de guarda.
        </p>

        <h2>Cookies</h2>
        <p>As páginas públicas do site não usam cookies nem ferramentas de rastreamento ou de análise de visitas.</p>

        <h2>Segurança</h2>
        <p>
          O acesso ao site é feito por conexão segura (HTTPS). Os dados dos inscritos só podem ser consultados no
          painel administrativo, que exige login. Nenhuma lista de inscritos é publicada no site.
        </p>

        <h2>Seus direitos</h2>
        <p>Pela LGPD, você pode, a qualquer momento:</p>
        <ul>
          <li>confirmar se tratamos seus dados e ter acesso a eles;</li>
          <li>corrigir dados incompletos, inexatos ou desatualizados;</li>
          <li>pedir a anonimização, o bloqueio ou a exclusão de dados desnecessários ou excessivos;</li>
          <li>saber com quem compartilhamos seus dados;</li>
          <li>apresentar reclamação à Autoridade Nacional de Proteção de Dados (ANPD).</li>
        </ul>
        <p>
          Para exercer esses direitos, escreva para {p.contato}. Alguns dados podem precisar ser mantidos mesmo após
          um pedido de exclusão, como os que constam em relação de inscritos já entregue ao município ou em
          certificado já emitido, para cumprir obrigações e comprovar o serviço prestado.
        </p>

        <h2>Alterações desta política</h2>
        <p>
          Esta política pode ser atualizada. A versão em vigor é sempre a publicada nesta página. Última
          atualização: {p.atualizadaEm}.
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
