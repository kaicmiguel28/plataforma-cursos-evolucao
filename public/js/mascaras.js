// Máscaras de CPF e telefone. Só melhora a digitação: o formulário funciona
// sem JavaScript e o servidor valida tudo de novo.
(function () {
  function cpf(d) {
    d = d.slice(0, 11);
    if (d.length > 9) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{1,2})$/, "$1.$2.$3-$4");
    if (d.length > 6) return d.replace(/^(\d{3})(\d{3})(\d{1,3})$/, "$1.$2.$3");
    if (d.length > 3) return d.replace(/^(\d{3})(\d{1,3})$/, "$1.$2");
    return d;
  }

  function telefone(d) {
    d = d.slice(0, 11);
    if (d.length > 10) return d.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
    if (d.length > 6) return d.replace(/^(\d{2})(\d{4})(\d{0,4})$/, "($1) $2-$3");
    if (d.length > 2) return d.replace(/^(\d{2})(\d{0,5})$/, "($1) $2");
    if (d.length > 0) return "(" + d;
    return d;
  }

  var mascaras = { cpf: cpf, telefone: telefone };

  document.querySelectorAll("input[data-mascara]").forEach(function (campo) {
    var aplicar = mascaras[campo.getAttribute("data-mascara")];
    if (!aplicar) return;
    campo.addEventListener("input", function () {
      var digitos = campo.value.replace(/\D/g, "");
      // Quem cola o número com +55 no WhatsApp.
      if (aplicar === telefone && digitos.length > 11 && digitos.indexOf("55") === 0) digitos = digitos.slice(2);
      campo.value = aplicar(digitos);
    });
  });
})();
