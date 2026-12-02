import type { CampoInscricao, Erros } from "../lib/validacao";

type Props = {
  acao: string;
  valores?: Record<string, string>;
  erros?: Erros<CampoInscricao>;
  aviso?: string;
};

type CampoProps = {
  nome: CampoInscricao;
  rotulo: string;
  tipo?: string;
  valores: Record<string, string>;
  erros: Erros<CampoInscricao>;
  dica?: string;
  /** Primeiro campo com erro: recebe o foco ao carregar a página. */
  foco?: CampoInscricao;
  [atributo: string]: unknown;
};

/** Ordem dos campos na tela (define qual erro recebe o foco). */
const ORDEM_CAMPOS: CampoInscricao[] = ["nome", "cpf", "whatsapp", "email", "escola", "funcao", "aceite_lgpd"];

function Campo({ nome, rotulo, tipo = "text", valores, erros, dica, foco, ...resto }: CampoProps) {
  const erro = erros[nome];
  const descricoes = [dica && `${nome}-dica`, erro && `${nome}-erro`].filter(Boolean).join(" ");
  return (
    <div class={erro ? "campo-site com-erro" : "campo-site"}>
      <label for={nome}>{rotulo}</label>
      <input
        id={nome}
        name={nome}
        type={tipo}
        value={valores[nome] ?? ""}
        class="campo-texto"
        required
        aria-invalid={erro ? "true" : undefined}
        aria-describedby={descricoes || undefined}
        autofocus={foco === nome || undefined}
        {...resto}
      />
      {dica && (
        <small id={`${nome}-dica`} class="dica">
          {dica}
        </small>
      )}
      {erro && (
        <small id={`${nome}-erro`} class="erro">
          {erro}
        </small>
      )}
    </div>
  );
}

export function FormInscricao({ acao, valores = {}, erros = {}, aviso }: Props) {
  const temErros = Object.keys(erros).length > 0;
  const foco = ORDEM_CAMPOS.find((c) => erros[c]);
  const comum = { valores, erros, foco };
  return (
    <form method="post" action={acao} class="form-inscricao" novalidate>
      {aviso && (
        // Aviso sem campo específico (ex.: CPF já inscrito): recebe o foco.
        <p class="alerta alerta-erro" role="alert" tabindex={-1} autofocus>
          {aviso}
        </p>
      )}
      {temErros && (
        <p class="alerta alerta-erro" role="alert">
          Corrija os campos destacados abaixo.
        </p>
      )}
      <p class="dica">Todos os campos são obrigatórios.</p>

      <Campo nome="nome" rotulo="Nome completo" autocomplete="name" maxlength={150} {...comum}
        dica="Como deve aparecer no certificado." />
      <div class="par">
        <Campo nome="cpf" rotulo="CPF" inputmode="numeric" autocomplete="off" maxlength={14}
          placeholder="000.000.000-00" data-mascara="cpf" {...comum} />
        <Campo nome="whatsapp" rotulo="WhatsApp (com DDD)" tipo="tel" inputmode="numeric" autocomplete="tel-national"
          maxlength={16} placeholder="(83) 98765-4321" data-mascara="telefone" {...comum} />
      </div>
      <Campo nome="email" rotulo="E-mail" tipo="email" autocomplete="email" maxlength={254} {...comum} />
      <div class="par">
        <Campo nome="escola" rotulo="Escola onde trabalha" maxlength={150} {...comum} />
        <Campo nome="funcao" rotulo="Função" maxlength={100} placeholder="Ex.: professor(a)" {...comum} />
      </div>

      {/* Honeypot contra robôs: invisível para pessoas. */}
      <div class="hp" aria-hidden="true">
        <label for="site">Não preencha este campo</label>
        <input id="site" name="site" type="text" tabindex={-1} autocomplete="off" />
      </div>

      <div class={erros.aceite_lgpd ? "aceite com-erro" : "aceite"}>
        <label>
          <input type="checkbox" name="aceite_lgpd" value="sim" required checked={valores.aceite_lgpd === "sim"}
            aria-invalid={erros.aceite_lgpd ? "true" : undefined}
            aria-describedby={erros.aceite_lgpd ? "aceite_lgpd-erro" : undefined}
            autofocus={foco === "aceite_lgpd" || undefined} />
          <span>
            Li e aceito a{" "}
            <a href="/privacidade" target="_blank" rel="noopener">
              política de privacidade (abre em nova aba)
            </a>
            .
          </span>
        </label>
        {erros.aceite_lgpd && (
          <small id="aceite_lgpd-erro" class="erro">
            {erros.aceite_lgpd}
          </small>
        )}
      </div>

      <button type="submit" class="btn btn-acao btn-grande">
        Confirmar inscrição
      </button>
      <p class="dica centro">Cada CPF pode se inscrever uma única vez neste curso.</p>
    </form>
  );
}
