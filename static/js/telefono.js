/*
 * Selector de prefijo telefónico (con banderas) para el campo "telefono" del formulario de reserva.
 * Sin dependencias y sin internet: el usuario elige el país, escribe el resto del número
 * y al enviar el formulario se guarda el número completo (ej. +56912345678).
 *
 * El <input name="telefono"> original pasa a ser un campo oculto que lleva el valor
 * completo; así el servidor y su validación (models.telefono_validator) no cambian.
 * Banderas: static/img/flags/*.svg (flag-icons, licencia MIT).
 */
(function () {
  "use strict";

  // iso:prefijo, tomado de la tabla de países de intl-tel-input (licencia MIT).
  var PAISES = "AF:93,AX:358,AL:355,DZ:213,AS:1,AD:376,AO:244,AI:1,AG:1,AR:54,AM:374,AW:297,AC:247,AU:61,AT:43,AZ:994,BS:1,BH:973,BD:880,BB:1,BY:375,BE:32,BZ:501,BJ:229,BM:1,BT:975,BO:591,BA:387,BW:267,BR:55,IO:246,VG:1,BN:673,BG:359,BF:226,BI:257,KH:855,CM:237,CA:1,CV:238,BQ:599,KY:1,CF:236,TD:235,CL:56,CN:86,CX:61,CC:61,CO:57,KM:269,CG:242,CD:243,CK:682,CR:506,CI:225,HR:385,CU:53,CW:599,CY:357,CZ:420,DK:45,DJ:253,DM:1,DO:1,EC:593,EG:20,SV:503,GQ:240,ER:291,EE:372,SZ:268,ET:251,FK:500,FO:298,FJ:679,FI:358,FR:33,GF:594,PF:689,GA:241,GM:220,GE:995,DE:49,GH:233,GI:350,GR:30,GL:299,GD:1,GP:590,GU:1,GT:502,GG:44,GN:224,GW:245,GY:592,HT:509,HN:504,HK:852,HU:36,IS:354,IN:91,ID:62,IR:98,IQ:964,IE:353,IM:44,IL:972,IT:39,JM:1,JP:81,JE:44,JO:962,KZ:7,KE:254,KI:686,XK:383,KW:965,KG:996,LA:856,LV:371,LB:961,LS:266,LR:231,LY:218,LI:423,LT:370,LU:352,MO:853,MG:261,MW:265,MY:60,MV:960,ML:223,MT:356,MH:692,MQ:596,MR:222,MU:230,YT:262,MX:52,FM:691,MD:373,MC:377,MN:976,ME:382,MS:1,MA:212,MZ:258,MM:95,NA:264,NR:674,NP:977,NL:31,NC:687,NZ:64,NI:505,NE:227,NG:234,NU:683,NF:672,KP:850,MK:389,MP:1,NO:47,OM:968,PK:92,PW:680,PS:970,PA:507,PG:675,PY:595,PE:51,PH:63,PL:48,PT:351,PR:1,QA:974,RE:262,RO:40,RU:7,RW:250,WS:685,SM:378,ST:239,SA:966,SN:221,RS:381,SC:248,SL:232,SG:65,SX:1,SK:421,SI:386,SB:677,SO:252,ZA:27,KR:82,SS:211,ES:34,LK:94,BL:590,SH:290,KN:1,LC:1,MF:590,PM:508,VC:1,SD:249,SR:597,SJ:47,SE:46,CH:41,SY:963,TW:886,TJ:992,TZ:255,TH:66,TL:670,TG:228,TK:690,TO:676,TT:1,TN:216,TR:90,TM:993,TC:1,TV:688,VI:1,UG:256,UA:380,AE:971,GB:44,US:1,UY:598,UZ:998,VU:678,VA:39,VE:58,VN:84,WF:681,EH:212,YE:967,ZM:260,ZW:263";
  var PRINCIPAL = {"61": "AU", "599": "CW", "358": "FI", "590": "GP", "39": "IT", "212": "MA", "47": "NO", "262": "RE", "7": "RU", "44": "GB", "1": "US"}; // prefijo -> país principal cuando varios lo comparten
  var PRIORITARIOS = ["CL", "AR", "PE", "BR", "BO", "UY", "PY", "CO", "US", "ES"];
  var TEXTOS = {
    es: { prefijo: "Prefijo del país", ejemplo: "9 1234 5678" },
    en: { prefijo: "Country calling code", ejemplo: "9 1234 5678" },
    pt: { prefijo: "Código do país", ejemplo: "9 1234 5678" }
  };

  // Carpeta de banderas, deducida de la ruta de este mismo script (.../static/js/telefono.js).
  var BANDERAS = (function () {
    var s = (document.currentScript && document.currentScript.src) || "";
    var i = s.lastIndexOf("/js/");
    return (i > -1 ? s.slice(0, i) : "/static") + "/img/flags/";
  })();

  var lista = PAISES.split(",").map(function (p) {
    var x = p.split(":");
    return { iso: x[0], dial: x[1] };
  });
  var dialAIso = {};
  lista.forEach(function (p) {
    if (!(p.dial in dialAIso)) dialAIso[p.dial] = PRINCIPAL[p.dial] || p.iso;
  });

  var contador = 0;
  var cachePaises = {};

  function idioma() {
    var l = (document.documentElement.lang || "es").slice(0, 2).toLowerCase();
    return TEXTOS[l] ? l : "es";
  }

  function nombrePais(iso, lang) {
    try {
      return new Intl.DisplayNames([lang], { type: "region" }).of(iso) || iso;
    } catch (e) {
      return iso;
    }
  }

  // Países ordenados: los frecuentes primero y el resto por nombre en el idioma del sitio.
  function paisesOrdenados(lang) {
    if (cachePaises[lang]) return cachePaises[lang];
    var porIso = {};
    lista.forEach(function (p) { porIso[p.iso] = { iso: p.iso, dial: p.dial, nombre: nombrePais(p.iso, lang) }; });
    var primeros = PRIORITARIOS.filter(function (i) { return porIso[i]; }).map(function (i) { return porIso[i]; });
    var resto = Object.keys(porIso)
      .filter(function (i) { return PRIORITARIOS.indexOf(i) === -1; })
      .map(function (i) { return porIso[i]; })
      .sort(function (a, b) { return a.nombre.localeCompare(b.nombre, lang); });
    cachePaises[lang] = { todos: primeros.concat(resto), cantidadPrimeros: primeros.length };
    return cachePaises[lang];
  }

  function elemento(tag, clase, texto) {
    var e = document.createElement(tag);
    if (clase) e.className = clase;
    if (texto != null) e.textContent = texto;
    return e;
  }

  function bandera(iso, perezosa) {
    var img = elemento("img", "tel-bandera");
    img.alt = "";
    img.width = 22;
    img.height = 17;
    if (perezosa) img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener("error", function () { img.style.visibility = "hidden"; });
    img.src = BANDERAS + iso.toLowerCase() + ".svg";
    return img;
  }

  /* Desplegable con banderas. Devuelve { el, iso(), dial(), fijar(iso, silencioso) }. */
  function crearSelector(claseInput, lang, alCambiar) {
    var datos = paisesOrdenados(lang);
    var paises = datos.todos;
    var id = "tel-pais-" + (++contador);
    var actual = 0;
    var activo = 0;
    var buffer = "";
    var tBuffer = null;

    var caja = elemento("div", "tel-pais");
    var boton = elemento("button", claseInput + " tel-boton");
    boton.type = "button";
    boton.setAttribute("aria-haspopup", "listbox");
    boton.setAttribute("aria-expanded", "false");
    boton.setAttribute("aria-controls", id + "-lista");
    var banderaBoton = bandera("cl", false);
    var dialBoton = elemento("span", "tel-dial");
    boton.appendChild(banderaBoton);
    boton.appendChild(dialBoton);
    boton.appendChild(elemento("span", "tel-flecha"));

    var ul = elemento("ul", "tel-lista");
    ul.id = id + "-lista";
    ul.setAttribute("role", "listbox");
    ul.setAttribute("aria-label", TEXTOS[lang].prefijo);
    ul.tabIndex = -1;
    ul.hidden = true;

    var items = paises.map(function (p, i) {
      if (i === datos.cantidadPrimeros) {
        var sep = elemento("li", "tel-sep");
        sep.setAttribute("role", "presentation");
        ul.appendChild(sep);
      }
      var li = elemento("li");
      li.id = id + "-o" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.appendChild(bandera(p.iso, true));
      li.appendChild(elemento("span", "tel-nombre", p.nombre));
      li.appendChild(elemento("span", "tel-codigo", "+" + p.dial));
      li.addEventListener("click", function () { elegir(i); });
      ul.appendChild(li);
      return li;
    });

    caja.appendChild(boton);
    caja.appendChild(ul);

    function indiceDe(iso) {
      for (var i = 0; i < paises.length; i++) if (paises[i].iso === iso) return i;
      return 0;
    }

    function pintarActual() {
      var p = paises[actual];
      banderaBoton.style.visibility = "";
      banderaBoton.src = BANDERAS + p.iso.toLowerCase() + ".svg";
      dialBoton.textContent = "+" + p.dial;
      boton.setAttribute("aria-label", TEXTOS[lang].prefijo + ": " + p.nombre + " +" + p.dial);
      items.forEach(function (li, i) { li.setAttribute("aria-selected", i === actual ? "true" : "false"); });
    }

    function activar(i) {
      activo = Math.max(0, Math.min(paises.length - 1, i));
      items.forEach(function (li, j) { li.classList.toggle("tel-activo", j === activo); });
      ul.setAttribute("aria-activedescendant", items[activo].id);
      items[activo].scrollIntoView({ block: "nearest" });
    }

    function abierto() { return !ul.hidden; }

    function abrir() {
      var r = boton.getBoundingClientRect();
      var abajo = window.innerHeight - r.bottom;
      ul.classList.toggle("tel-arriba", abajo < 290 && r.top > abajo);
      ul.hidden = false;
      boton.setAttribute("aria-expanded", "true");
      ul.focus({ preventScroll: true });
      activar(actual);
    }

    function cerrar(devolverFoco) {
      if (!abierto()) return;
      ul.hidden = true;
      boton.setAttribute("aria-expanded", "false");
      if (devolverFoco) boton.focus();
    }

    function elegir(i) {
      var cambio = i !== actual;
      actual = i;
      pintarActual();
      cerrar(true);
      if (cambio) alCambiar();
    }

    boton.addEventListener("click", function () { abierto() ? cerrar(false) : abrir(); });
    boton.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); abrir(); }
    });

    ul.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowDown") { e.preventDefault(); activar(activo + 1); }
      else if (k === "ArrowUp") { e.preventDefault(); activar(activo - 1); }
      else if (k === "Home") { e.preventDefault(); activar(0); }
      else if (k === "End") { e.preventDefault(); activar(paises.length - 1); }
      else if (k === "PageDown") { e.preventDefault(); activar(activo + 8); }
      else if (k === "PageUp") { e.preventDefault(); activar(activo - 8); }
      else if (k === "Enter" || k === " ") { e.preventDefault(); elegir(activo); }
      else if (k === "Escape") { e.preventDefault(); cerrar(true); }
      else if (k === "Tab") { cerrar(false); }
      else if (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Búsqueda escribiendo las primeras letras del país.
        e.preventDefault();
        buffer += k.toLowerCase();
        clearTimeout(tBuffer);
        tBuffer = setTimeout(function () { buffer = ""; }, 800);
        var desde = buffer.length === 1 ? activo + 1 : activo;
        for (var n = 0; n < paises.length; n++) {
          var j = (desde + n) % paises.length;
          if (paises[j].nombre.toLowerCase().indexOf(buffer) === 0) { activar(j); break; }
        }
      }
    });

    document.addEventListener("click", function (e) {
      if (!caja.contains(e.target)) cerrar(false);
    });

    pintarActual();

    return {
      el: caja,
      dial: function () { return paises[actual].dial; },
      fijar: function (iso, silencioso) {
        var i = indiceDe(iso);
        var cambio = i !== actual;
        actual = i;
        pintarActual();
        if (cambio && !silencioso) alCambiar();
      }
    };
  }

  function iniciar() {
    var lang = idioma();
    var campos = document.querySelectorAll('input[name="telefono"]:not([data-tel-ok])');
    Array.prototype.forEach.call(campos, function (oculto) {
      oculto.setAttribute("data-tel-ok", "1");

      var visible = document.createElement("input");
      visible.type = "tel";
      visible.className = oculto.className;
      visible.id = (oculto.id || "id_telefono") + "_nacional";
      visible.setAttribute("inputmode", "tel");
      visible.setAttribute("autocomplete", "tel-national");
      visible.setAttribute("maxlength", "18");
      visible.placeholder = TEXTOS[lang].ejemplo;
      if (oculto.required) { visible.required = true; oculto.required = false; }
      var descrito = oculto.getAttribute("aria-describedby");
      if (descrito) visible.setAttribute("aria-describedby", descrito);

      function sincronizar() {
        var digitos = visible.value.replace(/\D+/g, "");
        oculto.value = digitos ? "+" + selector.dial() + digitos : "";
      }

      var selector = crearSelector(oculto.className, lang, sincronizar);
      var caja = elemento("div", "tel-prefijo");
      caja.appendChild(selector.el);
      caja.appendChild(visible);

      // La etiqueta apunta al campo visible, para que al pulsarla se enfoque.
      var etiqueta = oculto.id && oculto.parentNode.querySelector('label[for="' + oculto.id + '"]');
      if (etiqueta) etiqueta.setAttribute("for", visible.id);

      oculto.type = "hidden";
      oculto.parentNode.insertBefore(caja, oculto);

      // Separa "+569..." en prefijo y resto. Devuelve true si reconoció el prefijo.
      function colocarNumeroCompleto(texto) {
        var digitos = texto.replace(/\D+/g, "");
        for (var n = 3; n >= 1; n--) {
          var d = digitos.slice(0, n);
          if (dialAIso[d]) {
            selector.fijar(dialAIso[d], true);
            visible.value = digitos.slice(n);
            return true;
          }
        }
        return false;
      }

      // Valor inicial (por ejemplo al volver a dibujar el formulario con errores).
      var inicial = (oculto.value || "").trim();
      selector.fijar("CL", true);
      if (inicial.charAt(0) === "+") {
        colocarNumeroCompleto(inicial);
      } else if (inicial) {
        visible.value = inicial;
      }

      visible.addEventListener("input", function () {
        // Si pegan un número internacional completo, se reparte solo.
        if (visible.value.trim().charAt(0) === "+") colocarNumeroCompleto(visible.value);
        sincronizar();
      });
      var form = oculto.form;
      if (form) form.addEventListener("submit", sincronizar, true);
      if (inicial.charAt(0) !== "+" && inicial) sincronizar();
    });
  }

  document.addEventListener("htmx:afterSettle", iniciar);
  document.addEventListener("htmx:load", iniciar);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciar);
  else iniciar();
})();
