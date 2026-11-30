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
  [atributo: string]: unknown;
};

function Campo({ nome, rotulo, tipo = "text", valores, erros, dica, ...resto }: CampoProps) {
  const erro = erros[nome];
  const descricoes = [dica && `${nome}-dica`, erro && `${nome}-erro`].filter(Boolean).join(" ");
  return (
    <div class={erro ? "campo com-erro" : "campo"}>
      <label for={nome}>{rotulo}</label>
      <input
        id={nome}
        name={nome}
        type={tipo}
        value={valores[nome] ?? ""}
        required
        aria-invalid={erro ? "true" : undefined}
        aria-describedby={descricoes || undefined}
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
  const comum = { valores, erros };
  return (
    <form method="post" action={acao} class="formulario" novalidate>
      {aviso && (
        <p class="alerta alerta-erro" role="alert">
          {aviso}
        </p>
      )}
      {temErros && (
        <p class="alerta alerta-erro" role="alert">
          Corrija os campos destacados abaixo.
        </p>
      )}

      <Campo nome="nome" rotulo="Nome completo" autocomplete="name" maxlength={150} {...comum}
        dica="Como deve aparecer no certificado." />
      <Campo nome="cpf" rotulo="CPF" inputmode="numeric" autocomplete="off" maxlength={14}
        placeholder="000.000.000-00" data-mascara="cpf" {...comum} />
      <Campo nome="email" rotulo="E-mail" tipo="email" autocomplete="email" maxlength={254} {...comum} />
      <Campo nome="whatsapp" rotulo="WhatsApp (com DDD)" tipo="tel" inputmode="numeric" autocomplete="tel-national"
        maxlength={16} placeholder="(85) 98765-4321" data-mascara="telefone" {...comum} />
      <Campo nome="escola" rotulo="Escola onde trabalha" maxlength={150} {...comum} />
      <Campo nome="funcao" rotulo="Função" maxlength={100} {...comum}
        dica="Ex.: professor(a), coordenador(a) pedagógico(a), gestor(a)." />

      {/* Honeypot contra robôs: invisível para pessoas. */}
      <div class="hp" aria-hidden="true">
        <label for="site">Não preencha este campo</label>
        <input id="site" name="site" type="text" tabindex={-1} autocomplete="off" />
      </div>

      <div class={erros.aceite_lgpd ? "campo campo-check com-erro" : "campo campo-check"}>
        <label>
          <input type="checkbox" name="aceite_lgpd" value="sim" required checked={valores.aceite_lgpd === "sim"}
            aria-describedby={erros.aceite_lgpd ? "aceite_lgpd-erro" : undefined} />{" "}
          Li e aceito a{" "}
          <a href="/privacidade" target="_blank" rel="noopener">
            política de privacidade
          </a>
          .
        </label>
        {erros.aceite_lgpd && (
          <small id="aceite_lgpd-erro" class="erro">
            {erros.aceite_lgpd}
          </small>
        )}
      </div>

      <button type="submit" class="botao">
        Confirmar inscrição
      </button>
    </form>
  );
}
