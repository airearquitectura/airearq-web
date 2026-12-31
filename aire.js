/* Aire — lógica del sitio. Se usa igual en el sitio publicado y en el diseño del canvas. */
(function () {
  'use strict';
  if (window.AireSite) return;

  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  // Solo deja pasar URLs seguras (evita javascript: u otros esquemas si alguien carga algo raro en el CMS).
  var safeUrl = function (u) {
    u = String(u || '').trim();
    if (/^(https?:|mailto:|tel:|#|\/|data:image\/svg\+xml)/i.test(u)) return u;
    if (/^[a-z0-9._\-\/]+$/i.test(u)) return u; // ruta relativa simple (assets/...)
    return '#';
  };
  var waUrl = function (num, text) {
    return 'https://wa.me/' + String(num || '').replace(/\D/g, '') + (text ? '?text=' + encodeURIComponent(text) : '');
  };
  var slugify = function (t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  };
  var FONT_HERO = '"Helvetica Neue", "HelveticaNeue", Helvetica, "Inter", Arial, sans-serif';
  var ROUTES = { home: '/', trabajos: '/trabajos/', index: '/contenido/', info: '/info/', contacto: '/contacto/' };

  function mount(root, cfg) {
    var S = cfg.settings || {};
    // orden: el número "Orden" de Sanity (menor primero); los proyectos sin número van al final,
    // por año (más nuevo primero) → estado (terminada/en obra, en proceso, proyecto) → nombre
    var RANK = function (st) { st = (st || '').toLowerCase(); return /terminad|en obra/.test(st) ? 0 : /proceso|progreso/.test(st) ? 1 : /proyecto|propuesta/.test(st) ? 2 : 3; };
    var byDate = function (a, b) {
      return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0) || RANK(a.status) - RANK(b.status) || String(a.title).localeCompare(String(b.title), 'es', { numeric: true });
    };
    var ORD = function (p) { return typeof p.order === 'number' ? p.order : 1e9; };
    var P = (cfg.projects || []).slice().sort(function (a, b) { return ORD(a) - ORD(b) || byDate(a, b); });
    var A = cfg.asset || function (p) { return p; };
    var IMG = function (p, w) { return safeUrl(cfg.image ? cfg.image(p, w) : A(p)); };
    // src + srcset/sizes (solo si el servidor de imágenes devuelve tamaños distintos)
    var SRC = function (p, ws, sizes) {
      var urls = ws.map(function (w) { return IMG(p, w); });
      var out = ' src="' + esc(urls[Math.min(1, urls.length - 1)]) + '"';
      if (urls[0] !== urls[urls.length - 1]) out += ' srcset="' + urls.map(function (u, k) { return esc(u) + ' ' + ws[k] + 'w'; }).join(', ') + '" sizes="' + sizes + '"';
      return out;
    };
    // solo srcset/sizes, para <source> (sin tamaños distintos queda una sola dirección)
    var SRCSET = function (p, ws, sizes) {
      var urls = ws.map(function (w) { return IMG(p, w); });
      return urls[0] === urls[urls.length - 1] ? ' srcset="' + esc(urls[0]) + '"'
        : ' srcset="' + urls.map(function (u, k) { return esc(u) + ' ' + ws[k] + 'w'; }).join(', ') + '" sizes="' + sizes + '"';
    };
    // medidas reales (las calcula build.js / Sanity): evitan saltos y que el lazy-load cargue todo de golpe
    var DIM = function (pic) { var d = pic.dims; return d ? ' width="' + d[0] + '" height="' + d[1] + '"' : ' width="1500" height="1000"'; };
    var routing = cfg.router === 'path';
    var off = [];
    var on = function (el, ev, fn, opt) { el.addEventListener(ev, fn, opt); off.push(function () { el.removeEventListener(ev, fn, opt); }); };
    var q = function (s) { return root.querySelector(s); };
    var qa = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var mm = function (m) { return !!(window.matchMedia && window.matchMedia(m).matches); };
    var reduced = mm('(prefers-reduced-motion: reduce)');
    var finePointer = mm('(pointer:fine)');
    var studio = S.studio || 'AIRE';
    var ig = safeUrl(S.instagram_url || '#');
    var tel = waUrl(S.whatsapp_number);
    var phones = (S.phones && S.phones.length) ? S.phones : (S.phone_display ? [{ display: S.phone_display, number: S.whatsapp_number }] : []);
    var telLink = function (p, noName) { return '<a class="a-tel" href="' + esc(waUrl(p.number)) + '" target="_blank" rel="noopener noreferrer">' + (p.name && noName !== true ? esc(p.name) + ' ' : '') + esc(p.display) + '</a>'; };
    var slug = function (p) { return p.slug || slugify(p.title); };
    var projPath = function (p) { return '/proyecto/' + slug(p) + '/'; };
    var href = function (route) { return routing ? (ROUTES[route] || route) : '#'; };

    root.classList.add('aire');
    if (routing) root.classList.add('pub');   // sitio publicado: la página ocupa al menos una pantalla (pie abajo)
    if (finePointer) root.classList.add('has-cursor');

    /* ---------- slides de portada: solo fotos de obras terminadas, nunca renders ni dibujos ---------- */
    // categorías de imagen: Terminado, En obra, Render, Dibujo ("Foto" = Terminado, datos viejos)
    var isDone = function (c) { return c === 'Terminado' || c === 'Foto' || !c; };
    var firstPhoto = function (p) { var c = p.cats || [], im = p.images || [], k; for (k = 0; k < im.length; k++) if (isDone(c[k])) return im[k]; return ''; };
    // portada horizontal del proyecto; si esa misma imagen está en la galería como Render, Dibujo o En obra, no se usa
    var heroPhoto = function (p) { var k = p.hero ? (p.images || []).indexOf(p.hero) : -1; return p.hero && (k < 0 || isDone((p.cats || [])[k])) ? p.hero : ''; };
    var done = P.filter(function (p) { return /terminad/i.test(p.status || ''); });
    var slidesOf = function (list, img) { return list.map(function (p) { return { img: img(p), cel: p.heroCel || '', proj: P.indexOf(p) }; }).filter(function (s) { return s.img; }); };
    var feat = done.filter(function (p) { return p.featured; });
    // marcadas con portada horizontal → cualquiera con portada horizontal → primera foto terminada
    var slides = [[feat, heroPhoto], [done, heroPhoto], [feat, firstPhoto], [done, firstPhoto]]
      .reduce(function (r, o) { return r.length ? r : slidesOf(o[0], o[1]); }, []);
    // el carrusel arranca en un orden distinto en cada visita (Fisher-Yates)
    for (var si = slides.length - 1; si > 0; si--) { var sj = Math.floor(Math.random() * (si + 1)), st = slides[si]; slides[si] = slides[sj]; slides[sj] = st; }
    // Sanity: recorte 4:5 hecho por el servidor (evita estirar renders/fotos horizontales) y más calidad en dibujos
    var CARD = function (u, dib) {
      var ws = dib ? [900, 1400] : [500, 900, 1300];
      var urls = ws.map(function (w) {
        var x = IMG(u, w);
        if (!/cdn\.sanity\.io/.test(x)) return x;
        return dib ? x.replace('q=75', 'q=88') : x.replace('fit=max', 'fit=crop&h=' + Math.round(w * 1.25)).replace('q=75', 'q=80');
      });
      var out = ' src="' + esc(urls[1]) + '"';
      if (urls[0] !== urls[urls.length - 1]) out += ' srcset="' + urls.map(function (x, k) { return esc(x) + ' ' + ws[k] + 'w'; }).join(', ') + '" sizes="(max-width: 760px) 50vw, 30vw"';
      return out;
    };
    var leftIdx = function (p) {
      var im = p.images || [], ct = p.cats || [];
      var order = ['Dibujo', 'Render', 'En obra', 'Terminado'];
      for (var j = 0; j < order.length; j++) for (var k = 0; k < im.length; k++) if (order[j] === 'Terminado' ? isDone(ct[k]) : ct[k] === order[j]) return k;
      return 0;
    };

    var navLinks = function (cls) {
      return '<a href="' + href('trabajos') + '" data-go="trabajos"' + cls + '>Trabajos</a>' +
        '<a href="' + href('index') + '" data-go="index"' + cls + '>Contenido</a>' +
        '<a href="' + href('info') + '" data-go="info"' + cls + '>Info</a>' +
        '<a href="' + esc(ig) + '" target="_blank" rel="noopener noreferrer">Instagram</a>';
    };

    /* ---------- estructura ---------- */
    root.innerHTML =
      '<a class="a-skip" href="#contenido">Saltar al contenido</a>' +
      '<header class="a-nav">' +
        '<a class="a-brand" href="' + href('home') + '" data-go="home" aria-label="' + esc(studio) + ', inicio">' + esc(studio) + '</a>' +
        '<nav class="a-mid" aria-label="Principal">' + navLinks('') + '</nav>' +
        '<a class="a-contact" href="' + href('contacto') + '" data-go="contacto">Contacto</a>' +
        '<button class="a-menu-btn" type="button" data-menu aria-expanded="false" aria-controls="a-menu">Menú</button>' +
      '</header>' +
      '<div class="a-menu" id="a-menu" role="dialog" aria-modal="true" aria-label="Menú" hidden><div class="a-menu-top"><span>' + esc(studio) + '</span><button type="button" data-menu-close>Cerrar</button></div>' +
        '<nav class="a-menu-links" aria-label="Menú mobile">' + navLinks('') + '<a href="' + href('contacto') + '" data-go="contacto">Contacto</a></nav></div>' +
      '<main id="contenido" tabindex="-1" style="flex:1 0 auto;outline:none">' +
        '<section data-page="home" aria-label="Inicio">' +
          '<h1 class="sr-only">' + esc(studio) + (S.studio_full ? ' — ' + esc(S.studio_full) : '') + '</h1>' +
          '<div class="a-hero">' +
            slides.map(function (s, i) {
              // en celular vertical va la "Portada para celular", si el proyecto la tiene; si no, la horizontal recortada
              var cel = s.cel ? '<source media="(max-width: 720px) and (orientation: portrait)"' + SRCSET(s.cel, [800, 1200, 1600, 2000], '75vh') + '>' : '';
              return '<picture>' + cel + '<img class="a-slide' + (i === 0 ? ' on' : '') + '"' + SRC(s.img, [800, 1200, 1600, 2000, 2400], '100vw') + ' alt="" decoding="async"' + (i === 0 ? ' fetchpriority="high"' : ' loading="lazy"') + '></picture>';
            }).join('') +
            '<div class="a-shade"></div>' +
            '<canvas class="a-dots" aria-hidden="true"></canvas>' +
            (slides.length ? '<a class="a-hero-card" href="#"><span></span><i aria-hidden="true">+</i></a>' : '') +
          '</div>' +
          '<section class="a-works" data-works aria-labelledby="h-trabajos">' +
            '<div class="a-head"><h2 id="h-trabajos" class="a-h2">Trabajos</h2></div>' +
            '<div><div class="a-grid"></div></div>' +
          '</section>' +
        '</section>' +
        '<section data-page="index" class="a-page-pad" hidden><div class="a-head"><h1 class="a-h2">Contenido</h1></div><div class="a-index"></div></section>' +
        '<section data-page="info" class="a-page-pad" hidden><h1 class="sr-only">Info</h1><div class="a-info"></div></section>' +
        '<section data-page="proyecto" class="a-page-pad" hidden><div class="a-proj"></div></section>' +
        '<section data-page="contacto" class="a-contact-page" hidden><h1 class="sr-only">Contacto</h1><div class="a-contacto"></div></section>' +
        '<section data-page="notfound" class="a-page-pad" hidden><div class="a-404">' +
          '<p class="a-404-num" aria-hidden="true">404</p>' +
          '<h1 class="a-lead" style="margin:0">Esta página no existe (todavía).</h1>' +
          '<p style="margin:0">Puede que la dirección haya cambiado. Mientras tanto, se nos cayeron unos muebles.</p>' +
          '<p style="margin:0"><a class="a-link" href="' + href('home') + '" data-go="home">Volver al inicio</a> · <a class="a-link" href="' + href('index') + '" data-go="index">Ver todos los proyectos</a></p>' +
          '<div class="a-fall" aria-hidden="true"></div>' +
          '<button type="button" class="a-fall-again" data-drop>Volver a tirarlos</button>' +
        '</div></section>' +
      '</main>' +
      '<footer class="a-foot"></footer>' +
      '<div class="a-modal-root"></div>' +
      '<img class="a-float" alt="" aria-hidden="true">' +
      '<div class="a-cursor" aria-hidden="true"><span></span></div>';

    /* ---------- 404: muebles de línea que caen (solo CSS, sin librerías) ---------- */
    var FURN = [
      { w: 60, h: 92, d: '<path d="M14 4V88M14 50H52V88M14 4H22M14 50V88"/>' },                                              // silla
      { w: 150, h: 72, d: '<path d="M4 8H146M4 14H146M4 8V14M146 8V14M14 14V70M136 14V70"/>' },                              // mesa
      { w: 52, h: 130, d: '<path d="M26 34V126M12 126H40M8 34L18 6H34L44 34Z"/>' },                                          // lámpara
      { w: 50, h: 62, d: '<path d="M6 8H44M12 8L8 60M38 8L42 60M10 36H40"/>' },                                               // banqueta
      { w: 54, h: 96, d: '<path d="M12 64H42L38 94H16Z M27 64C27 44 12 38 6 20M27 64C27 40 42 32 48 14M27 64V16"/>' },       // planta
      { w: 130, h: 74, d: '<path d="M6 22H124V66H6Z M6 42H124 M6 22V12H16V42 M124 22V12H114V42 M16 66V74 M114 66V74"/>' },   // sillón
      { w: 70, h: 110, d: '<path d="M4 4H66V106H4Z M4 55H66 M30 28H40 M30 80H40"/>' }                                       // mueble
    ];
    function dropFurniture() {
      var box = q('.a-fall'); if (!box) return;
      var order = FURN.map(function (f, i) { return i; }).sort(function () { return Math.random() - .5; });
      var n = order.length, html = '';
      order.forEach(function (fi, k) {
        var f = FURN[fi];
        var left = 2 + (k / n) * 86 + Math.random() * 4;
        var tip = k === 3;                                               // uno queda volcado
        var r = tip ? -90 : Math.round((Math.random() - .5) * 12);
        if (tip) left = Math.max(left, 12);
        html += '<div class="a-piece' + (k === 0 ? ' acc' : '') + (tip ? ' tip' : '') + '" style="left:' + left.toFixed(1) + '%;--r:' + r + 'deg;--r0:' + Math.round((Math.random() - .5) * 120) + 'deg;--d:' + (k * 0.14 + Math.random() * 0.1).toFixed(2) + 's">' +
          '<svg width="' + f.w + '" height="' + f.h + '" viewBox="0 0 ' + f.w + ' ' + f.h + '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round">' + f.d + '</svg></div>';
      });
      box.innerHTML = html;
    }
    on(root, 'click', function (e) { var t = e.target.closest && e.target.closest('[data-drop]'); if (t) dropFurniture(); });
    // los muebles se pueden arrastrar; al soltarlos vuelven a caer al piso
    var drag = null;
    on(root, 'pointerdown', function (e) {
      var el = e.target.closest && e.target.closest('.a-piece');
      if (!el || e.button > 0) return;
      e.preventDefault();
      var box = el.parentNode.getBoundingClientRect(), r = el.getBoundingClientRect();
      el.style.animation = 'none'; el.style.transition = 'none';
      el.style.left = (r.left - box.left + (el.classList.contains('tip') ? r.width : 0)) + 'px';
      el.style.transform = 'translate(0,0) rotate(' + (el.style.getPropertyValue('--r') || '0deg') + ')';
      drag = { el: el, x: e.clientX, y: e.clientY, base0: parseFloat(el.style.bottom) || 0, left: parseFloat(el.style.left), rot: el.style.getPropertyValue('--r') || '0deg', bw: box.width, ew: r.width };
      el.classList.add('drag');
      try { el.setPointerCapture(e.pointerId); } catch (er) {}
    });
    on(root, 'pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = Math.min(drag.base0, e.clientY - drag.y);
      drag.dx = dx; drag.dy = dy;
      drag.el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + drag.rot + ')';
      if (cur) { cur.style.transform = 'translate3d(' + e.clientX + 'px,' + e.clientY + 'px,0)'; }
    });
    // gravedad simple: cada mueble cae hasta el piso o hasta la tapa del que tenga debajo (se pueden apilar)
    function settle(moved) {
      var box = q('.a-fall'); if (!box) return;
      var floor = box.getBoundingClientRect().bottom;
      var items = Array.prototype.slice.call(box.querySelectorAll('.a-piece')).map(function (el) {
        var r = el.getBoundingClientRect();
        return { el: el, l: r.left, r: r.right, h: r.height, bottom: floor - r.bottom };
      }).sort(function (a, b) { return a.bottom - b.bottom; });
      var placed = [];
      items.forEach(function (it) {
        var land = 0;
        placed.forEach(function (o) {
          if (it.l < o.r - 6 && it.r > o.l + 6) {
            var top = o.land + o.h;
            if (top <= it.bottom + 4) land = Math.max(land, top);
          }
        });
        it.land = land;
        placed.push(it);
        var drop = it.bottom - land, el = it.el;
        var base = parseFloat(el.style.bottom) || 0;
        var rot = el.style.getPropertyValue('--r') || '0deg';
        el.style.animation = 'none';
        if (Math.abs(drop) < 0.5 && el !== moved) return;
        // se ubica en la posición final y arranca desde donde está, con transición hacia abajo
        el.style.transition = 'none';
        el.style.bottom = land + 'px';
        el.style.transform = 'translate(0,' + (-(drop)) + 'px) rotate(' + rot + ')';
        void el.offsetWidth;
        var ms = Math.round(Math.min(700, 160 + Math.sqrt(Math.max(0, drop)) * 22));
        el.style.transition = 'transform ' + ms + 'ms cubic-bezier(.55,0,1,.45)';
        el.style.transform = 'translate(0,0) rotate(' + rot + ')';
        void base;
      });
    }
    var endDrag = function () {
      if (!drag) return;
      var d = drag; drag = null;
      var left = Math.max(0, Math.min(d.bw - d.ew, d.left + (d.dx || 0)));
      // fija la posición actual (sin transform) para que la gravedad calcule desde ahí
      var base = parseFloat(d.el.style.bottom) || 0;
      d.el.style.transition = 'none';
      d.el.style.left = left + 'px';
      d.el.style.bottom = (base - (d.dy || 0)) + 'px';
      d.el.style.transform = 'translate(0,0) rotate(' + d.rot + ')';
      d.el.classList.remove('drag');
      void d.el.offsetWidth;
      settle(d.el);
    };
    on(root, 'pointerup', endDrag);
    on(root, 'pointercancel', endDrag);

    /* ---------- trabajos ---------- */
    q('.a-grid').innerHTML = P.map(function (p, i) {
      var meta = esc(p.year) + (p.location ? ' — ' + esc(p.location) : '');
      // regla del grid (ver abajo): izquierda prioriza Dibujo, derecha prioriza Terminado.
      var im = p.images || [], ct = p.cats || [];
      var pick = function (test, skip) { for (var k = 0; k < im.length; k++) if (k !== skip && test(ct[k])) return k; return -1; };
      var is = function (n) { return function (c) { return n === 'Terminado' ? isDone(c) : c === n; }; };
      // izquierda: Dibujo > Render > En obra > Terminado · derecha: Terminado > Render > En obra > Dibujo (nunca la misma)
      var first = function (order, skip) { for (var j = 0; j < order.length; j++) { var x = pick(is(order[j]), skip); if (x >= 0) return x; } return -1; };
      var kd = first(['Dibujo', 'Render', 'En obra', 'Terminado'], -1);
      if (kd < 0) kd = 0;
      var kf = first(['Terminado', 'Render', 'En obra', 'Dibujo'], kd);
      if (kf < 0) kf = kd;
      var i1 = im[kd] || '', i2 = p.cover || im[kf] || i1;
      // proyectos "En progreso": a la derecha va el nombre (sin foto) y el cursor pasa a ser un botón "En progreso"
      var prog = /progreso|proceso/i.test(p.status || '');
      var right = prog
        ? '<div class="a-ph a-prog"><div class="a-prog-t"><b>' + esc(p.title) + '</b><span>' + meta + '</span><span class="a-prog-b">En proceso</span></div></div>'
        : '<div class="a-ph"><img' + CARD(i2, false) + ' alt="" loading="lazy" decoding="async" width="900" height="1125"></div>';
      // al pasar el mouse, el nombre tapa el plano de la izquierda y la foto queda a la vista (en proceso ya se lee a la derecha)
      var info = prog ? '' : '<div class="a-card-info" aria-hidden="true"><b>' + esc(p.title) + '</b><span>' + meta + '</span></div>';
      return '<a class="a-card' + (prog ? ' prog" data-cursor="En proceso' : '') + '" href="' + (routing ? projPath(p) : '#') + '" data-p="' + i + '">' +
        '<div class="a-pair">' +
          '<div class="a-ph' + (ct[kd] === 'Dibujo' ? ' dib' : '') + '"><img' + CARD(i1, ct[kd] === 'Dibujo') + ' alt="' + esc(p.title) + ', imagen principal" loading="lazy" decoding="async" width="900" height="1125">' + info + '</div>' +
          right +
        '</div>' +
        '<div class="a-cap"><b>' + esc(p.title) + '</b> <span>' + meta + '</span></div></a>';
    }).join('');

    /* ---------- índice ---------- */
    var byYear = P.map(function (p, i) { return { p: p, i: i }; }).sort(function (a, b) { return byDate(a.p, b.p); });
    q('.a-index').innerHTML = byYear.map(function (o) {
        return '<a class="a-row" href="' + (routing ? projPath(o.p) : '#') + '" data-p="' + o.i + '"><span>' + esc(o.p.title) + '</span><span class="c">' + esc(o.p.category) + '</span><span>' + esc(o.p.year) + '</span><span>' + esc(o.p.status) + '</span></a>';
      }).join('');

    /* ---------- info ---------- */
    var ab = S.about || {}, pars = ab.paragraphs || [], half = Math.ceil(pars.length / 2);
    var ps = function (a) { return '<div>' + a.map(function (t) { return '<p>' + esc(t) + '</p>'; }).join('') + '</div>'; };
    // una sola etiqueta "Info" a la izquierda; a la derecha, los bloques uno debajo del otro (sin contacto: tiene su página)
    q('.a-info').innerHTML =
      '<p class="lbl a-h2" aria-hidden="true">Info</p><div class="a-info-body">' +
        '<div class="ct2">' + ps(pars.slice(0, half)) + ps(pars.slice(half)) + '</div>' +
      '</div>';

    /* ---------- contacto ---------- */
    var c = S.contact || {};
    // contacto: solo datos, en una línea como la referencia (dirección · WhatsApp · mail · Instagram)
    q('.a-contacto').innerHTML =
      '<address class="a-cc"><a style="display:inline-block" href="' + esc('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((ab.address || '') + ', ' + (ab.city || '') + ', Argentina')) + '" target="_blank" rel="noopener noreferrer" aria-label="' + esc((ab.address || '') + ', ' + (ab.city || '')) + ', ver en Google Maps">' + esc(ab.address) + '<br>' + esc(ab.city) + '</a></address>' +
      (phones.length ? '<div class="a-cc"><span>WhatsApp</span><br>' + phones.map(telLink).join('<br>') + '</div>' : '') +
      (S.email ? '<div class="a-cc"><span>Mail</span><br><a href="mailto:' + esc(S.email) + '">' + esc(S.email) + '</a></div>' : '') +
      '<div class="a-cc r"><span>Instagram</span><br><a href="' + esc(ig) + '" target="_blank" rel="noopener noreferrer">' + esc(S.instagram_handle || '') + '</a></div>';


    /* ---------- pie ---------- */
    var year = new Date().getFullYear();
    q('.a-foot').innerHTML =
      '<div><b style="font-weight:700">' + esc(studio) + '</b> / ' + esc(S.studio_full || '') + '</div>' +
      '<a href="' + esc(ig) + '" target="_blank" rel="noopener noreferrer">' + esc(S.instagram_handle || 'Instagram') + '</a>' +
      '<div class="tels">' + phones.map(function (p) { return telLink(p, true); }).join(' / ') + '</div>' +
      '<div class="r credit">© ' + year + '</div>';

    /* ---------- metadatos por página (título, descripción, canónica) ---------- */
    var baseDesc = S.seo_description || '';
    function setMeta(title, desc, path) {
      if (!routing) return;
      document.title = title;
      var d = document.querySelector('meta[name="description"]'); if (d) d.setAttribute('content', desc || baseDesc);
      var cn = document.querySelector('link[rel="canonical"]');
      if (!cn) { cn = document.createElement('link'); cn.rel = 'canonical'; document.head.appendChild(cn); }
      cn.setAttribute('href', location.origin + path);
    }
    var fullName = studio + (S.studio_full ? ' — ' + S.studio_full : '');

    /* ---------- navegación ---------- */
    var page = 'home';
    /* ---------- animaciones: los bloques aparecen suave al entrar en pantalla ---------- */
    var RV = '.a-head, .a-card, .a-index .a-row, .a-info > *, .a-info-body > *, .a-proj-side > *, .a-prow, .a-proj-nav, .a-contacto > *, .a-404 > *';
    var rvIo = (!reduced && window.IntersectionObserver) ? new IntersectionObserver(function (en) {
      en.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('rv-in'); rvIo.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.01 }) : null;
    function reveal(scope) {
      scope = scope || root;
      // fotos: aparecen con un fundido cuando terminan de cargar (las ya cargadas se muestran directo)
      scope.querySelectorAll('.a-ph img, .a-zoom img').forEach(function (im) { if (im.complete && im.naturalWidth) im.classList.add('ld'); });
      if (!rvIo) return;
      scope.querySelectorAll(RV).forEach(function (el) {
        if (el.classList.contains('rv')) return;
        var k = 0, sib = el;
        while ((sib = sib.previousElementSibling) && k < 4) k++;
        el.classList.add('rv'); el.style.setProperty('--rv-d', (k * 70) + 'ms');
        rvIo.observe(el);
      });
    }
    on(root, 'load', function (e) { if (e.target && e.target.tagName === 'IMG') e.target.classList.add('ld'); }, true);
    on(root, 'error', function (e) { if (e.target && e.target.tagName === 'IMG') e.target.classList.add('ld'); }, true);

    function showPage(name) {
      var changed = page !== name;
      page = name;
      qa('[data-page]').forEach(function (s) { s.hidden = s.getAttribute('data-page') !== name; });
      qa('.a-mid a[data-go], .a-menu-links a[data-go]').forEach(function (a) {
        var cur = a.getAttribute('data-go') === name || (name === 'proyecto' && a.getAttribute('data-go') === 'trabajos');
        if (cur) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      requestNav();
      if (name === 'notfound') dropFurniture();
      if (name === 'home') { measure(); kick(); }
      if (name === 'home') resumeSlides(); else pauseSlides();
      // entrada de página: fundido + leve subida
      var sec = q('[data-page="' + name + '"]');
      if (sec && changed && !reduced && name !== 'home') { sec.classList.remove('pg-in'); void sec.offsetWidth; sec.classList.add('pg-in'); }
      reveal(sec || root);
    }
    function toTop() { if (routing) window.scrollTo(0, 0); else root.scrollIntoView({ block: 'start' }); }
    function focusMain() { var m = q('#contenido'); if (m && m.focus) try { m.focus({ preventScroll: true }); } catch (e) { m.focus(); } }
    function go(route, opts) {
      opts = opts || {};
      closeMenu(); closeModal();
      var path = ROUTES[route] || '/';
      if (route.indexOf('proyecto/') === 0) {
        var pi = bySlug(route.slice(9).replace(/\/$/, ''));
        if (pi < 0) { route = 'notfound'; path = null; }
        else {
          renderProject(pi); if (page === 'proyecto') page = ''; showPage('proyecto'); toTop();
          path = projPath(P[pi]);
          setMeta(P[pi].title + ' — ' + studio, P[pi].description, path);
        }
      }
      if (route === 'trabajos') {
        showPage('home');
        var w = q('[data-works]');
        if (w) w.scrollIntoView({ behavior: opts.instant || reduced ? 'auto' : 'smooth', block: 'start' });
        setMeta('Trabajos — ' + studio, baseDesc, path);
      } else if (route === 'notfound') {
        showPage('notfound'); toTop();
        if (routing) document.title = 'Página no encontrada — ' + studio;
      } else if (route.indexOf('proyecto/') !== 0) {
        var name = ROUTES[route] ? route : 'home';
        showPage(name); toTop();
        var titles = { home: fullName, index: 'Contenido — ' + studio, info: 'Info — ' + studio, contacto: 'Contacto — ' + studio };
        setMeta(titles[name], name === 'contacto' ? (c.intro || baseDesc) : baseDesc, path);
      }
      if (!opts.instant) focusMain();
      if (routing && !opts.fromHistory && path && location.pathname !== path) history.pushState(null, '', path);
    }
    function routeFromPath(p) {
      p = (p || '/').replace(/\/index\.html$/, '/');
      if (p === '/' || p === '') return 'home';
      var m = p.match(/^\/proyecto\/([^\/]+)\/?$/);
      if (m) return 'proyecto/' + m[1];
      for (var k in ROUTES) if (ROUTES[k] === p || ROUTES[k] === p + '/') return k;
      return 'notfound';
    }
    on(root, 'click', function (e) {
      if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var t = e.target.closest ? e.target.closest('[data-go],[data-menu],[data-menu-close],[data-p],[data-close],[data-lb]') : null;
      if (!t || !root.contains(t)) return;
      if (t.hasAttribute('data-go')) { e.preventDefault(); go(t.getAttribute('data-go')); }
      else if (t.hasAttribute('data-p')) { e.preventDefault(); openProject(+t.getAttribute('data-p')); }
      else if (t.hasAttribute('data-menu')) { openMenu(); }
      else if (t.hasAttribute('data-menu-close')) { closeMenu(true); }
      else if (t.hasAttribute('data-close')) { closeModal(); }
      else if (t.hasAttribute('data-lb')) { var lb = t.getAttribute('data-lb').split(':'); openLightbox(+lb[0], +lb[1], t); }
    });
    var lock = function (v) { if (routing) document.documentElement.style.overflow = v ? 'hidden' : ''; };
    function openMenu() {
      var m = q('.a-menu'); m.hidden = false; lock(true);
      q('[data-menu]').setAttribute('aria-expanded', 'true');
      var f = m.querySelector('a'); if (f) f.focus();
    }
    function closeMenu(returnFocus) {
      var m = q('.a-menu'); if (!m || m.hidden) return;
      m.hidden = true; lock(false);
      var b = q('[data-menu]'); b.setAttribute('aria-expanded', 'false');
      if (returnFocus) b.focus();
    }
    if (routing) {
      on(window, 'popstate', function () { go(routeFromPath(location.pathname), { fromHistory: true, instant: true }); });
    }

    /* ---------- carrusel de imágenes del proyecto ---------- */
    var LB = null;
    function closeModal() {
      var mr = q('.a-modal-root'); if (!mr || !mr.firstChild) return;
      mr.innerHTML = ''; lock(false);
      if (LB && LB.from && LB.from.focus) LB.from.focus();
      LB = null;
    }
    function lbShow() {
      var m = q('.a-lb'); if (!m || !LB) return;
      var im = m.querySelector('.a-lb-img');
      im.classList.remove('sw'); void im.offsetWidth; im.classList.add('sw');
      im.src = IMG(LB.imgs[LB.k], 2400);
      im.alt = LB.title + ', imagen ' + (LB.k + 1) + ' de ' + LB.imgs.length;
      m.querySelector('.a-lb-n').textContent = (LB.k + 1) + ' / ' + LB.imgs.length + (LB.cats && LB.cats[LB.k] ? ' · ' + LB.cats[LB.k] : '');
      // precarga la siguiente
      if (LB.imgs.length > 1) { var nx = new Image(); nx.src = IMG(LB.imgs[(LB.k + 1) % LB.imgs.length], 2400); }
    }
    function lbStep(d) { if (!LB) return; LB.k = (LB.k + d + LB.imgs.length) % LB.imgs.length; lbShow(); }
    function openLightbox(i, k, from) {
      var p = P[i]; if (!p) return;
      var list = projPics(p, PF.i === i ? PF.cat : '');
      showLightbox({ imgs: list.map(function (d) { return d.url; }), cats: list.map(function (d) { return d.cat; }), k: list[k] ? k : 0, title: p.title || '', from: from });
    }
    function showLightbox(state) {
      LB = state;
      var many = LB.imgs.length > 1;
      var mr = q('.a-modal-root');
      mr.innerHTML =
        '<div class="a-lb" role="dialog" aria-modal="true" aria-label="Imágenes de ' + esc(LB.title) + '">' +
          '<div class="a-lb-top"><span>' + esc(LB.title) + ' <span class="a-lb-n" style="color:var(--mu)" aria-live="polite"></span></span><button type="button" data-close>Cerrar</button></div>' +
          '<div class="a-lb-stage">' +
            (many ? '<button type="button" class="a-lb-prev" aria-label="Imagen anterior">←</button>' : '') +
            '<img class="a-lb-img" alt="" decoding="async">' +
            (many ? '<button type="button" class="a-lb-next" aria-label="Imagen siguiente">→</button>' : '') +
          '</div>' +
        '</div>';
      lock(true);
      if (many) {
        mr.querySelector('.a-lb-prev').addEventListener('click', function () { lbStep(-1); });
        mr.querySelector('.a-lb-next').addEventListener('click', function () { lbStep(1); });
        var x0 = null, st = mr.querySelector('.a-lb-stage');
        st.addEventListener('touchstart', function (e) { x0 = e.touches[0].clientX; }, { passive: true });
        st.addEventListener('touchend', function (e) {
          if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null;
          if (Math.abs(dx) > 40) lbStep(dx < 0 ? 1 : -1);
        });
      }
      lbShow();
      mr.querySelector('[data-close]').focus();
    }
    on(document, 'keydown', function (e) {
      if (e.key === 'Escape') { if (LB) closeModal(); else closeMenu(true); }
      else if (LB && e.key === 'ArrowRight') lbStep(1);
      else if (LB && e.key === 'ArrowLeft') lbStep(-1);
      else if (e.key === 'Tab' && (LB || !q('.a-menu').hidden)) {
        // mantiene el foco dentro del diálogo abierto
        var box = LB ? q('.a-lb') : q('.a-menu');
        var f = box ? box.querySelectorAll('a,button') : [];
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });

    /* ---------- página de proyecto ---------- */
    function bySlug(sl) { for (var i = 0; i < P.length; i++) if (slug(P[i]) === sl) return i; return -1; }
    function openProject(i) { if (P[i]) go('proyecto/' + slug(P[i])); }
    // arma filas de 1, 2 o 3 imágenes en un orden variado pero fijo para cada proyecto
    function projRows(p, n) {
      var h = 2166136261, key = slug(p);
      for (var c = 0; c < key.length; c++) { h ^= key.charCodeAt(c); h = Math.imul(h, 16777619); }
      var rnd = function () { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 1000) / 1000; };
      var rows = [], k = 0, last = 0;
      while (k < n) {
        var left = n - k, size;
        if (k === 0) size = 1;                                   // la primera, a todo el ancho
        else {
          var r = rnd();
          if (last === 1) size = r < 0.55 ? 2 : 3;                // después de una a todo el ancho, siempre grilla
          else size = r < 0.5 ? 1 : (last === 2 ? 3 : 2);         // después de una grilla, ancho completo o la otra grilla
        }
        size = Math.min(size, left);
        if (left - size === 1 && size > 1 && n > 2) size = size === 3 ? 2 : size; // no deja una sola suelta al final si se puede evitar
        var idx = []; for (var j = 0; j < size; j++) idx.push(k + j);
        rows.push({ n: size, idx: idx }); k += size; last = size;
      }
      return rows;
    }
    /* imágenes del proyecto, con filtro por categoría (Terminado · En obra · Render · Dibujo · Antes).
       Las de antes de la obra viven aparte (p.antes): se ven solo con su filtro, nunca en Todo ni en las portadas */
    var CATS = ['Terminado', 'En obra', 'Render', 'Dibujo'], PF = { i: -1, cat: '' };
    var catOf = function (p, k) { var c = (p.cats || [])[k]; return c === 'Foto' || !c ? 'Terminado' : c; };
    function projPics(p, cat) {
      if (cat === 'Antes') return (p.antes || []).map(function (d) { return { url: d.url, cat: 'Antes', dims: d.dims }; });
      return (p.images || []).map(function (u, k) { return { url: u, cat: catOf(p, k), dims: (p.dims || [])[k] }; }).filter(function (d) { return !cat || d.cat === cat; });
    }
    function projFilter(p) {
      var count = function (c) { return projPics(p, c).length; };
      var present = CATS.filter(count);
      if (present.length < 2) present = [];   // con una sola categoría alcanza con Todo
      if (count('Antes')) present.push('Antes');
      if (!present.length) return '';
      return '<div class="a-pfilter" role="group" aria-label="Filtrar imágenes"><button type="button" data-pf="" aria-pressed="true">Todo <span>' + count('') + '</span></button>' +
        present.map(function (c) { return '<button type="button" data-pf="' + c + '" aria-pressed="false">' + c + ' <span>' + count(c) + '</span></button>'; }).join('') + '</div>';
    }
    function projImgs(i, cat) {
      var p = P[i], list = projPics(p, cat);
      PF = { i: i, cat: cat };
      return projRows(p, list.length).map(function (row) {
        var ws = row.n === 1 ? [800, 1200, 1600, 2000] : (row.n === 2 ? [600, 900, 1200] : [400, 700, 1000]);
        var sz = '(max-width: 760px) 100vw, ' + (row.n === 1 ? 66 : row.n === 2 ? 33 : 22) + 'vw';
        return '<div class="a-prow n' + row.n + '">' + row.idx.map(function (j) {
          var d = list[j];
          return '<button type="button" class="a-zoom' + (d.cat === 'Dibujo' ? ' dib' : '') + '" data-lb="' + i + ':' + j + '" aria-label="Ampliar imagen ' + (j + 1) + ' de ' + list.length + '"><img' + SRC(d.url, ws, sz) + DIM(d) + ' alt="' + esc(p.title) + ', ' + (d.cat === 'Antes' ? 'antes de la obra' : esc(d.cat.toLowerCase())) + ', imagen ' + (j + 1) + '" decoding="async"' + (j > 1 ? ' loading="lazy"' : '') + '></button>';
        }).join('') + '</div>';
      }).join('');
    }
    on(root, 'click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-pf]') : null;
      if (!b) return;
      var box = q('.a-proj-imgs'); if (!box || PF.i < 0) return;
      qa('[data-pf]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      box.classList.add('sw');
      setTimeout(function () { box.innerHTML = projImgs(PF.i, b.getAttribute('data-pf')); box.classList.remove('sw'); reveal(box); }, reduced ? 0 : 220);
    });

    function renderProject(i) {
      var p = P[i], imgs = p.images || [];
      var prev = P[(i - 1 + P.length) % P.length], next = P[(i + 1) % P.length];
      var row = function (k, v) { return v ? '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>' : ''; };
      q('.a-proj').innerHTML =
        '<article class="a-proj-grid">' +
          '<div class="a-proj-side">' +
            '<a href="' + href('trabajos') + '" data-go="trabajos" class="a-back"><svg width="26" height="10" viewBox="0 0 26 10" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M26 5H1.5M6 .8L1.5 5 6 9.2"/></svg>Trabajos</a>' +
            '<header><h1 class="a-title" style="margin:0">' + esc(p.title) + '</h1><p style="color:var(--mu);margin:4px 0 0">' + esc(p.year) + (p.location ? ' — ' + esc(p.location) : '') + '</p></header>' +
            (p.description ? '<p style="margin:0;font-size:14px;line-height:1.45">' + esc(p.description) + '</p>' : '') +
            '<dl class="a-dl">' + row('Tipo', p.category) + row('Ubicación', p.location) + row('Superficie', p.area) + row('Estado', p.status) + row('Equipo', p.team) + '</dl>' +
            ((p.planos && p.planos.length) ? '<div class="a-pdfs"><p class="a-pdfs-t">Planos</p>' + p.planos.map(function (d) { return '<a href="' + esc(d.url) + '?dl=" download target="_blank" rel="noopener">' + esc(d.title || 'Plano') + ' <span>PDF ↓</span></a>'; }).join('') + '</div>' : '') +
          '</div>' +
          '<div class="a-proj-col">' + projFilter(p) + '<div class="a-proj-imgs">' + projImgs(i, '') + '</div></div>' +
        '</article>' +
        (P.length > 1 ? '<nav class="a-proj-nav" aria-label="Otros proyectos"><a href="' + (routing ? projPath(prev) : '#') + '" data-go="proyecto/' + esc(slug(prev)) + '" rel="prev">← ' + esc(prev.title) + '</a>' +
          '<a href="' + (routing ? projPath(next) : '#') + '" data-go="proyecto/' + esc(slug(next)) + '" rel="next">' + esc(next.title) + ' →</a></nav>' : '');
    }

    /* ---------- cursor rojo (solo desktop con mouse) ---------- */
    var cur = q('.a-cursor'), curL = q('.a-cursor span'), cx = 0, cy = 0, cRaf = 0;
    if (finePointer) {
      on(root, 'mousemove', function (e) {
        if (root.classList.contains('w-md')) return;
        cx = e.clientX; cy = e.clientY;
        var t = e.target.closest ? e.target.closest('a,button,[role=button],label,summary,.a-piece') : null;
        var lb = t && t.getAttribute('data-cursor');
        if (lb && curL.textContent !== lb) curL.textContent = lb;
        cur.classList.toggle('lbl', !!lb);
        cur.classList.toggle('big', !!t && !lb);
        if (!cRaf) cRaf = requestAnimationFrame(function () { cRaf = 0; cur.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0)'; cur.classList.add('on'); });
      }, { passive: true });
      on(root, 'mouseleave', function () { cur.classList.remove('on'); });
    }

    /* ---------- índice: imagen flotante (solo desktop con mouse) ---------- */
    var fl = q('.a-float'), idx = q('.a-index');
    if (finePointer) {
      on(idx, 'mousemove', function (e) {
        var row = e.target.closest ? e.target.closest('.a-row[data-p]') : null;
        if (!row || root.classList.contains('w-md')) { fl.classList.remove('on'); return; }
        // contenido: portada vertical; proyectos en progreso muestran el dibujo (el mismo de Trabajos)
        var p = P[+row.getAttribute('data-p')], pi = p && p.images && p.images.length ? (/progreso|proceso/i.test(p.status || '') ? p.images[leftIdx(p)] : (p.cover || p.images[0])) : '';
        var src = pi ? IMG(pi, 600) : '';
        if (!src) { fl.classList.remove('on'); return; }
        if (fl.getAttribute('src') !== src) fl.setAttribute('src', src);
        var w = 300, h = 375, x = e.clientX + 28, y = e.clientY - h / 2;
        if (x + w > window.innerWidth - 12) x = e.clientX - w - 28;
        y = Math.max(12, Math.min(y, window.innerHeight - h - 12));
        fl.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
        fl.classList.add('on');
      }, { passive: true });
      on(idx, 'mouseleave', function () { fl.classList.remove('on'); });
    }

    /* ---------- palabra de portada: AIRE que se esfuma con el cursor ----------
       La palabra se ve entera y nítida. Cerca del cursor (radio ≈ 25% de la altura de letra) se vuelve polvo fino: se aleja del mouse,
       sube un poco, sigue la dirección del movimiento, flota ≈ 1 s y vuelve despacio (≈ 2,4 s).
       Nunca se dibujan recortes de la letra: el polvo son motas redondas de borde difuso, y el hueco en la palabra es una máscara
       (un punto por mota, ampliada con suavizado) que se abre y se cierra de a poco. Así no aparecen bloques ni escalones.
       Además, cada tanto una brisa cruza sola la palabra y la esfuma apenas (sin mouse; no corre con movimiento reducido).
       En celular, deslizando el dedo por las letras. El loop solo corre mientras hay motas fuera de lugar. */
    var hero = q('.a-hero'), cv = q('.a-dots'), ctx = cv.getContext('2d');
    var D = { W: 0, H: 0, dpr: 1, n: 0, raf: 0, vis: true, R: 40, gap: 3, unit: 8, off: null, mx: -1e4, my: -1e4, pvx: 0, pvy: 0, last: 0, moved: 0, puff: null };
    var FLOAT = 1.0, BACK = 2.4;
    function puffSprite() {
      var c = document.createElement('canvas'), s = 32; c.width = c.height = s;
      var g = c.getContext('2d'), gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      for (var i = 0; i <= 8; i++) { var r = i / 8, v = 1 - r * r; gr.addColorStop(r, 'rgba(255,255,255,' + (v * v).toFixed(3) + ')'); }
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      return c;
    }
    // difumina una grilla: cuatro pasadas de promedio de 5 en cada sentido
    function soften(a, b, cols, rows) {
      for (var p = 0; p < 4; p++) {
        for (var y = 0; y < rows; y++) for (var x = 0, o = y * cols; x < cols; x++) b[o + x] = ((x > 1 ? a[o + x - 2] : 0) + (x ? a[o + x - 1] : 0) + a[o + x] + (x < cols - 1 ? a[o + x + 1] : 0) + (x < cols - 2 ? a[o + x + 2] : 0)) / 5;
        for (var i = 0, n = cols * rows, c2 = cols * 2; i < n; i++) a[i] = ((i >= c2 ? b[i - c2] : 0) + (i >= cols ? b[i - cols] : 0) + b[i] + (i < n - cols ? b[i + cols] : 0) + (i < n - c2 ? b[i + c2] : 0)) / 5;
      }
    }
    function measure() {
      var W = Math.round(hero.clientWidth), H = Math.round(hero.clientHeight);
      if (W < 2 || H < 2) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      D.W = W; D.H = H; D.dpr = dpr;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      cv.style.width = W + 'px'; cv.style.height = H + 'px';
      if (!D.puff) D.puff = puffSprite();
      // la palabra se dibuja una vez en un canvas aparte; en cada cuadro se copia de ahí
      var o = document.createElement('canvas'); o.width = cv.width; o.height = cv.height;
      var g = o.getContext('2d', { willReadFrequently: true }), word = S.hero_word || 'AIRE';
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.font = '200 100px ' + FONT_HERO;
      var F = Math.min(100 * Math.min(W * (W < 1100 ? 0.82 : 0.6), 980) / (g.measureText(word).width || 1), H * 0.5);
      g.font = '200 ' + F + 'px ' + FONT_HERO; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff';
      g.fillText(word, W / 2, H / 2);
      var m = g.measureText(word), asc = m.actualBoundingBoxAscent || F * 0.7, des = m.actualBoundingBoxDescent || 0;
      D.R = Math.max(30, (asc + des) * 0.25);
      D.unit = Math.max(3, F / 60);                      // tamaño de la bocanada, proporcional a la letra
      var G = D.gap = Math.max(1.5, F / 190);            // separación entre motas
      // grilla de motas sobre la palabra, con un margen de 2 para que la máscara termine en cero
      var x0 = Math.max(0, W / 2 - m.width / 2 - 4 - 2 * G), y0 = Math.max(0, H / 2 - asc - 4 - 2 * G);
      var cols = Math.ceil((Math.min(W, W / 2 + m.width / 2 + 4 + 2 * G) - x0) / G), rows = Math.ceil((Math.min(H, H / 2 + des + 4 + 2 * G) - y0) / G);
      var X0 = Math.floor(x0 * dpr), Y0 = Math.floor(y0 * dpr), bw = Math.max(1, Math.ceil(cols * G * dpr)), bh = Math.max(1, Math.ceil(rows * G * dpr));
      var img = g.getImageData(X0, Y0, bw, bh).data, sum = new Float32Array(cols * rows), k = 1 / (G * dpr);
      for (var py = 0; py < bh; py++) {
        var row = Math.min(rows - 1, Math.floor((py + 0.5) * k)) * cols;
        for (var px = 0; px < bw; px++) { var al = img[(py * bw + px) * 4 + 3]; if (al) sum[row + Math.min(cols - 1, Math.floor((px + 0.5) * k))] += al; }
      }
      // cada mota pesa según cuánta letra hay en su lugar: en los bordes son más tenues
      var hx = [], hy = [], ci = [], w0 = [], full = 255 * G * dpr * G * dpr;
      x0 = X0 / dpr; y0 = Y0 / dpr;
      for (var c = 0; c < cols * rows; c++) if (sum[c] > full * 0.04) {
        hx.push(x0 + (c % cols + 0.5) * G); hy.push(y0 + (Math.floor(c / cols) + 0.5) * G); ci.push(c); w0.push(Math.min(1, sum[c] / full));
      }
      // copia sin lectura frecuente: queda en la placa de video y se dibuja más rápido
      var off = document.createElement('canvas'); off.width = cv.width; off.height = cv.height;
      off.getContext('2d').drawImage(o, 0, 0); D.off = off;
      var du = document.createElement('canvas'); var ds = W > 720 ? 0.5 : 1; du.width = Math.ceil(W * ds); du.height = Math.ceil(H * ds); D.dust = du; D.dctx = du.getContext('2d'); D.dctx.setTransform(ds, 0, 0, ds, 0, 0); D.ds = ds;
      var mk = document.createElement('canvas'); mk.width = cols; mk.height = rows;
      D.mask = mk; D.mctx = mk.getContext('2d'); D.mimg = D.mctx.createImageData(cols, rows);
      D.gx = x0; D.gy = y0; D.cols = cols; D.rows = rows; D.hole = new Float32Array(cols * rows); D.tmp = new Float32Array(cols * rows);
      D.norm = new Float32Array(cols * rows); ci.forEach(function (c) { D.norm[c] = 1; }); soften(D.norm, D.tmp, cols, rows);
      var n = hx.length;
      D.n = n; D.hx = Float32Array.from(hx); D.hy = Float32Array.from(hy); D.ci = Uint32Array.from(ci); D.w = Float32Array.from(w0);
      D.x = Float32Array.from(hx); D.y = Float32Array.from(hy);
      D.vx = new Float32Array(n); D.vy = new Float32Array(n); D.sx = new Float32Array(n); D.sy = new Float32Array(n);
      D.st = new Uint8Array(n); D.t = new Float32Array(n); D.a = new Float32Array(n); D.h = new Float32Array(n); D.k = new Float32Array(n);
      D.m = new Float32Array(n).fill(1);                 // cuánto se esfuma cada mota: 1 con el mouse, menos con la brisa
      draw();
    }
    function draw() {
      if (!D.n) return;
      var dpr = D.dpr, G = D.gap, U = D.unit, n = D.n, P = D.puff, i, any = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, cv.width, cv.height);
      ctx.drawImage(D.off, 0, 0);                       // la palabra entera, nítida
      // hueco difuso donde la letra se hizo polvo
      var hole = D.hole, cols = D.cols, px = D.mimg.data;
      hole.fill(0);
      for (i = 0; i < n; i++) if (D.h[i] > 0) { any = true; hole[D.ci[i]] = D.h[i] * D.m[i]; }
      if (!any) return;
      soften(hole, D.tmp, cols, D.rows);
      for (i = 0; i < hole.length; i++) px[i * 4 + 3] = D.norm[i] > 0.001 ? 255 * hole[i] / D.norm[i] : 0;   // promedio solo sobre la letra: borra parejo hasta el borde
      D.mctx.putImageData(D.mimg, 0, 0);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(D.mask, D.gx, D.gy, cols * G, D.rows * G);
      ctx.globalCompositeOperation = 'source-over';
      // el polvo va en una capa de baja resolución (es difuso: no necesita más y así no pesa).
      // motas chicas y densas cerca de la letra, bocanadas grandes y tenues lejos
      var dc = D.dctx;
      dc.globalAlpha = 1; dc.clearRect(0, 0, D.W, D.H);
      for (i = 0; i < n; i++) {
        if (!D.h[i]) continue;
        var a = Math.pow(D.a[i], 0.4), sz = G * 5 + (U * 7 - G * 5) * a * D.k[i];
        dc.globalAlpha = D.h[i] * D.m[i] * D.w[i] * (0.2 - 0.178 * a);
        dc.drawImage(P, D.x[i] - sz / 2, D.y[i] - sz / 2, sz, sz);
      }
      ctx.drawImage(D.dust, 0, 0, D.dust.width / D.ds, D.dust.height / D.ds);
    }
    var easeIO = function (u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; };
    // brisa automática: un punto invisible que cruza la palabra ondulando, una vez para cada lado
    var BR = { on: false, used: 0, t: 0, dir: -1, ph: 0, timer: 0 }, BR_FIRST = 1000, BR_EVERY = 10000, BR_CROSS = 4.2, BR_SOFT = 0.7;
    function nextBreeze(ms) {
      clearTimeout(BR.timer);
      if (reduced || BR.end) return;
      BR.timer = setTimeout(function () {
        // espera si no se ve la portada o si hace poco se pasó el mouse o el dedo por la palabra
        if (document.hidden || !D.vis || page !== 'home' || !D.n || (BR.used && performance.now() - BR.used < 3000)) { nextBreeze(500); return; }
        BR.on = true; BR.t = 0; BR.dir = -BR.dir; BR.ph = Math.random() * 6.28;
        kick(); nextBreeze(BR_EVERY);
      }, ms);
    }
    function step(now) {
      D.raf = 0;
      var dt = Math.min(0.05, (now - (D.last || now)) / 1000); D.last = now;
      var n = D.n, busy = false, R = D.R, mx = D.mx, my = D.my, push = now - D.moved < 60;
      var f60 = dt * 60, drag = Math.pow(0.93, f60), T = now / 1000, q1 = 5 / R, wide = Math.max(2.4, D.unit * 0.75);   // igual de rápido en pantallas de 60 y 120 Hz
      var bx = 0, by = 0;
      if (BR.on) {
        BR.t += dt;
        var bu = BR.t / BR_CROSS, ww = D.cols * D.gap, hh = D.rows * D.gap;
        if (bu >= 1) BR.on = false;
        bx = D.gx + ww / 2 + BR.dir * (bu - 0.5) * (ww + 2 * R); by = D.gy + hh / 2 + Math.sin(bu * 7 + BR.ph) * hh * 0.3;
      }
      for (var i = 0; i < n; i++) {
        var st = D.st[i];
        if (BR.on && !st) {
          var ex = D.x[i] - bx, ey = D.y[i] - by, ed = ex * ex + ey * ey;
          if (ed < R * R) {
            // más fuerte en el centro de la franja, nada en el borde; se mueve mucho menos que con el mouse
            D.m[i] = BR_SOFT * (1 - ey * ey / (R * R));
            D.vx[i] = BR.dir * 0.8 + (Math.random() - 0.5) * wide * 0.4;
            D.vy[i] = ey / R * 0.6 - 0.6 + (Math.random() - 0.5) * wide * 0.4;
            D.st[i] = st = 1; D.t[i] = -Math.random() * 0.25; D.k[i] = 0.5 + Math.random();
          }
        }
        if (push && (st !== 1 || D.m[i] < 1)) {
          var dx = D.x[i] - mx, dy = D.y[i] - my, d2 = dx * dx + dy * dy;
          if (d2 < R * R) {
            var d = Math.sqrt(d2) || 1, f = 1 - d / R;
            D.h[i] *= D.m[i]; D.m[i] = 1;
            D.vx[i] = dx / d * f * 5 + D.pvx * 0.35 + (Math.random() - 0.5) * wide;
            D.vy[i] = dy / d * f * 5 + D.pvy * 0.35 - 1.4 + (Math.random() - 0.5) * wide;
            D.st[i] = st = 1; D.t[i] = -Math.random() * 0.25; D.k[i] = 0.5 + Math.random();
          }
        }
        if (st === 1) {                                   // flotando
          busy = true;
          // una corriente suave, igual para las motas vecinas, las lleva como humo
          D.vx[i] = D.vx[i] * drag + Math.sin(D.y[i] * q1 + T * 1.7) * 0.035 * f60;
          D.vy[i] = D.vy[i] * drag + (Math.cos(D.x[i] * q1 + T * 1.3) * 0.03 - 0.035) * f60;
          D.x[i] += D.vx[i] * f60; D.y[i] += D.vy[i] * f60;
          D.a[i] = Math.min(1, D.a[i] + dt * 5);
          D.h[i] = Math.min(1, D.h[i] + dt * 9);
          D.t[i] += dt;
          if (D.t[i] > FLOAT) { D.st[i] = 2; D.t[i] = 0; D.sx[i] = D.x[i]; D.sy[i] = D.y[i]; }
        } else if (st === 2) {                            // volviendo despacio a su lugar
          busy = true;
          D.t[i] += dt;
          var u = Math.min(1, D.t[i] / BACK), e = easeIO(u);
          D.x[i] = D.sx[i] + (D.hx[i] - D.sx[i]) * e; D.y[i] = D.sy[i] + (D.hy[i] - D.sy[i]) * e;
          D.a[i] = 1 - e;
          D.h[i] = u < 0.7 ? 1 : 1 - easeIO((u - 0.7) / 0.3);   // al llegar, el polvo se funde con la letra nítida
          if (u >= 1) { D.st[i] = 0; D.a[i] = 0; D.h[i] = 0; D.m[i] = 1; D.x[i] = D.hx[i]; D.y[i] = D.hy[i]; }
        }
      }
      draw();
      if ((busy || push || BR.on) && D.vis && page === 'home') D.raf = requestAnimationFrame(step);
      else D.last = 0;
    }
    function kick() { if (!D.raf && D.n && !reduced) D.raf = requestAnimationFrame(step); }
    function pointAt(cx, cy) {
      var b = hero.getBoundingClientRect(), k = b.width / (hero.clientWidth || 1) || 1;
      var x = (cx - b.left) / k, y = (cy - b.top) / k;
      // al cargar, el navegador avisa del mouse aunque esté quieto: ese aviso no frena la brisa
      var real = D.mx > -1e3 && (x !== D.mx || y !== D.my);
      if (D.mx > -1e3) { D.pvx = D.pvx * 0.5 + (x - D.mx) * 0.5; D.pvy = D.pvy * 0.5 + (y - D.my) * 0.5; }
      D.mx = x; D.my = y; D.moved = performance.now();
      if (real && x > D.gx - D.R && y > D.gy - D.R && x < D.gx + D.cols * D.gap + D.R && y < D.gy + D.rows * D.gap + D.R) { BR.on = false; BR.used = D.moved; }   // sobre la palabra, el mouse manda
      kick();
    }
    on(hero, 'mousemove', function (e) { pointAt(e.clientX, e.clientY); }, { passive: true });
    on(hero, 'mouseleave', function () { D.mx = D.my = -1e4; D.pvx = D.pvy = 0; });
    on(hero, 'touchstart', function (e) { var t = e.touches[0]; D.mx = D.my = -1e4; if (t) pointAt(t.clientX, t.clientY); }, { passive: true });
    on(hero, 'touchmove', function (e) { var t = e.touches[0]; if (t) pointAt(t.clientX, t.clientY); }, { passive: true });
    on(hero, 'touchend', function () { D.mx = D.my = -1e4; D.pvx = D.pvy = 0; }, { passive: true });

    /* ---------- rotación de slides (se pausa fuera de vista, con el mouse encima o con movimiento reducido) ---------- */
    var SLIDE_MS = 6000; // tiempo de cada foto en pantalla
    var cur_i = 0, timer = 0, heroVisible = true, hovering = false;
    function show(i) {
      cur_i = i;
      qa('.a-slide').forEach(function (el, k) { el.classList.toggle('on', k === i); });
      heroCard(i);
    }
    function heroCard(i) {
      var cd = q('.a-hero-card'), s = slides[i], p = s ? P[s.proj] : null;
      if (!cd) return;
      if (!p) { cd.hidden = true; return; }
      cd.hidden = false;
      cd.classList.remove('in'); void cd.offsetWidth; cd.classList.add('in');
      cd.querySelector('span').textContent = p.title;
      cd.setAttribute('href', routing ? projPath(p) : '#');
      cd.setAttribute('data-go', 'proyecto/' + slug(p));
      cd.setAttribute('aria-label', 'Ver proyecto ' + p.title);
    }
    function pauseSlides() { clearTimeout(timer); timer = 0; }
    function resumeSlides() {
      pauseSlides();
      if (slides.length < 2 || reduced || document.hidden || !heroVisible || hovering || page !== 'home') return;
      timer = setTimeout(function () { show((cur_i + 1) % slides.length); resumeSlides(); }, SLIDE_MS);
    }
    on(document, 'visibilitychange', resumeSlides);
    var io = window.IntersectionObserver ? new IntersectionObserver(function (en) {
      heroVisible = D.vis = en[0].isIntersecting; resumeSlides(); if (D.vis) kick();
    }) : null;
    if (io) io.observe(hero);

    /* ---------- color de la barra (blanca sobre la portada) ---------- */
    var nav = q('.a-nav'), navRaf = 0;
    function navColor() {
      navRaf = 0;
      var r = hero.getBoundingClientRect();
      // sobre la portada la barra es transparente con texto blanco; al dejarla vuelve el fondo blanco
      var over = page === 'home' && r.bottom > 40 && r.top < 40;
      nav.classList.toggle('clear', over);
      nav.classList.toggle('light', over);
    }
    function requestNav() { if (!navRaf) navRaf = requestAnimationFrame(navColor); }
    on(window, 'scroll', requestNav, { passive: true });

    /* ---------- anchos ---------- */
    var lastW = -1;
    function sized() {
      var w = root.clientWidth;
      if (w === lastW) return;
      lastW = w;
      root.classList.toggle('w-md', w <= 1100);
      root.classList.toggle('w-sm', w <= 720);
      if (cfg.heroHeight) { var hh = cfg.heroHeight(w); if (hh) hero.style.height = hh + 'px'; }
      measure();
      requestNav();
    }
    var ro = window.ResizeObserver ? new ResizeObserver(sized) : null;
    if (ro) ro.observe(root); else on(window, 'resize', sized);
    // el vano se recalcula si cambia el tamaño de la portada o termina de cargar la tipografía
    // la palabra se vuelve a muestrear si cambia el tamaño de la portada o termina de cargar la tipografía
    var heroRo = window.ResizeObserver ? new ResizeObserver(function () { if (Math.round(hero.clientWidth) !== D.W || Math.round(hero.clientHeight) !== D.H) measure(); }) : null;
    if (heroRo) heroRo.observe(hero);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
    sized();
    heroCard(0);
    // la primera, al segundo de entrar; espera la tipografía porque al cargar se vuelve a medir la palabra
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { nextBreeze(BR_FIRST); }); else nextBreeze(BR_FIRST);

    // ruta inicial
    if (routing) {
      var r0 = routeFromPath(location.pathname);
      if (r0 !== 'home') go(r0, { fromHistory: true, instant: true });
      else showPage('home');
    } else if (cfg.start) go(cfg.start, { fromHistory: true, instant: true });
    else showPage('home');

    return {
      destroy: function () {
        pauseSlides(); BR.end = true; clearTimeout(BR.timer);
        if (D.raf) cancelAnimationFrame(D.raf);
        if (ro) ro.disconnect();
        if (heroRo) heroRo.disconnect();
        if (io) io.disconnect();
        off.forEach(function (f) { f(); });
        root.innerHTML = '';
      }
    };
  }

  window.AireSite = { mount: mount };
})();
