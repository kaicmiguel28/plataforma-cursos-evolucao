import type { Questionario } from "../../questionarios";
import { LayoutSite } from "./LayoutSite";

type Props = {
  questionario: Questionario;
  cursoSlug: string;
  cursoTitulo: string;
  /** Primeiro nome do cursista (confirma que é a pessoa certa, sem expor o resto). */
  primeiroNome: string;
  cpf: string;
  /** Precisa aceitar a política? (importados ainda não aceitaram) */
  pedirAceite: boolean;
  valores?: Record<string, string>;
  /** Ids das perguntas sem resposta (reenvio com erro). */
  faltando?: string[];
  erroAceite?: boolean;
};

/**
 * Questionário obrigatório antes do certificado. Só chega aqui quem está apto
 * (a rota confere). O CPF segue em campo oculto, nunca na URL.
 */
export function PaginaQuestionario({
  questionario: q,
  cursoSlug,
  cursoTitulo,
  primeiroNome,
  cpf,
  pedirAceite,
  valores = {},
  faltando = [],
  erroAceite = false,
}: Props) {
  const comErro = faltando.length > 0 || erroAceite;
  return (
    <LayoutSite titulo="Avaliação do curso" semIndexacao>
      <section class="ct pagina-simples questionario">
        <div class="questionario-cabeca">
          <span class="sobretitulo">Antes do certificado</span>
          <h1>Avaliação do curso</h1>
          <p class="texto-apoio">
            Olá, {primeiroNome}! Você concluiu <strong>{cursoTitulo}</strong>. {q.introducao}
          </p>
        </div>

        <form method="post" action={`/curso/${cursoSlug}/questionario`} class="form-inscricao form-questionario">
          <input type="hidden" name="cpf" value={cpf} />
          {comErro && (
            <p class="alerta alerta-erro" role="alert">
              {faltando.length > 0
                ? faltando.length === 1
                  ? "Falta responder 1 pergunta, destacada abaixo."
                  : `Faltam responder ${faltando.length} perguntas, destacadas abaixo.`
                : "Para continuar, aceite a política de privacidade."}
            </p>
          )}

          {q.perguntas.map((p, i) => {
            const semResposta = faltando.includes(p.id);
            return (
              <fieldset class={semResposta ? "pergunta com-erro" : "pergunta"} aria-describedby={`p_${p.id}-enunciado`}>
                <legend>
                  <span class="pergunta-numero">{i + 1}</span> {p.titulo}
                </legend>
                <p class="pergunta-enunciado" id={`p_${p.id}-enunciado`}>
                  {p.enunciado}
                </p>
                {semResposta && <small class="erro">Escolha uma opção.</small>}
                <div class="opcoes">
                  {p.opcoes.map((o) => (
                    <label class="opcao">
                      <input
                        type="radio"
                        name={`p_${p.id}`}
                        value={o.id}
                        required
                        checked={valores[`p_${p.id}`] === o.id}
                        autofocus={semResposta && faltando[0] === p.id && p.opcoes[0] === o ? true : undefined}
                      />
                      <span>{o.texto}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}

          {pedirAceite && (
            <div class={erroAceite ? "aceite com-erro" : "aceite"}>
              <label>
                <input
                  type="checkbox"
                  name="aceite_lgpd"
                  value="sim"
                  required
                  checked={valores.aceite_lgpd === "sim"}
                  autofocus={erroAceite && faltando.length === 0 ? true : undefined}
                />
                <span>
                  Li e aceito a{" "}
                  <a href="/privacidade" target="_blank" rel="noopener">
                    política de privacidade (abre em nova aba)
                  </a>
                  .
                </span>
              </label>
            </div>
          )}

          <button type="submit" class="btn btn-acao btn-grande">
            Enviar e baixar o certificado
          </button>
          <p class="dica centro">As respostas são enviadas uma única vez e não aparecem no certificado.</p>
        </form>
      </section>
    </LayoutSite>
  );
}
