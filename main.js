/* Arranque del sitio publicado: carga los datos y monta la app con rutas reales (/proyecto/..., /info/, etc.). */
(function () {
  'use strict';
  var html = document.documentElement;
  // Netlify Image CDN (lo activa build.js con data-cdn): redimensiona y entrega WebP/AVIF según el dispositivo.
  var cdn = html.hasAttribute('data-cdn') || /\.netlify\.app$/.test(location.hostname);
  function image(p, w) {
    p = String(p || '');
    // imágenes de Sanity: su CDN ya redimensiona y elige formato
    if (/^https:\/\/cdn\.sanity\.io\/images\//.test(p)) return p.split('?')[0] + '?w=' + w + '&q=75&auto=format&fit=max';
    if (!p || /^(https?:|data:|blob:)/.test(p)) return p;
    var u = '/' + p.replace(/^\/+/, '');
    if (!cdn || /\.svg$/i.test(u)) return u;
    return '/.netlify/images?url=' + encodeURIComponent(u) + '&w=' + w + '&q=72';
  }
  var get = function (u) { return fetch(u, { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }); };
  Promise.all([get('/data/settings.json'), get('/data/projects.json')]).then(function (res) {
    window.AireSite.mount(document.getElementById('app'), {
      settings: res[0],
      projects: (res[1] && res[1].projects) || [],
      image: image,
      router: 'path'
    });
  }).catch(function (e) {
    console.error(e);
    var app = document.getElementById('app');
    app.innerHTML = '<p style="font:14px/1.5 Helvetica,Arial,sans-serif;padding:20px">No se pudo cargar el sitio. Probá recargar la página.</p>';
  });
})();
