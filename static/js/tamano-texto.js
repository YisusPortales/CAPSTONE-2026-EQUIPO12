(function () {
  var CLAVE = "tamano-texto";
  var MIN = 87.5, MAX = 125, PASO = 12.5;
  var raiz = document.documentElement;

  function leer() {
    try {
      var v = parseFloat(localStorage.getItem(CLAVE));
      return isNaN(v) ? 100 : Math.min(MAX, Math.max(MIN, v));
    } catch (e) { return 100; }
  }
  function aplicar(p) {
    raiz.style.fontSize = p + "%";
    try { localStorage.setItem(CLAVE, String(p)); } catch (e) {}
  }

  aplicar(leer());

  document.addEventListener("click", function (ev) {
    var b = ev.target.closest("[data-texto]");
    if (!b) return;
    var accion = b.getAttribute("data-texto");
    var p = leer();
    if (accion === "mas") p = Math.min(MAX, p + PASO);
    else if (accion === "menos") p = Math.max(MIN, p - PASO);
    else p = 100;
    aplicar(p);
  });
})();