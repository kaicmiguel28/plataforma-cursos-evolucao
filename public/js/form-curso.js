// Formulário de curso no painel: módulos (adicionar, mover, remover), soma
// das horas ao vivo e contador do texto complementar. Sem este script o
// formulário continua funcionando: aparecem linhas em branco extras e o
// servidor valida tudo.
(function () {
  var lista = document.querySelector("[data-modulos]");
  var modelo = document.getElementById("modelo-modulo");
  var soma = document.getElementById("soma-modulos");
  var carga = document.getElementById("carga_horaria");

  if (lista && modelo) {
    var linhas = function () {
      return Array.prototype.slice.call(lista.querySelectorAll("li.modulo"));
    };
    var vazia = function (li) {
      return !li.querySelector(".modulo-tema").value.trim() && !li.querySelector(".modulo-horas").value.trim();
    };
    var novaLinha = function () {
      var li = modelo.content.firstElementChild.cloneNode(true);
      li.querySelector(".modulo-acoes").hidden = false;
      lista.appendChild(li);
      return li;
    };

    // Com JS, as linhas em branco extras (para quem está sem JS) saem;
    // fica uma só se a lista estiver vazia.
    linhas().forEach(function (li) {
      if (vazia(li)) li.remove();
      else li.querySelector(".modulo-acoes").hidden = false;
    });
    if (linhas().length === 0) novaLinha();
    var acoes = document.querySelector(".acoes-modulos");
    if (acoes) acoes.hidden = false;

    var atualizarSoma = function () {
      if (!soma) return;
      var total = 0;
      linhas().forEach(function (li) {
        var h = parseInt(li.querySelector(".modulo-horas").value, 10);
        if (h > 0) total += h;
      });
      var alvo = carga ? parseInt(carga.value, 10) : NaN;
      soma.textContent = "Soma dos módulos: " + total + " h" + (alvo > 0 ? " de " + alvo + " h" : "");
      soma.classList.toggle("divergente", alvo > 0 && total !== alvo);
    };

    document.addEventListener("click", function (e) {
      var botao = e.target.closest("button");
      if (!botao) return;
      if (botao.hasAttribute("data-adicionar")) {
        novaLinha().querySelector(".modulo-tema").focus();
        return;
      }
      var li = botao.closest("li.modulo");
      if (!li) return;
      if (botao.hasAttribute("data-remover")) {
        var proxima = li.nextElementSibling || li.previousElementSibling;
        li.remove();
        if (linhas().length === 0) proxima = novaLinha();
        if (proxima) proxima.querySelector(".modulo-tema").focus();
        atualizarSoma();
        return;
      }
      var passo = botao.getAttribute("data-mover");
      if (passo === "-1" && li.previousElementSibling) lista.insertBefore(li, li.previousElementSibling);
      if (passo === "1" && li.nextElementSibling) lista.insertBefore(li.nextElementSibling, li);
      if (passo) botao.focus();
    });

    lista.addEventListener("input", atualizarSoma);
    if (carga) carga.addEventListener("input", atualizarSoma);
    atualizarSoma();
  }

  // Contador de caracteres (ex.: texto complementar do certificado).
  document.querySelectorAll("textarea[data-contador]").forEach(function (campo) {
    var saida = document.getElementById(campo.getAttribute("data-contador"));
    var max = parseInt(campo.getAttribute("maxlength"), 10);
    if (!saida || !max) return;
    var atualizar = function () {
      saida.textContent = campo.value.length + "/" + max;
    };
    campo.addEventListener("input", atualizar);
    atualizar();
  });
})();
