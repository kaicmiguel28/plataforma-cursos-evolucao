// Painel: marcar/desmarcar todos os aptos e avisar sobre alterações não
// salvas. Sem este script, as caixas e o botão "Salvar aptos" continuam
// funcionando normalmente.
(function () {
  var form = document.querySelector("form.form-aptos");
  if (!form) return;

  var caixas = form.querySelectorAll('input[type="checkbox"][name="apto"]');
  var acoes = form.querySelector(".acoes-aptos");
  var aviso = form.querySelector(".nao-salvo");
  var alterado = false;

  function marcarAlterado() {
    alterado = true;
    if (aviso) aviso.textContent = "Alterações não salvas";
  }

  if (acoes) acoes.hidden = false;

  form.addEventListener("click", function (e) {
    var botao = e.target.closest("button[data-aptos]");
    if (!botao) return;
    var marcar = botao.getAttribute("data-aptos") === "marcar";
    var mudou = false;
    caixas.forEach(function (caixa) {
      if (caixa.checked !== marcar) {
        caixa.checked = marcar;
        mudou = true;
      }
    });
    if (mudou) marcarAlterado();
  });

  form.addEventListener("change", function (e) {
    if (e.target.name === "apto") marcarAlterado();
  });

  form.addEventListener("submit", function () {
    alterado = false;
  });

  window.addEventListener("beforeunload", function (e) {
    if (!alterado) return;
    e.preventDefault();
    e.returnValue = "";
  });
})();
