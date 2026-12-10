import { NOME_SITE, PRIVACIDADE } from "../config";
import { LayoutSite } from "./site/LayoutSite";

export function PaginaPrivacidade() {
  const p = PRIVACIDADE;
  return (
    <LayoutSite titulo="Política de privacidade" claro>
      <article class="ct pagina-simples texto-politica">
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
            <strong>Ao fim do curso:</strong> a indicação de que você está apto a receber o certificado. A
            avaliação e os demais requisitos são feitos presencialmente, fora do site.
          </li>
          <li>
            <strong>Avaliação do curso:</strong> quando o curso pede, as respostas ao questionário de satisfação
            respondido antes de baixar o certificado.
          </li>
          <li>
            <strong>Cursos realizados antes da inscrição pelo site:</strong> nome e CPF de quem concluiu, a partir da
            lista de frequência do curso, apenas para liberar o certificado.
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
            Registrar se você está apto, emitir seu certificado e permitir que terceiros confirmem a autenticidade dele
            — execução do serviço solicitado (art. 7º, V).
          </li>
          <li>
            Avaliar a qualidade dos cursos a partir do questionário de satisfação — legítimo interesse (art. 7º, IX).
            As respostas são analisadas em conjunto, sem identificar quem respondeu, e não aparecem no certificado.
          </li>
        </ul>

        <h2>Com quem compartilhamos</h2>
        <ul>
          <li>
            <strong>Município responsável pelo curso:</strong> recebe a relação de inscritos com nome, CPF, escola,
            função e data da inscrição. Seu e-mail e WhatsApp não fazem parte dessa relação.
          </li>
          <li>
            <strong>Prestador de serviço de tecnologia:</strong> o site e o banco de dados ficam hospedados na
            Cloudflare, que trata os dados apenas para prestar o serviço e pode armazená-los em servidores fora do
            Brasil, com as salvaguardas previstas na LGPD.
          </li>
        </ul>
        <p>Não vendemos nem cedemos seus dados para outros fins.</p>

        <h2>Certificados e validação</h2>
        <p>
          O certificado é obtido na página do curso ou na página inicial, informando o CPF. O CPF é enviado por
          conexão segura e não aparece no endereço da página. O arquivo PDF é montado no seu próprio navegador, a
          partir dos dados do certificado, e não fica guardado no site.
        </p>
        <p>
          Cada certificado tem um código de validação. Quem tiver esse código pode consultar, na página pública de
          validação, o nome, o curso, a carga horária, o período e o CPF parcialmente oculto (ex.:
          ***.456.789-**). Essa página não é indexada por buscadores.
        </p>

        <h2>Por quanto tempo guardamos</h2>
        <p>
          <strong>E-mail, WhatsApp, escola e função</strong> ficam na sua inscrição até {p.prazoRetencao} e depois são
          apagados. No curso de apoio escolar realizado em Sumé-PB em 2026, o prazo conta a partir de 10 de dezembro
          de 2026.
        </p>
        <p>
          <strong>Nome, CPF, dados do certificado e respostas ao questionário</strong> continuam guardados depois desse
          prazo, para que você possa baixar o certificado de novo, para que terceiros confirmem a autenticidade dele e
          para avaliar os cursos.
        </p>
        <p>
          <strong>A relação oficial de inscritos</strong>, com nome, CPF, escola, função e data da inscrição, também é
          mantida, para comprovar ao município o serviço prestado.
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
    </LayoutSite>
  );
}

export function PaginaErro({ titulo, mensagem }: { titulo: string; mensagem: string }) {
  return (
    <LayoutSite titulo={titulo}>
      <section class="ct pagina-simples">
        <div class="cartao-mensagem">
          <h1>{titulo}</h1>
          <p class="texto-apoio">{mensagem}</p>
          <div class="acoes">
            <a href="/" class="btn btn-destaque">
              Ir para a página inicial
            </a>
          </div>
        </div>
      </section>
    </LayoutSite>
  );
}
