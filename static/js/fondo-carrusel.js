(function () {
  "use strict";
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  function iniciar(cont) {
    var slides = cont.querySelectorAll(".fondo-slide");
    if (slides.length < 2) return;
    var intervalo = parseInt(cont.getAttribute("data-intervalo"), 10) || 6500;
    var actual = 0, timer = null;

    function mostrar(i) {
      slides[actual].classList.remove("is-activa");
      actual = i % slides.length;
      slides[actual].classList.add("is-activa");
    }
    function arrancar() {
      if (!timer) timer = setInterval(function () { mostrar(actual + 1); }, intervalo);
    }
    function parar() { clearInterval(timer); timer = null; }

    document.addEventListener("visibilitychange", function () {
      if (document.hidden) parar(); else arrancar();
    });
    arrancar();
  }

  document.querySelectorAll("[data-fondo-carrusel]").forEach(iniciar);
})();